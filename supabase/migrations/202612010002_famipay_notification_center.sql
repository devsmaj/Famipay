-- Durable, account-scoped notifications independent of orders.
alter table public.notifications alter column order_id drop not null;
alter table public.notifications
  add column if not exists category text not null default 'transaction',
  add column if not exists event_type text,
  add column if not exists translation_key text,
  add column if not exists params jsonb not null default '{}'::jsonb,
  add column if not exists related_reference text,
  add column if not exists dedupe_key text,
  add column if not exists read_at timestamptz;

update public.notifications
set read_at = coalesce(read_at, now())
where read_at is null and coalesce(is_read, false) = true;

create unique index if not exists notifications_dedupe_key_uidx
  on public.notifications(dedupe_key) where dedupe_key is not null;
create index if not exists notifications_user_created_idx
  on public.notifications(user_id, created_at desc, id desc);
create index if not exists notifications_user_unread_idx
  on public.notifications(user_id, created_at desc) where read_at is null;
create index if not exists notifications_user_category_idx
  on public.notifications(user_id, category, created_at desc);

create table if not exists public.notification_devices (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  fcm_token text not null unique,
  platform text not null check (platform in ('android','web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists notification_devices_customer_idx
  on public.notification_devices(customer_id);

alter table public.notifications enable row level security;
alter table public.notification_devices enable row level security;
drop policy if exists notifications_customer_select on public.notifications;
create policy notifications_customer_select on public.notifications
  for select to authenticated using (user_id = auth.uid());
drop policy if exists notifications_customer_update on public.notifications;
create policy notifications_customer_update on public.notifications
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid());
drop policy if exists notification_devices_customer_select on public.notification_devices;
create policy notification_devices_customer_select on public.notification_devices
  for select to authenticated using (customer_id = auth.uid());
drop policy if exists notification_devices_customer_delete on public.notification_devices;
create policy notification_devices_customer_delete on public.notification_devices
  for delete to authenticated using (customer_id = auth.uid());

revoke all on public.notifications from anon;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke all on public.notification_devices from anon, authenticated;
grant select, delete on public.notification_devices to authenticated;
grant all on public.notifications, public.notification_devices to service_role;

create or replace function public.famipay_notification_unread_count()
returns bigint
language sql stable security invoker
set search_path = public
as $$
  select count(*)::bigint
  from public.notifications
  where user_id = auth.uid() and read_at is null;
$$;
revoke all on function public.famipay_notification_unread_count() from public, anon;
grant execute on function public.famipay_notification_unread_count() to authenticated;

-- Existing order-linked rows remain valid; all new writes use the service role.
