-- Campaign content lives once in notification_campaigns.
-- Recipient rows retain only per-user delivery/read/reminder state.
alter table public.notifications
  alter column title drop not null,
  alter column message drop not null;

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
 insert into public.notifications(user_id,actor_id,type,source_module,reference_url,metadata,campaign_id)
 select s.user_id,c.created_by,c.notification_type,c.source_module,c.reference_url,jsonb_build_object('campaign_id',c.id),c.id
 from snap s on conflict(campaign_id,user_id) where campaign_id is not null do nothing;
 select count(*) into n from public.notification_campaign_recipients where campaign_id=p_campaign_id;
 update public.notification_campaigns set status='sent',recipient_count=n,sent_at=now(),failure_message=null where id=p_campaign_id;
exception when others then
 update public.notification_campaigns set status='failed',failure_message=left(sqlerrm,1000) where id=p_campaign_id;
end $$;

-- Remove duplicated content from already-delivered campaign notification rows.
update public.notifications
set title=null, message=null
where campaign_id is not null;

-- Recipients may read campaign content only when they own a notification row for it.
drop policy if exists "Recipients can view their notification campaign content" on public.notification_campaigns;
create policy "Recipients can view their notification campaign content"
on public.notification_campaigns
for select
to authenticated
using (
  private.is_admin()
  or exists (
    select 1
    from public.notifications n
    where n.campaign_id = notification_campaigns.id
      and n.user_id = (select auth.uid())
  )
);
