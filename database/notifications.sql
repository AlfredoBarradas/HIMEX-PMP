-- HIMEX-PMP: user notifications
-- Run this script in the Supabase SQL Editor.

create table if not exists public.notifications (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    actor_id uuid references auth.users(id) on delete set null,
    type text not null,
    title text not null,
    message text not null,
    source_module text not null default 'system',
    reference_id text,
    reference_url text,
    metadata jsonb not null default '{}'::jsonb,
    is_read boolean not null default false,
    read_at timestamptz,
    created_at timestamptz not null default now(),
    constraint notifications_type_not_blank check (length(trim(type)) > 0),
    constraint notifications_title_not_blank check (length(trim(title)) > 0)
);

create index if not exists notifications_user_created_idx
    on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_unread_idx
    on public.notifications (user_id, is_read, created_at desc);

-- A user can receive the first-password welcome notification only once.
create unique index if not exists notifications_one_first_password_welcome_idx
    on public.notifications (user_id)
    where type = 'welcome_first_password_change';

alter table public.notifications enable row level security;

drop policy if exists "Users can read their own notifications" on public.notifications;
create policy "Users can read their own notifications"
    on public.notifications for select
    to authenticated
    using (auth.uid() = user_id);

drop policy if exists "Users can create their own notifications" on public.notifications;
create policy "Users can create their own notifications"
    on public.notifications for insert
    to authenticated
    with check (auth.uid() = user_id and (actor_id is null or actor_id = auth.uid()));

drop policy if exists "Users can update their own notifications" on public.notifications;
create policy "Users can update their own notifications"
    on public.notifications for update
    to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

-- Enable Realtime without failing if the table is already published.
do $$
begin
    if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'notifications'
    ) then
        alter publication supabase_realtime add table public.notifications;
    end if;
end
$$;

-- Explicit table privileges for authenticated application users.
grant select, insert, update on public.notifications to authenticated;
