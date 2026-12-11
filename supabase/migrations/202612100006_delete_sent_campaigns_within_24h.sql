-- Allow administrators to delete sent notification campaigns only within 24 hours.
-- Deleting the campaign also removes delivered notifications and cascades recipient snapshots.
create or replace function public.delete_notification_campaign(p_campaign_id uuid)
returns boolean
language plpgsql
security definer
set search_path=''
as $$
declare
    v_deleted integer;
begin
    if auth.uid() is null or not private.is_admin() then
        raise exception 'Administrator access is required.';
    end if;

    -- Only sent campaigns from the last 24 hours can be removed.
    delete from public.notifications
    where campaign_id = p_campaign_id
      and exists (
          select 1
          from public.notification_campaigns c
          where c.id = p_campaign_id
            and c.status = 'sent'
            and c.sent_at is not null
            and c.sent_at >= now() - interval '24 hours'
            and c.sent_at <= now()
      );

    delete from public.notification_campaigns
    where id = p_campaign_id
      and status = 'sent'
      and sent_at is not null
      and sent_at >= now() - interval '24 hours'
      and sent_at <= now();

    get diagnostics v_deleted = row_count;
    return v_deleted > 0;
end;
$$;

revoke all on function public.delete_notification_campaign(uuid) from public, anon;
grant execute on function public.delete_notification_campaign(uuid) to authenticated;
