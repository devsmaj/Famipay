begin;

-- Additive identity bridge. Existing Supabase users, wallets, transactions,
-- PINs, identity records and storage objects are intentionally untouched.
create table if not exists public.firebase_identities (
  firebase_uid text primary key check (length(firebase_uid) between 1 and 128),
  customer_id uuid not null unique references public.profiles(id) on delete cascade,
  linked_at timestamptz not null default now()
);

alter table public.firebase_identities enable row level security;
revoke all on public.firebase_identities from public, anon, authenticated;
create index if not exists firebase_identities_customer_idx
  on public.firebase_identities(customer_id);

commit;
