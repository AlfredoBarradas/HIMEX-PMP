-- Allow dynamic audience groups to combine live role membership and explicitly selected users.
alter table public.notification_audience_groups
    add column if not exists user_ids uuid[] not null default '{}'::uuid[];

alter table public.notification_audience_groups
    drop constraint if exists notification_audience_groups_roles_check;
alter table public.notification_audience_groups
    add constraint notification_audience_groups_members_check
    check (cardinality(role_ids) > 0 or cardinality(user_ids) > 0);

drop function if exists public.save_notification_audience_group(uuid,text,bigint[]);
create function public.save_notification_audience_group(
    p_id uuid,
    p_name text,
    p_role_ids bigint[],
    p_user_ids uuid[] default '{}'::uuid[]
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Administrator access is required.'; end if;
 if nullif(btrim(p_name),'') is null then raise exception 'Group name is required.'; end if;
 if coalesce(cardinality(p_role_ids),0)=0 and coalesce(cardinality(p_user_ids),0)=0 then
  raise exception 'Select at least one role or user.';
 end if;
 if exists(select 1 from public.notification_audience_groups where lower(name)=lower(btrim(p_name)) and active and (p_id is null or id<>p_id)) then
  raise exception 'A group with this name already exists.';
 end if;
 if p_id is null then
  insert into public.notification_audience_groups(name,role_ids,user_ids,created_by)
  values(btrim(p_name),
   coalesce((select array_agg(distinct x order by x) from unnest(coalesce(p_role_ids,'{}'::bigint[])) x),'{}'::bigint[]),
   coalesce((select array_agg(distinct x order by x) from unnest(coalesce(p_user_ids,'{}'::uuid[])) x),'{}'::uuid[]),
   auth.uid())
  returning id into v_id;
 else
  update public.notification_audience_groups set name=btrim(p_name),
   role_ids=coalesce((select array_agg(distinct x order by x) from unnest(coalesce(p_role_ids,'{}'::bigint[])) x),'{}'::bigint[]),
   user_ids=coalesce((select array_agg(distinct x order by x) from unnest(coalesce(p_user_ids,'{}'::uuid[])) x),'{}'::uuid[]),
   updated_at=now()
  where id=p_id and active returning id into v_id;
  if v_id is null then raise exception 'Group not found.'; end if;
 end if;
 return v_id;
end $$;
revoke all on function public.save_notification_audience_group(uuid,text,bigint[],uuid[]) from public,anon;
grant execute on function public.save_notification_audience_group(uuid,text,bigint[],uuid[]) to authenticated;

create or replace function private.dispatch_notification_campaign(p_campaign_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare c public.notification_campaigns%rowtype; n integer:=0;
begin
 select * into c from public.notification_campaigns where id=p_campaign_id for update;
 if not found or c.status not in('scheduled','processing') then return; end if;
 update public.notification_campaigns set status='processing',failure_message=null where id=p_campaign_id;
 with resolved as (
  select up.id,
   jsonb_build_object(
    'individual',up.id=any(c.recipient_ids),
    'groups',coalesce((select jsonb_agg(g.name) from public.notification_audience_groups g where g.id=any(c.group_ids) and g.active
       and (up.role_id=any(g.role_ids) or up.id=any(g.user_ids))),'[]'::jsonb),
    'role_ids',to_jsonb(up.role_id)
   ) as source_details
  from public.user_profiles up join public.roles r on r.id=up.role_id and r.active
  where up.active and (
   c.audience_type='all' or up.role_id=any(c.role_ids) or up.id=any(c.recipient_ids)
   or exists(select 1 from public.notification_audience_groups g where g.id=any(c.group_ids) and g.active
       and (up.role_id=any(g.role_ids) or up.id=any(g.user_ids)))
  )
 ), snap as (
  insert into public.notification_campaign_recipients(campaign_id,user_id,source_details)
  select p_campaign_id,id,source_details from resolved on conflict(campaign_id,user_id) do nothing returning user_id
 )
 insert into public.notifications(user_id,actor_id,type,title,message,source_module,reference_url,metadata,campaign_id)
 select s.user_id,c.created_by,c.notification_type,c.title,c.message,c.source_module,c.reference_url,jsonb_build_object('campaign_id',c.id),c.id
 from snap s on conflict(campaign_id,user_id) where campaign_id is not null do nothing;
 select count(*) into n from public.notification_campaign_recipients where campaign_id=p_campaign_id;
 update public.notification_campaigns set status='sent',recipient_count=n,sent_at=now(),failure_message=null where id=p_campaign_id;
exception when others then
 update public.notification_campaigns set status='failed',failure_message=left(sqlerrm,1000) where id=p_campaign_id;
end $$;
