-- Notification campaign management and scheduled dispatch.
create table if not exists public.notification_campaigns (
    id uuid primary key default gen_random_uuid(),
    notification_type text not null default 'announcement',
    title text not null check (length(btrim(title)) > 0),
    message text not null check (length(btrim(message)) > 0),
    source_module text not null default 'announcement',
    reference_url text,
    audience_type text not null check (audience_type in ('all','role','users')),
    role_id bigint references public.roles(id) on delete set null,
    recipient_ids uuid[] not null default '{}'::uuid[],
    scheduled_at timestamptz,
    status text not null default 'draft' check (status in ('draft','scheduled','processing','sent','failed','cancelled')),
    recipient_count integer not null default 0 check (recipient_count >= 0),
    failure_message text,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    sent_at timestamptz,
    constraint notification_campaign_audience_check check (
        (audience_type = 'all' and role_id is null and cardinality(recipient_ids) = 0)
        or (audience_type = 'role' and role_id is not null and cardinality(recipient_ids) = 0)
        or (audience_type = 'users' and role_id is null and cardinality(recipient_ids) > 0)
    )
);

alter table public.notifications
    add column if not exists campaign_id uuid references public.notification_campaigns(id) on delete set null;

create unique index if not exists notifications_campaign_user_uidx
    on public.notifications(campaign_id, user_id) where campaign_id is not null;
create index if not exists notification_campaigns_due_idx
    on public.notification_campaigns(scheduled_at) where status = 'scheduled';

alter table public.notification_campaigns enable row level security;
drop policy if exists "Admins can view notification campaigns" on public.notification_campaigns;
create policy "Admins can view notification campaigns"
    on public.notification_campaigns for select to authenticated using (private.is_admin());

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
      and (v_campaign.audience_type = 'all'
        or (v_campaign.audience_type = 'role' and up.role_id = v_campaign.role_id)
        or (v_campaign.audience_type = 'users' and up.id = any(v_campaign.recipient_ids)))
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
revoke all on function private.dispatch_notification_campaign(uuid) from public, anon, authenticated;

create or replace function public.create_notification_campaign(
    p_type text, p_title text, p_message text, p_source_module text default 'announcement',
    p_reference_url text default null, p_audience_type text default 'all', p_role_id bigint default null,
    p_recipient_ids uuid[] default '{}'::uuid[], p_scheduled_at timestamptz default null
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
    if p_audience_type not in ('all','role','users') then raise exception 'Invalid audience type.'; end if;
    if p_audience_type = 'role' and p_role_id is null then raise exception 'Select a role.'; end if;
    if p_audience_type = 'users' and coalesce(cardinality(p_recipient_ids), 0) = 0 then raise exception 'Select at least one user.'; end if;
    if p_scheduled_at is not null and p_scheduled_at <= now() then raise exception 'Scheduled time must be in the future.'; end if;
    if p_reference_url is not null and p_reference_url !~ '^(/(?!/)|https://)' then raise exception 'Reference URL must be a relative path or HTTPS URL.'; end if;

    v_status := case when p_scheduled_at is null then 'processing' else 'scheduled' end;
    insert into public.notification_campaigns (
        notification_type, title, message, source_module, reference_url, audience_type,
        role_id, recipient_ids, scheduled_at, status, created_by
    ) values (
        coalesce(nullif(btrim(p_type), ''), 'announcement'), btrim(p_title), btrim(p_message),
        coalesce(nullif(btrim(p_source_module), ''), 'announcement'), p_reference_url, p_audience_type,
        case when p_audience_type = 'role' then p_role_id else null end,
        case when p_audience_type = 'users' then coalesce(p_recipient_ids, '{}'::uuid[]) else '{}'::uuid[] end,
        p_scheduled_at, v_status, auth.uid()
    ) returning notification_campaigns.id into v_campaign_id;

    if p_scheduled_at is null then perform private.dispatch_notification_campaign(v_campaign_id); end if;
    return query select c.id, c.status, c.recipient_count from public.notification_campaigns c where c.id = v_campaign_id;
end;
$function$;

create or replace function public.dispatch_due_notification_campaigns()
returns integer language plpgsql security definer set search_path = ''
as $function$
declare
    v_campaign record;
    v_processed integer := 0;
begin
    if auth.uid() is null then raise exception 'Authentication is required.'; end if;
    for v_campaign in
        select id from public.notification_campaigns
        where status = 'scheduled' and scheduled_at <= now()
        order by scheduled_at for update skip locked limit 20
    loop
        perform private.dispatch_notification_campaign(v_campaign.id);
        v_processed := v_processed + 1;
    end loop;
    return v_processed;
end;
$function$;

create or replace function public.cancel_notification_campaign(p_campaign_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare
    v_updated integer;
begin
    if auth.uid() is null or not private.is_admin() then raise exception 'Administrator access is required.'; end if;
    update public.notification_campaigns set status = 'cancelled'
    where id = p_campaign_id and status = 'scheduled';
    get diagnostics v_updated = row_count;
    return v_updated > 0;
end;
$function$;

revoke all on function public.create_notification_campaign(text,text,text,text,text,text,bigint,uuid[],timestamptz) from public, anon;
revoke all on function public.dispatch_due_notification_campaigns() from public, anon;
revoke all on function public.cancel_notification_campaign(uuid) from public, anon;
grant execute on function public.create_notification_campaign(text,text,text,text,text,text,bigint,uuid[],timestamptz) to authenticated;
grant execute on function public.dispatch_due_notification_campaigns() to authenticated;
grant execute on function public.cancel_notification_campaign(uuid) to authenticated;
