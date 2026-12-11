-- Dynamic notification groups and immutable campaign recipient snapshots.
create table if not exists public.notification_audience_groups (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name))>0),
 role_ids bigint[] not null default '{}'::bigint[] check(cardinality(role_ids)>0),
 active boolean not null default true,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index if not exists notification_audience_groups_name_uidx on public.notification_audience_groups(lower(name)) where active;
alter table public.notification_audience_groups enable row level security;
drop policy if exists "Admins can manage notification audience groups" on public.notification_audience_groups;
create policy "Admins can manage notification audience groups" on public.notification_audience_groups for all to authenticated using(private.is_admin()) with check(private.is_admin());
grant select,insert,update,delete on public.notification_audience_groups to authenticated;

create table if not exists public.notification_campaign_recipients(
 campaign_id uuid not null references public.notification_campaigns(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete restrict,
 source_details jsonb not null default '{}'::jsonb,
 resolved_at timestamptz not null default now(),
 primary key(campaign_id,user_id)
);
alter table public.notification_campaign_recipients enable row level security;
drop policy if exists "Admins can view campaign recipients" on public.notification_campaign_recipients;
create policy "Admins can view campaign recipients" on public.notification_campaign_recipients for select to authenticated using(private.is_admin());
grant select on public.notification_campaign_recipients to authenticated;
alter table public.notification_campaigns add column if not exists group_ids uuid[] not null default '{}'::uuid[];

create or replace function public.save_notification_audience_group(p_id uuid,p_name text,p_role_ids bigint[])
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Administrator access is required.'; end if;
 if nullif(btrim(p_name),'') is null or coalesce(cardinality(p_role_ids),0)=0 then raise exception 'Group name and at least one role are required.'; end if;
 if exists(select 1 from public.notification_audience_groups where lower(name)=lower(btrim(p_name)) and active and (p_id is null or id<>p_id)) then raise exception 'A group with this name already exists.'; end if;
 if p_id is null then
  insert into public.notification_audience_groups(name,role_ids,created_by) values(btrim(p_name),(select array_agg(distinct x order by x) from unnest(p_role_ids)x),auth.uid()) returning id into v_id;
 else
  update public.notification_audience_groups set name=btrim(p_name),role_ids=(select array_agg(distinct x order by x) from unnest(p_role_ids)x),updated_at=now() where id=p_id and active returning id into v_id;
  if v_id is null then raise exception 'Group not found.'; end if;
 end if;
 return v_id;
end $$;
create or replace function public.archive_notification_audience_group(p_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$ declare n integer; begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Administrator access is required.'; end if;
 update public.notification_audience_groups set active=false,updated_at=now() where id=p_id and active;
 get diagnostics n=row_count; return n>0;
end $$;
revoke all on function public.save_notification_audience_group(uuid,text,bigint[]) from public,anon;
revoke all on function public.archive_notification_audience_group(uuid) from public,anon;
grant execute on function public.save_notification_audience_group(uuid,text,bigint[]) to authenticated;
grant execute on function public.archive_notification_audience_group(uuid) to authenticated;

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
   jsonb_build_object('individual',up.id=any(c.recipient_ids),
    'groups',coalesce((select jsonb_agg(g.name) from public.notification_audience_groups g where g.id=any(c.group_ids) and g.active and up.role_id=any(g.role_ids)),'[]'::jsonb),
    'role_ids',to_jsonb(up.role_id)) as source_details
  from public.user_profiles up join public.roles r on r.id=up.role_id and r.active
  where up.active and (c.audience_type='all' or up.role_id=any(c.role_ids) or up.id=any(c.recipient_ids)
   or exists(select 1 from public.notification_audience_groups g where g.id=any(c.group_ids) and g.active and up.role_id=any(g.role_ids)))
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

drop function if exists public.create_notification_campaign(text,text,text,text,text,text,bigint[],uuid[],timestamptz);
create function public.create_notification_campaign(p_type text,p_title text,p_message text,p_source_module text default 'announcement',p_reference_url text default null,p_audience_type text default 'all',p_role_ids bigint[] default '{}',p_recipient_ids uuid[] default '{}',p_scheduled_at timestamptz default null,p_group_ids uuid[] default '{}')
returns table(id uuid,status text,recipient_count integer) language plpgsql security definer set search_path=''
as $$
declare cid uuid; st text;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Administrator access is required.'; end if;
 if nullif(btrim(p_title),'') is null or nullif(btrim(p_message),'') is null then raise exception 'Title and message are required.'; end if;
 if p_audience_type not in('all','custom') then raise exception 'Invalid audience type.'; end if;
 if p_audience_type='custom' and cardinality(p_role_ids)=0 and cardinality(p_recipient_ids)=0 and cardinality(p_group_ids)=0 then raise exception 'Select at least one role, group or user.'; end if;
 if p_scheduled_at is not null and p_scheduled_at<=now() then raise exception 'Scheduled time must be in the future.'; end if;
 if exists(select 1 from unnest(p_group_ids) x left join public.notification_audience_groups g on g.id=x and g.active where g.id is null) then raise exception 'One or more selected groups are unavailable.'; end if;
 st:=case when p_scheduled_at is null then 'processing' else 'scheduled' end;
 insert into public.notification_campaigns(notification_type,title,message,source_module,reference_url,audience_type,role_id,role_ids,recipient_ids,group_ids,scheduled_at,status,created_by)
 values(coalesce(nullif(btrim(p_type),''),'announcement'),btrim(p_title),btrim(p_message),coalesce(nullif(btrim(p_source_module),''),'announcement'),p_reference_url,p_audience_type,null,coalesce(p_role_ids,'{}'),coalesce(p_recipient_ids,'{}'),coalesce(p_group_ids,'{}'),p_scheduled_at,st,auth.uid()) returning notification_campaigns.id into cid;
 if p_scheduled_at is null then perform private.dispatch_notification_campaign(cid); end if;
 return query select x.id,x.status,x.recipient_count from public.notification_campaigns x where x.id=cid;
end $$;
revoke all on function public.create_notification_campaign(text,text,text,text,text,text,bigint[],uuid[],timestamptz,uuid[]) from public,anon;
grant execute on function public.create_notification_campaign(text,text,text,text,text,text,bigint[],uuid[],timestamptz,uuid[]) to authenticated;
