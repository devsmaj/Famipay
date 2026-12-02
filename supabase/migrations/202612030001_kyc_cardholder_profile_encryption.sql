begin;

-- Encrypted KYC payload for cardholder prefill. The backend encrypts with AES-256-GCM;
-- plaintext identity values are never stored in Supabase or readable by browser roles.
create table if not exists public.famipay_kyc_cardholder_profiles (
  customer_id uuid primary key references public.profiles(id) on delete cascade,
  identity_verification_id uuid not null references public.identity_verifications(id) on delete cascade,
  encrypted_profile text not null check (length(encrypted_profile) between 4 and 32768),
  nonce text not null check (length(nonce) <= 64),
  auth_tag text not null check (length(auth_tag) <= 64),
  key_version smallint not null default 1 check (key_version = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists famipay_kyc_cardholder_verification_idx
  on public.famipay_kyc_cardholder_profiles(identity_verification_id);

alter table public.famipay_kyc_cardholder_profiles enable row level security;
revoke all on public.famipay_kyc_cardholder_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.famipay_kyc_cardholder_profiles to service_role;

commit;
