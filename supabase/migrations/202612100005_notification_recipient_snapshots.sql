-- Preserve immutable recipient identity and role details for notification campaign history.
alter table public.notification_campaign_recipients
  add column if not exists snapshot_full_name text,
  add column if not exists snapshot_employee_number text,
  add column if not exists snapshot_role_id bigint,
  add column if not exists snapshot_role_name text;

create or replace function private.dispatch_notification_campaign(p_campaign_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare c public.notification_campaigns%rowtype; n integer:=0;
begin
 select * into c from public.notification_campaigns where id=p_campaign_id for update;
 if not found or c.status not in('scheduled','processing') then return; end if;
 update public.notification_campaigns set status='processing',failure_message=null where id=p_campaign_id;
 with resolved as (
  select up.id, up.full_name, up.employee_number, up.role_id, r.name as role_name,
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
  insert into public.notification_campaign_recipients(
    campaign_id,user_id,source_details,snapshot_full_name,snapshot_employee_number,snapshot_role_id,snapshot_role_name
  )
  select p_campaign_id,id,source_details,full_name,employee_number,role_id,role_name from resolved
  on conflict(campaign_id,user_id) do nothing returning user_id
 )
 insert into public.notifications(user_id,actor_id,type,title,message,source_module,reference_url,metadata,campaign_id)
 select s.user_id,c.created_by,c.notification_type,c.title,c.message,c.source_module,c.reference_url,jsonb_build_object('campaign_id',c.id),c.id
 from snap s on conflict(campaign_id,user_id) where campaign_id is not null do nothing;
 select count(*) into n from public.notification_campaign_recipients where campaign_id=p_campaign_id;
 update public.notification_campaigns set status='sent',recipient_count=n,sent_at=now(),failure_message=null where id=p_campaign_id;
exception when others then
 update public.notification_campaigns set status='failed',failure_message=left(sqlerrm,1000) where id=p_campaign_id;
end $$;

-- Legacy rows retain the role ID stored at dispatch time in source_details.
-- Names and employee numbers are backfilled from the current profile because
-- older versions did not persist those values separately.
with recipient_role as (
  select cr.campaign_id, cr.user_id,
         coalesce(nullif(cr.source_details->>'role_ids','')::bigint, up.role_id) as role_id
  from public.notification_campaign_recipients cr
  join public.user_profiles up on up.id=cr.user_id
)
update public.notification_campaign_recipients cr
set snapshot_full_name=coalesce(cr.snapshot_full_name,up.full_name),
    snapshot_employee_number=coalesce(cr.snapshot_employee_number,up.employee_number),
    snapshot_role_id=coalesce(cr.snapshot_role_id,rr.role_id),
    snapshot_role_name=coalesce(cr.snapshot_role_name,r.name)
from recipient_role rr
join public.user_profiles up on up.id=rr.user_id
left join public.roles r on r.id=rr.role_id
where cr.campaign_id=rr.campaign_id
  and cr.user_id=rr.user_id
  and (cr.snapshot_full_name is null or cr.snapshot_role_name is null);
