-- Support mixed notification audiences: one or more roles plus individual users.
alter table public.notification_campaigns
    add column if not exists role_ids bigint[] not null default '{}'::bigint[];

alter table public.notification_campaigns
    drop constraint if exists notification_campaign_audience_check;
alter table public.notification_campaigns
    drop constraint if exists notification_campaigns_audience_type_check;

alter table public.notification_campaigns
    add constraint notification_campaign_audience_check check (
        (audience_type = 'all' and role_id is null and cardinality(role_ids) = 0 and cardinality(recipient_ids) = 0)
        or (audience_type = 'role' and role_id is not null and cardinality(role_ids) = 0 and cardinality(recipient_ids) = 0)
        or (audience_type = 'users' and role_id is null and cardinality(role_ids) = 0 and cardinality(recipient_ids) > 0)
        or (audience_type = 'custom' and role_id is null and (cardinality(role_ids) > 0 or cardinality(recipient_ids) > 0))
    );

create or replace function private.dispatch_notification_campaign(p_campaign_id uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare
    v_campaign public.notification_campaigns%rowtype;
    v_inserted integer := 0;
begin
    select * into v_campaign from public.notification_campaigns where id = p_campaign_id for update;
    if not found or v_campaign.status not in ('scheduled','processing') then return; end if;
    update public.notification_campaigns set status = 'processing', failure_message = null where id = p_campaign_id;

    insert into public.notifications (user_id, actor_id, type, title, message, source_module, reference_url, metadata, campaign_id)
    select up.id, v_campaign.created_by, v_campaign.notification_type, v_campaign.title, v_campaign.message,
           v_campaign.source_module, v_campaign.reference_url,
           jsonb_build_object('campaign_id', v_campaign.id), v_campaign.id
    from public.user_profiles up
    join public.roles r on r.id = up.role_id and r.active = true
    where up.active = true
      and (
        v_campaign.audience_type = 'all'
        or (v_campaign.audience_type = 'role' and up.role_id = v_campaign.role_id)
        or (v_campaign.audience_type = 'users' and up.id = any(v_campaign.recipient_ids))
        or (v_campaign.audience_type = 'custom' and (
            up.role_id = any(v_campaign.role_ids)
            or up.id = any(v_campaign.recipient_ids)
        ))
      )
    on conflict (campaign_id, user_id) where campaign_id is not null do nothing;
    get diagnostics v_inserted = row_count;

    update public.notification_campaigns
    set status = 'sent', recipient_count = v_inserted, sent_at = now(), failure_message = null
    where id = p_campaign_id;
exception when others then
    update public.notification_campaigns set status = 'failed', failure_message = left(sqlerrm, 1000)
    where id = p_campaign_id;
end;
$function$;

drop function if exists public.create_notification_campaign(text,text,text,text,text,text,bigint,uuid[],timestamptz);

create function public.create_notification_campaign(
    p_type text, p_title text, p_message text, p_source_module text default 'announcement',
    p_reference_url text default null, p_audience_type text default 'all',
    p_role_ids bigint[] default '{}'::bigint[], p_recipient_ids uuid[] default '{}'::uuid[],
    p_scheduled_at timestamptz default null
)
returns table(id uuid, status text, recipient_count integer)
language plpgsql security definer set search_path = ''
as $function$
declare
    v_campaign_id uuid;
    v_status text;
begin
    if auth.uid() is null or not private.is_admin() then raise exception 'Administrator access is required.'; end if;
    if nullif(btrim(p_title), '') is null or nullif(btrim(p_message), '') is null then raise exception 'Title and message are required.'; end if;
    if p_audience_type not in ('all','custom') then raise exception 'Invalid audience type.'; end if;
    if p_audience_type = 'custom'
       and coalesce(cardinality(p_role_ids), 0) = 0
       and coalesce(cardinality(p_recipient_ids), 0) = 0 then
        raise exception 'Select at least one role or user.';
    end if;
    if p_scheduled_at is not null and p_scheduled_at <= now() then raise exception 'Scheduled time must be in the future.'; end if;
    if p_reference_url is not null and p_reference_url !~ '^(/(?!/)|https://)' then raise exception 'Reference URL must be a relative path or HTTPS URL.'; end if;

    v_status := case when p_scheduled_at is null then 'processing' else 'scheduled' end;
    insert into public.notification_campaigns (
        notification_type, title, message, source_module, reference_url, audience_type,
        role_id, role_ids, recipient_ids, scheduled_at, status, created_by
    ) values (
        coalesce(nullif(btrim(p_type), ''), 'announcement'), btrim(p_title), btrim(p_message),
        coalesce(nullif(btrim(p_source_module), ''), 'announcement'), p_reference_url, p_audience_type,
        null, case when p_audience_type = 'custom' then coalesce(p_role_ids, '{}'::bigint[]) else '{}'::bigint[] end,
        case when p_audience_type = 'custom' then coalesce(p_recipient_ids, '{}'::uuid[]) else '{}'::uuid[] end,
        p_scheduled_at, v_status, auth.uid()
    ) returning notification_campaigns.id into v_campaign_id;

    if p_scheduled_at is null then perform private.dispatch_notification_campaign(v_campaign_id); end if;
    return query select c.id, c.status, c.recipient_count from public.notification_campaigns c where c.id = v_campaign_id;
end;
$function$;

revoke all on function public.create_notification_campaign(text,text,text,text,text,text,bigint[],uuid[],timestamptz) from public, anon;
grant execute on function public.create_notification_campaign(text,text,text,text,text,text,bigint[],uuid[],timestamptz) to authenticated;
