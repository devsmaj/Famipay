begin;

create table if not exists public.famipay_kyc_profile_revisions (
  verification_id uuid primary key references public.identity_verifications(id) on delete restrict,
  customer_id uuid not null references public.profiles(id) on delete restrict,
  encrypted_profile text not null check (length(encrypted_profile) between 4 and 32768),
  nonce text not null check (length(nonce) between 1 and 64),
  auth_tag text not null check (length(auth_tag) between 1 and 64),
  key_version smallint not null default 1 check (key_version=1),
  created_at timestamptz not null default now()
);

alter table public.famipay_kyc_profile_revisions enable row level security;
revoke all on public.famipay_kyc_profile_revisions from public, anon, authenticated;
grant select, insert, update on public.famipay_kyc_profile_revisions to service_role;

create index if not exists famipay_kyc_profile_revisions_customer_history
  on public.famipay_kyc_profile_revisions(customer_id,created_at desc);

commit;