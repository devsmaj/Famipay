begin;

create table if not exists public.famipay_cardholders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null unique references public.profiles(id),
  provider_cardholder_id uuid not null unique,
  environment text not null default 'test' check (environment = 'test'),
  status text not null default 'pending' check (status in ('pending','in_review','verified','rejected')),
  provider_status text,
  identity_consent_at timestamptz,
  identity_consent_reference text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.famipay_cards (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id),
  cardholder_id uuid not null references public.famipay_cardholders(id),
  provider_card_id uuid not null unique,
  network text not null check (network in ('visa','mastercard')),
  type text not null default 'customer' check (type in ('customer','standard')),
  label text,
  currency text not null default 'USD' check (currency = 'USD'),
  status text not null check (status in ('pending','active','frozen','failed','terminated')),
  masked_number text check (masked_number is null or masked_number ~ '^\\*{4}.*\\d{4}$'),
  balance_minor bigint not null default 0 check (balance_minor >= 0 and balance_minor <= 9007199254740991),
  environment text not null default 'test' check (environment = 'test'),
  spending_limit bigint,
  spending_limit_period text,
  provider_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, provider_card_id)
);

create table if not exists public.famipay_card_operations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id),
  card_id uuid references public.famipay_cards(id),
  operation text not null check (operation in ('create','fund','withdraw','freeze','unfreeze','terminate','details')),
  idempotency_key text not null,
  provider_operation_id uuid,
  status text not null check (status in ('initiated','pending','successful','failed','reconciliation_required','cancelled')),
  amount_minor bigint,
  currency text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, idempotency_key)
);

create table if not exists public.famipay_card_transactions (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.famipay_cards(id),
  customer_id uuid not null references public.profiles(id),
  provider_transaction_id uuid,
  transaction_type text not null,
  status text not null,
  amount_minor bigint not null,
  currency text not null,
  merchant_name text,
  reference text,
  provider_payload jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (card_id, provider_transaction_id)
);

create table if not exists public.famipay_card_webhook_events (
  event_id uuid primary key,
  event_type text not null,
  card_id uuid references public.famipay_cards(id),
  cardholder_id uuid references public.famipay_cardholders(id),
  livemode boolean not null default false check (livemode = false),
  payload jsonb not null,
  processing_status text not null default 'received' check (processing_status in ('received','processing','processed','duplicate','conflict','retry')),
  attempt_count integer not null default 0,
  error_code text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.famipay_card_fx_quotes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id),
  card_id uuid references public.famipay_cards(id),
  xaf_amount bigint not null,
  usd_cents bigint not null,
  exchange_rate_numerator bigint not null,
  exchange_rate_denominator bigint not null,
  famipay_fee_xaf bigint not null default 0,
  provider_fee_usd_cents bigint not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists famipay_cards_customer_idx on public.famipay_cards(customer_id, created_at desc);
create index if not exists famipay_card_transactions_card_idx on public.famipay_card_transactions(card_id, occurred_at desc);
create index if not exists famipay_card_operations_customer_idx on public.famipay_card_operations(customer_id, created_at desc);
create index if not exists famipay_card_events_pending_idx on public.famipay_card_webhook_events(received_at) where processing_status in ('received','retry','conflict');

alter table public.famipay_cardholders enable row level security;
alter table public.famipay_cards enable row level security;
alter table public.famipay_card_operations enable row level security;
alter table public.famipay_card_transactions enable row level security;
alter table public.famipay_card_webhook_events enable row level security;
alter table public.famipay_card_fx_quotes enable row level security;

revoke all on public.famipay_cardholders, public.famipay_cards, public.famipay_card_operations,
  public.famipay_card_transactions, public.famipay_card_webhook_events, public.famipay_card_fx_quotes
  from public, anon, authenticated;
grant select, insert, update on public.famipay_cardholders, public.famipay_cards,
  public.famipay_card_operations, public.famipay_card_transactions,
  public.famipay_card_webhook_events, public.famipay_card_fx_quotes to service_role;

create or replace function public.famipay_card_store_cardholder(
  p_customer uuid, p_provider uuid, p_status text, p_provider_status text,
  p_consent_at timestamptz, p_consent_reference text, p_metadata jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.famipay_cardholders;
begin
  if (select auth.role()) is distinct from 'service_role' then raise exception 'Service access required' using errcode='42501'; end;
  insert into public.famipay_cardholders(customer_id,provider_cardholder_id,status,provider_status,identity_consent_at,identity_consent_reference,metadata)
  values(p_customer,p_provider,p_status,p_provider_status,p_consent_at,p_consent_reference,coalesce(p_metadata,'{}'::jsonb))
  on conflict (customer_id) do update set provider_cardholder_id=excluded.provider_cardholder_id,status=excluded.status,
    provider_status=excluded.provider_status,metadata=excluded.metadata,updated_at=now()
  returning * into r;
  return to_jsonb(r);
end; $;

create or replace function public.famipay_card_store_card(
  p_customer uuid, p_cardholder uuid, p_provider_card uuid, p_network text,
  p_status text, p_masked text, p_balance bigint, p_payload jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.famipay_cards; h public.famipay_cardholders;
begin
  if (select auth.role()) is distinct from 'service_role' then raise exception 'Service access required' using errcode='42501'; end;
  select * into h from public.famipay_cardholders where id=p_cardholder and customer_id=p_customer;
  if not found then raise exception 'Cardholder ownership mismatch' using errcode='P0001'; end;
  insert into public.famipay_cards(customer_id,cardholder_id,provider_card_id,network,status,masked_number,balance_minor,provider_payload)
  values(p_customer,p_cardholder,p_provider_card,p_network,p_status,p_masked,p_balance,coalesce(p_payload,'{}'::jsonb))
  on conflict (customer_id,provider_card_id) do update set status=excluded.status,masked_number=excluded.masked_number,
    balance_minor=excluded.balance_minor,provider_payload=excluded.provider_payload,updated_at=now()
  returning * into r;
  return to_jsonb(r);
end; $;

create or replace function public.famipay_card_record_operation(
  p_customer uuid, p_card uuid, p_operation text, p_idempotency text,
  p_provider uuid, p_status text, p_amount bigint, p_currency text, p_payload jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.famipay_card_operations;
begin
  if (select auth.role()) is distinct from 'service_role' then raise exception 'Service access required' using errcode='42501'; end;
  insert into public.famipay_card_operations(customer_id,card_id,operation,idempotency_key,provider_operation_id,status,amount_minor,currency,payload)
  values(p_customer,p_card,p_operation,p_idempotency,p_provider,p_status,p_amount,p_currency,coalesce(p_payload,'{}'::jsonb))
  on conflict (customer_id,idempotency_key) do update set provider_operation_id=excluded.provider_operation_id,status=excluded.status,
    payload=excluded.payload,updated_at=now()
  returning * into r;
  return to_jsonb(r);
end; $;

create or replace function public.famipay_card_record_webhook(p_event_id uuid,p_event_type text,p_livemode boolean,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.famipay_card_webhook_events;
begin
  if (select auth.role()) is distinct from 'service_role' then raise exception 'Service access required' using errcode='42501'; end;
  insert into public.famipay_card_webhook_events(event_id,event_type,livemode,payload)
  values(p_event_id,p_event_type,p_livemode,p_payload)
  on conflict(event_id) do update set attempt_count=famipay_card_webhook_events.attempt_count+1;
  select * into r from public.famipay_card_webhook_events where event_id=p_event_id;
  return to_jsonb(r);
end; $;

revoke all on function public.famipay_card_store_cardholder(uuid,uuid,text,text,timestamptz,text,jsonb),
  public.famipay_card_store_card(uuid,uuid,uuid,text,text,text,bigint,jsonb),
  public.famipay_card_record_operation(uuid,uuid,text,text,uuid,text,bigint,text,jsonb),
  public.famipay_card_record_webhook(uuid,text,boolean,jsonb) from public, anon, authenticated;
grant execute on function public.famipay_card_store_cardholder(uuid,uuid,text,text,timestamptz,text,jsonb),
  public.famipay_card_store_card(uuid,uuid,uuid,text,text,text,bigint,jsonb),
  public.famipay_card_record_operation(uuid,uuid,text,text,uuid,text,bigint,text,jsonb),
  public.famipay_card_record_webhook(uuid,text,boolean,jsonb) to service_role;

commit;
