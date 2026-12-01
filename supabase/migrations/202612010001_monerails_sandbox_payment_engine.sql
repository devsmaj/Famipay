begin;

create table if not exists public.famipay_wallet_accounts (
  user_id uuid primary key references auth.users(id),
  available bigint not null default 0 check (available between 0 and 9007199254740991),
  reserved bigint not null default 0 check (reserved between 0 and 9007199254740991),
  currency text not null default 'XAF' check (currency = 'XAF'),
  sandbox_available bigint not null default 0 check (sandbox_available between 0 and 9007199254740991),
  sandbox_reserved bigint not null default 0 check (sandbox_reserved between 0 and 9007199254740991)
);

alter table public.famipay_wallet_accounts
  add column if not exists sandbox_available bigint not null default 0
    check (sandbox_available between 0 and 9007199254740991),
  add column if not exists sandbox_reserved bigint not null default 0
    check (sandbox_reserved between 0 and 9007199254740991);

create table if not exists public.famipay_payment_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.famipay_wallet_accounts(user_id),
  idempotency_key uuid not null,
  service text not null default 'mobile_money',
  direction text not null check (direction in ('deposit', 'withdrawal')),
  recipient text not null check (length(recipient) between 1 and 256),
  amount bigint not null check (amount between 100 and 9007199254740991),
  fee bigint not null check (fee between 0 and 9007199254740991),
  currency text not null default 'XAF' check (currency = 'XAF'),
  operator text not null default 'MOOV' check (operator = 'MOOV'),
  country text not null default 'TD' check (country = 'TD'),
  environment text not null default 'test' check (environment = 'test'),
  status text not null default 'initiated',
  client_reference text not null,
  provider_reference text,
  provider_operation_id uuid,
  expires_at timestamptz not null default now() + interval '10 minutes',
  authorization_expires_at timestamptz,
  reconciliation_required boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key),
  check (amount + fee <= 9007199254740991)
);

alter table public.famipay_payment_intents
  add column if not exists direction text not null default 'deposit',
  add column if not exists operator text not null default 'MOOV',
  add column if not exists country text not null default 'TD',
  add column if not exists environment text not null default 'test',
  add column if not exists client_reference text,
  add column if not exists provider_operation_id uuid,
  add column if not exists authorization_expires_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.famipay_payment_intents
  drop constraint if exists famipay_payment_intents_status_check,
  add constraint famipay_payment_intents_status_check check (
    status in (
      'initiated', 'authorized', 'pending', 'processing', 'requires_otp',
      'successful', 'failed', 'expired', 'cancelled', 'reversed',
      'reconciliation_required'
    )
  );
alter table public.famipay_payment_intents
  alter column expires_at set default now() + interval '10 minutes';

create unique index if not exists famipay_payment_client_reference_key
  on public.famipay_payment_intents(client_reference)
  where client_reference is not null;
create unique index if not exists famipay_payment_provider_reference_key
  on public.famipay_payment_intents(provider_reference)
  where provider_reference is not null;

create table if not exists public.famipay_monerails_sandbox_operations (
  provider_id uuid primary key,
  payment_id uuid not null unique references public.famipay_payment_intents(id),
  client_reference text not null unique,
  direction text not null check (direction in ('deposit', 'withdrawal')),
  recipient text not null check (recipient ~ '^235[0-9]{8}$'),
  amount bigint not null check (amount > 0),
  fee bigint,
  currency text not null check (currency = 'XAF'),
  operator text not null check (operator = 'MOOV'),
  country text not null check (country = 'TD'),
  livemode boolean not null check (livemode = false),
  status text not null check (status in (
    'pending', 'requires_otp', 'processing', 'succeeded', 'failed', 'expired'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.famipay_monerails_sandbox_operations
  add column if not exists recipient text;
update public.famipay_monerails_sandbox_operations o
set recipient = p.recipient
from public.famipay_payment_intents p
where p.id = o.payment_id and o.recipient is null;
alter table public.famipay_monerails_sandbox_operations
  alter column recipient set not null,
  drop constraint if exists famipay_monerails_sandbox_operations_recipient_check,
  add constraint famipay_monerails_sandbox_operations_recipient_check
    check (recipient ~ '^235[0-9]{8}$');

create table if not exists public.famipay_monerails_sandbox_events (
  event_id uuid primary key,
  event_type text not null,
  provider_id uuid,
  client_reference text,
  recipient text,
  amount bigint,
  fee bigint,
  currency text,
  operator text,
  country text,
  livemode boolean not null default false check (livemode = false),
  payload jsonb not null,
  processing_status text not null default 'received' check (processing_status in (
    'received', 'processing', 'processed', 'duplicate', 'unmatched', 'conflict', 'retry'
  )),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  error_code text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

alter table public.famipay_monerails_sandbox_events
  add column if not exists currency text,
  add column if not exists fee bigint,
  add column if not exists recipient text,
  add column if not exists operator text,
  add column if not exists country text,
  add column if not exists livemode boolean not null default false,
  add column if not exists payload jsonb,
  add column if not exists processing_status text not null default 'received',
  add column if not exists attempt_count integer not null default 0,
  add column if not exists error_code text,
  add column if not exists received_at timestamptz not null default now(),
  add column if not exists processed_at timestamptz;

create unique index if not exists famipay_monerails_sandbox_events_event_id_key
  on public.famipay_monerails_sandbox_events(event_id);
create index if not exists famipay_monerails_sandbox_events_pending_idx
  on public.famipay_monerails_sandbox_events(received_at)
  where processing_status in ('received', 'unmatched', 'retry');

create table if not exists public.famipay_sandbox_wallet_journal (
  payment_id uuid not null references public.famipay_payment_intents(id),
  phase text not null check (phase in ('reserve', 'settle', 'release')),
  available_delta bigint not null,
  reserved_delta bigint not null,
  clearing_delta bigint not null,
  created_at timestamptz not null default now(),
  primary key (payment_id, phase),
  check (available_delta + reserved_delta + clearing_delta = 0)
);

create table if not exists public.famipay_payment_reconciliation (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.famipay_payment_intents(id),
  provider_id uuid,
  event_id uuid references public.famipay_monerails_sandbox_events(event_id),
  reason text not null check (reason in (
    'provider_operation_unmatched', 'provider_data_conflict', 'provider_status_uncertain'
  )),
  status text not null default 'pending' check (status in ('pending', 'processing', 'resolved')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists famipay_payment_reconciliation_unresolved_key
  on public.famipay_payment_reconciliation(provider_id, event_id, reason)
  where status <> 'resolved';
create unique index if not exists famipay_payment_reconciliation_uncertain_payment_key
  on public.famipay_payment_reconciliation(payment_id, reason)
  where status <> 'resolved' and provider_id is null and event_id is null;
create index if not exists famipay_payment_reconciliation_ready_idx
  on public.famipay_payment_reconciliation(next_attempt_at)
  where status = 'pending';

create table if not exists public.famipay_transaction_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  payment_id uuid not null references public.famipay_payment_intents(id),
  event_type text not null,
  created_at timestamptz not null default now(),
  unique (payment_id, event_type)
);

alter table public.famipay_wallet_accounts enable row level security;
alter table public.famipay_payment_intents enable row level security;
alter table public.famipay_monerails_sandbox_operations enable row level security;
alter table public.famipay_monerails_sandbox_events enable row level security;
alter table public.famipay_sandbox_wallet_journal enable row level security;
alter table public.famipay_payment_reconciliation enable row level security;
alter table public.famipay_transaction_notifications enable row level security;

revoke all on public.famipay_wallet_accounts,
  public.famipay_payment_intents,
  public.famipay_monerails_sandbox_operations,
  public.famipay_monerails_sandbox_events,
  public.famipay_sandbox_wallet_journal,
  public.famipay_payment_reconciliation,
  public.famipay_transaction_notifications
from public, anon, authenticated;

grant select, insert, update on public.famipay_wallet_accounts,
  public.famipay_payment_intents,
  public.famipay_monerails_sandbox_operations,
  public.famipay_monerails_sandbox_events,
  public.famipay_sandbox_wallet_journal,
  public.famipay_payment_reconciliation,
  public.famipay_transaction_notifications
to service_role;

create or replace function public.famipay_sandbox_wallet_balance(p_user uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'available', a.sandbox_available,
    'reserved', a.sandbox_reserved,
    'currency', a.currency,
    'sandbox', true
  )
  from public.famipay_wallet_accounts a
  where a.user_id = p_user
$$;

create or replace function public.famipay_sandbox_create_intent(
  p_user uuid,
  p_direction text,
  p_amount bigint,
  p_fee bigint,
  p_recipient text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing public.famipay_payment_intents;
  created public.famipay_payment_intents;
  reference text;
begin
  if p_user is null
    or p_direction is null or p_direction not in ('deposit', 'withdrawal')
    or p_amount is null or p_amount < 100 or p_amount > 9007199254740991
    or p_fee is null or p_fee < 0 or p_fee > 9007199254740991
    or p_amount + p_fee > 9007199254740991
    or p_idempotency_key is null
    or p_recipient is null or length(trim(p_recipient)) not between 1 and 256 then
    raise exception 'Invalid sandbox payment intent';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_user and active and role = 'customer' and onboarding_complete
  ) then
    raise exception 'Active onboarded customer required' using errcode = '42501';
  end if;

  insert into public.famipay_wallet_accounts(user_id)
  values (p_user)
  on conflict (user_id) do nothing;

  reference := 'fp_' || replace(gen_random_uuid()::text, '-', '');
  insert into public.famipay_payment_intents(
    user_id, idempotency_key, service, direction, recipient, amount, fee,
    currency, operator, country, environment, status, client_reference
  )
  values (
    p_user, p_idempotency_key, 'mobile_money', p_direction, trim(p_recipient),
    p_amount, p_fee, 'XAF', 'MOOV', 'TD', 'test', 'initiated', reference
  )
  on conflict (user_id, idempotency_key) do nothing
  returning * into created;
  if not found then
    select * into existing
    from public.famipay_payment_intents
    where user_id = p_user and idempotency_key = p_idempotency_key
    for update;
    if not found
      or existing.direction <> p_direction
      or existing.amount <> p_amount
      or existing.fee <> p_fee
      or existing.recipient <> trim(p_recipient)
      or existing.environment <> 'test' then
      raise exception 'Idempotency key reused with different payment details'
        using errcode = '23505';
    end if;
    return to_jsonb(existing);
  end if;
  insert into public.famipay_transaction_notifications(user_id, payment_id, event_type)
  values (
    p_user,
    created.id,
    case when p_direction = 'deposit' then 'deposit_initiated' else 'withdrawal_initiated' end
  )
  on conflict (payment_id, event_type) do nothing;
  return to_jsonb(created);
end
$$;

create or replace function public.famipay_sandbox_authorize_payment(
  p_user uuid,
  p_payment_id uuid,
  p_expected_pin_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment public.famipay_payment_intents;
  current_hash text;
begin
  select pin_hash into current_hash
  from private.account_pins
  where user_id = p_user
  for update;
  if current_hash is null or current_hash <> p_expected_pin_hash then
    raise exception 'Payment PIN changed or is unavailable' using errcode = '42501';
  end if;

  select * into payment
  from public.famipay_payment_intents
  where id = p_payment_id and user_id = p_user and environment = 'test'
  for update;
  if not found or payment.status <> 'initiated' or payment.expires_at <= now() then
    raise exception 'Payment authorization unavailable' using errcode = 'P0001';
  end if;

  update public.famipay_payment_intents
  set status = 'authorized',
      authorization_expires_at = now() + interval '2 minutes',
      updated_at = now()
  where id = payment.id
  returning * into payment;
  return to_jsonb(payment);
end
$$;

create or replace function public.famipay_sandbox_claim_payment(
  p_user uuid,
  p_payment_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment public.famipay_payment_intents;
  account public.famipay_wallet_accounts;
  total bigint;
begin
  select * into payment
  from public.famipay_payment_intents
  where id = p_payment_id and user_id = p_user and environment = 'test'
  for update;
  if not found then return null; end if;
  if payment.status <> 'authorized'
    or payment.authorization_expires_at is null
    or payment.authorization_expires_at <= now() then
    return jsonb_build_object('claimed', false, 'payment', to_jsonb(payment));
  end if;

  if payment.direction = 'withdrawal' then
    total := payment.amount + payment.fee;
    select * into account
    from public.famipay_wallet_accounts
    where user_id = p_user
    for update;
    if not found or account.sandbox_available < total then
      update public.famipay_payment_intents
      set status = 'failed', updated_at = now()
      where id = payment.id
      returning * into payment;
      return jsonb_build_object('claimed', false, 'payment', to_jsonb(payment));
    end if;

    update public.famipay_wallet_accounts
    set sandbox_available = sandbox_available - total,
        sandbox_reserved = sandbox_reserved + total
    where user_id = p_user;
    insert into public.famipay_sandbox_wallet_journal(
      payment_id, phase, available_delta, reserved_delta, clearing_delta
    ) values (payment.id, 'reserve', -total, total, 0);
  end if;

  update public.famipay_payment_intents
  set status = 'pending', updated_at = now()
  where id = payment.id
  returning * into payment;
  insert into public.famipay_transaction_notifications(user_id, payment_id, event_type)
  values (payment.user_id, payment.id, 'payment_pending')
  on conflict (payment_id, event_type) do nothing;
  return jsonb_build_object('claimed', true, 'payment', to_jsonb(payment));
end
$$;

create or replace function public.famipay_sandbox_register_provider_operation(
  p_payment_id uuid,
  p_provider_id uuid,
  p_status text,
  p_amount bigint,
  p_fee bigint,
  p_currency text,
  p_operator text,
  p_country text,
  p_client_reference text,
  p_recipient text,
  p_livemode boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment public.famipay_payment_intents;
  operation public.famipay_monerails_sandbox_operations;
begin
  select * into payment
  from public.famipay_payment_intents
  where id = p_payment_id and environment = 'test'
  for update;
  if not found then raise exception 'Payment intent not found'; end if;

  if p_provider_id is null or p_status is null or p_livemode is distinct from false
    or p_amount is distinct from payment.amount
    or (p_fee is not null and p_fee is distinct from payment.fee)
    or (payment.direction = 'withdrawal' and p_fee is null)
    or (p_status = 'succeeded' and p_fee is null)
    or p_currency is distinct from payment.currency
    or p_operator is distinct from payment.operator
    or p_country is distinct from payment.country
    or p_client_reference is distinct from payment.client_reference
    or p_recipient is distinct from payment.recipient
    or p_status not in ('pending', 'requires_otp', 'processing', 'succeeded', 'failed', 'expired') then
    insert into public.famipay_payment_reconciliation(payment_id, provider_id, reason)
    values (payment.id, p_provider_id, 'provider_data_conflict')
    on conflict do nothing;
    update public.famipay_payment_intents
    set reconciliation_required = true,
        status = 'reconciliation_required',
        updated_at = now()
    where id = payment.id;
    return jsonb_build_object('registered', false, 'reconciliation_required', true);
  end if;

  insert into public.famipay_monerails_sandbox_operations(
    provider_id, payment_id, client_reference, direction, recipient, amount, fee,
    currency, operator, country, livemode, status
  )
  values (
    p_provider_id, payment.id, payment.client_reference, payment.direction,
    p_recipient,
    p_amount, p_fee, p_currency, p_operator, p_country, false, p_status
  )
  on conflict do nothing;

  select * into operation
  from public.famipay_monerails_sandbox_operations
  where payment_id = payment.id or provider_id = p_provider_id
  for update;
  if not found or operation.payment_id <> payment.id
    or operation.provider_id <> p_provider_id
    or operation.client_reference <> payment.client_reference
    or operation.recipient <> payment.recipient
    or operation.amount <> p_amount or operation.fee <> p_fee
    or operation.direction <> payment.direction then
    insert into public.famipay_payment_reconciliation(payment_id, provider_id, reason)
    values (payment.id, p_provider_id, 'provider_data_conflict')
    on conflict do nothing;
    update public.famipay_payment_intents
    set reconciliation_required = true, status = 'reconciliation_required', updated_at = now()
    where id = payment.id;
    return jsonb_build_object('registered', false, 'reconciliation_required', true);
  end if;

  update public.famipay_payment_intents
  set provider_reference = p_provider_id::text,
      provider_operation_id = p_provider_id,
      status = case when payment.status in ('successful', 'failed', 'expired', 'cancelled', 'reversed') then payment.status
                    when p_status = 'requires_otp' then 'requires_otp'
                    when p_status in ('processing', 'pending') then p_status
                    else status end,
      updated_at = now()
  where id = payment.id
  returning * into payment;
  return jsonb_build_object('payment', to_jsonb(payment), 'operation', to_jsonb(operation));
end
$$;

create or replace function public.famipay_sandbox_record_webhook(
  p_event_id uuid,
  p_event_type text,
  p_provider_id uuid,
  p_client_reference text,
  p_recipient text,
  p_amount bigint,
  p_fee bigint,
  p_currency text,
  p_operator text,
  p_country text,
  p_livemode boolean,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_id uuid;
begin
  if p_event_id is null or p_event_type is null or p_event_type not in (
      'collection.succeeded', 'collection.failed', 'collection.expired',
      'payout.succeeded', 'payout.failed'
    )
    or p_provider_id is null or p_livemode is distinct from false
    or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Invalid sandbox webhook event';
  end if;

  insert into public.famipay_monerails_sandbox_events(
    event_id, event_type, provider_id, client_reference, recipient, amount, fee,
    currency, operator, country, livemode, payload, processing_status
  )
  values (
    p_event_id, p_event_type, p_provider_id, p_client_reference, p_recipient,
    p_amount, p_fee,
    p_currency, p_operator, p_country, false, p_payload, 'received'
  )
  on conflict (event_id) do nothing
  returning event_id into inserted_id;

  if inserted_id is null then
    return jsonb_build_object('received', true, 'duplicate', true);
  end if;
  return jsonb_build_object('received', true, 'duplicate', false);
end
$$;

create or replace function public.famipay_sandbox_reconcile_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_row public.famipay_monerails_sandbox_events;
  operation public.famipay_monerails_sandbox_operations;
  payment public.famipay_payment_intents;
  outcome text;
  settled_fee bigint;
  expected_direction text;
begin
  select * into event_row
  from public.famipay_monerails_sandbox_events
  where event_id = p_event_id
  for update;
  if not found then raise exception 'Sandbox webhook event not found'; end if;
  if event_row.processing_status = 'processed' then
    return jsonb_build_object('settled', true, 'duplicate', true);
  end if;
  outcome := split_part(event_row.event_type, '.', 2);

  select * into operation
  from public.famipay_monerails_sandbox_operations
  where provider_id = event_row.provider_id;
  if found then
    select * into payment
    from public.famipay_payment_intents
    where id = operation.payment_id;
    settled_fee := coalesce(event_row.fee, operation.fee, payment.fee);
  else
    select * into payment
    from public.famipay_payment_intents
    where client_reference = event_row.client_reference
      and environment = 'test'
    for update;
    if not found then
      return public.famipay_sandbox_settle_provider_operation(
        event_row.provider_id, outcome, event_row.amount, event_row.fee,
        event_row.currency, event_row.operator, event_row.country,
        event_row.client_reference, event_row.recipient, event_row.livemode,
        event_row.event_id
      );
    end if;

    expected_direction := case
      when event_row.event_type like 'collection.%' then 'deposit'
      when event_row.event_type like 'payout.%' then 'withdrawal'
      else null
    end;
    settled_fee := coalesce(event_row.fee, payment.fee);
    if payment.status not in ('pending', 'processing', 'requires_otp', 'reconciliation_required')
      or payment.direction is distinct from expected_direction
      or payment.provider_operation_id is not null
      or event_row.amount is distinct from payment.amount
      or settled_fee is distinct from payment.fee
      or event_row.currency is distinct from payment.currency
      or event_row.operator is distinct from payment.operator
      or event_row.country is distinct from payment.country
      or event_row.recipient is distinct from payment.recipient
      or event_row.client_reference is distinct from payment.client_reference
      or event_row.livemode is distinct from false then
      insert into public.famipay_payment_reconciliation(
        payment_id, provider_id, event_id, reason, last_error_code
      ) values (
        payment.id, event_row.provider_id, event_row.event_id,
        'provider_data_conflict', 'webhook_data_mismatch'
      )
      on conflict do nothing;
      update public.famipay_payment_intents
      set reconciliation_required = true,
          status = 'reconciliation_required',
          updated_at = now()
      where id = payment.id;
      update public.famipay_monerails_sandbox_events
      set processing_status = 'conflict',
          error_code = 'webhook_data_mismatch',
          attempt_count = attempt_count + 1
      where event_id = event_row.event_id;
      return jsonb_build_object('settled', false, 'reconciliation_required', true);
    end if;

    insert into public.famipay_monerails_sandbox_operations(
      provider_id, payment_id, client_reference, direction, recipient,
      amount, fee, currency, operator, country, livemode, status
    ) values (
      event_row.provider_id, payment.id, payment.client_reference,
      payment.direction, payment.recipient, payment.amount, payment.fee,
      payment.currency, payment.operator, payment.country, false, outcome
    )
    on conflict do nothing;
    select * into operation
    from public.famipay_monerails_sandbox_operations
    where provider_id = event_row.provider_id
    for update;
    if not found or operation.payment_id <> payment.id
      or operation.client_reference <> payment.client_reference
      or operation.direction <> payment.direction
      or operation.recipient <> payment.recipient
      or operation.amount <> payment.amount
      or operation.fee is distinct from payment.fee then
      insert into public.famipay_payment_reconciliation(
        payment_id, provider_id, event_id, reason, last_error_code
      ) values (
        payment.id, event_row.provider_id, event_row.event_id,
        'provider_data_conflict', 'provider_operation_conflict'
      )
      on conflict do nothing;
      update public.famipay_payment_intents
      set reconciliation_required = true,
          status = 'reconciliation_required',
          updated_at = now()
      where id = payment.id;
      update public.famipay_monerails_sandbox_events
      set processing_status = 'conflict',
          error_code = 'provider_operation_conflict',
          attempt_count = attempt_count + 1
      where event_id = event_row.event_id;
      return jsonb_build_object('settled', false, 'reconciliation_required', true);
    end if;
    update public.famipay_payment_intents
    set provider_reference = event_row.provider_id::text,
        provider_operation_id = event_row.provider_id,
        updated_at = now()
    where id = payment.id;
  end if;

  return public.famipay_sandbox_settle_provider_operation(
    event_row.provider_id,
    outcome,
    event_row.amount,
    settled_fee,
    event_row.currency,
    event_row.operator,
    event_row.country,
    event_row.client_reference,
    event_row.recipient,
    event_row.livemode,
    event_row.event_id
  );
end
$$;

create or replace function public.famipay_sandbox_settle_provider_operation(
  p_provider_id uuid,
  p_status text,
  p_amount bigint,
  p_fee bigint,
  p_currency text,
  p_operator text,
  p_country text,
  p_client_reference text,
  p_recipient text,
  p_livemode boolean,
  p_event_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  operation public.famipay_monerails_sandbox_operations;
  payment public.famipay_payment_intents;
  account public.famipay_wallet_accounts;
  total bigint;
  net_amount bigint;
  phase_name text;
begin
  select * into operation
  from public.famipay_monerails_sandbox_operations
  where provider_id = p_provider_id
  for update;
  if not found then
    insert into public.famipay_payment_reconciliation(
      provider_id, event_id, reason, last_error_code
    )
    values (p_provider_id, p_event_id, 'provider_operation_unmatched', 'operation_not_registered')
    on conflict do nothing;
    update public.famipay_monerails_sandbox_events
    set processing_status = 'unmatched', error_code = 'operation_not_registered',
        attempt_count = attempt_count + 1
    where event_id = p_event_id;
    return jsonb_build_object('settled', false, 'reconciliation_required', true);
  end if;

  select * into payment
  from public.famipay_payment_intents
  where id = operation.payment_id
  for update;

  if p_status is null
    or p_livemode is distinct from false
    or p_amount is distinct from operation.amount
    or (p_fee is not null and p_fee is distinct from payment.fee)
    or (p_status = 'succeeded' and p_fee is null)
    or (operation.direction = 'withdrawal' and p_fee is distinct from payment.fee)
    or p_currency is distinct from operation.currency
    or p_operator is distinct from operation.operator
    or p_country is distinct from operation.country
    or p_client_reference is distinct from operation.client_reference
    or p_recipient is distinct from operation.recipient
    or p_status not in ('pending', 'requires_otp', 'processing', 'succeeded', 'failed', 'expired') then
    insert into public.famipay_payment_reconciliation(
      payment_id, provider_id, event_id, reason, last_error_code
    )
    values (payment.id, p_provider_id, p_event_id, 'provider_data_conflict', 'provider_data_mismatch')
    on conflict do nothing;
    update public.famipay_payment_intents
    set reconciliation_required = true, status = 'reconciliation_required', updated_at = now()
    where id = payment.id;
    update public.famipay_monerails_sandbox_events
    set processing_status = 'conflict', error_code = 'provider_data_mismatch',
        attempt_count = attempt_count + 1
    where event_id = p_event_id;
    return jsonb_build_object('settled', false, 'reconciliation_required', true);
  end if;

  if payment.status in ('successful', 'failed', 'expired', 'cancelled', 'reversed') then
    if (payment.status = 'successful' and p_status = 'succeeded')
      or (payment.status = 'failed' and p_status = 'failed')
      or (payment.status = 'expired' and p_status = 'expired') then
      update public.famipay_monerails_sandbox_events
      set processing_status = 'processed', processed_at = now()
      where event_id = p_event_id;
      return jsonb_build_object('settled', true, 'duplicate', true, 'status', payment.status);
    end if;
    insert into public.famipay_payment_reconciliation(
      payment_id, provider_id, event_id, reason, last_error_code
    )
    values (payment.id, p_provider_id, p_event_id, 'provider_data_conflict', 'terminal_status_conflict')
    on conflict do nothing;
    update public.famipay_monerails_sandbox_events
    set processing_status = 'conflict', error_code = 'terminal_status_conflict',
        attempt_count = attempt_count + 1
    where event_id = p_event_id;
    return jsonb_build_object('settled', false, 'reconciliation_required', true);
  end if;

  update public.famipay_monerails_sandbox_operations
  set status = p_status, fee = coalesce(p_fee, fee), updated_at = now()
  where provider_id = p_provider_id;

  if p_status in ('pending', 'processing', 'requires_otp') then
    update public.famipay_payment_intents
    set status = p_status, updated_at = now()
    where id = payment.id;
    if p_status = 'requires_otp' then
      insert into public.famipay_transaction_notifications(user_id, payment_id, event_type)
      values (payment.user_id, payment.id, 'requires_otp')
      on conflict (payment_id, event_type) do nothing;
    end if;
    update public.famipay_monerails_sandbox_events
    set processing_status = 'processed', processed_at = now()
    where event_id = p_event_id;
    return jsonb_build_object('settled', true, 'duplicate', false, 'status', p_status);
  end if;

  total := payment.amount + payment.fee;
  if p_status = 'succeeded' and payment.direction = 'deposit' then
    net_amount := p_amount - p_fee;
    if net_amount <= 0 or net_amount > 9007199254740991 then
      raise exception 'Invalid settled collection net amount';
    end if;
    update public.famipay_wallet_accounts
    set sandbox_available = sandbox_available + net_amount
    where user_id = payment.user_id
      and sandbox_available <= 9007199254740991 - net_amount;
    if not found then raise exception 'Sandbox wallet balance limit exceeded'; end if;
    insert into public.famipay_sandbox_wallet_journal(
      payment_id, phase, available_delta, reserved_delta, clearing_delta
    ) values (payment.id, 'settle', net_amount, 0, -net_amount);
    phase_name := 'deposit_successful';
  elsif p_status = 'succeeded' and payment.direction = 'withdrawal' then
    select * into account from public.famipay_wallet_accounts
    where user_id = payment.user_id for update;
    if not exists (
      select 1 from public.famipay_sandbox_wallet_journal
      where payment_id = payment.id and phase = 'reserve' and reserved_delta = total
    ) or account.sandbox_reserved < total then
      raise exception 'Withdrawal reservation missing';
    end if;
    update public.famipay_wallet_accounts
    set sandbox_reserved = sandbox_reserved - total
    where user_id = payment.user_id;
    insert into public.famipay_sandbox_wallet_journal(
      payment_id, phase, available_delta, reserved_delta, clearing_delta
    ) values (payment.id, 'settle', 0, -total, total);
    phase_name := 'withdrawal_successful';
  else
    if payment.direction = 'withdrawal' then
      select * into account from public.famipay_wallet_accounts
      where user_id = payment.user_id for update;
      if not exists (
        select 1 from public.famipay_sandbox_wallet_journal
        where payment_id = payment.id and phase = 'reserve' and reserved_delta = total
      ) or account.sandbox_reserved < total then
        raise exception 'Withdrawal reservation missing';
      end if;
      update public.famipay_wallet_accounts
      set sandbox_available = sandbox_available + total,
          sandbox_reserved = sandbox_reserved - total
      where user_id = payment.user_id
        and sandbox_available <= 9007199254740991 - total;
      if not found then raise exception 'Sandbox wallet balance limit exceeded'; end if;
      insert into public.famipay_sandbox_wallet_journal(
        payment_id, phase, available_delta, reserved_delta, clearing_delta
      ) values (payment.id, 'release', total, -total, 0);
    end if;
    phase_name := case
      when payment.direction = 'withdrawal' and p_status = 'expired' then 'withdrawal_expired'
      when payment.direction = 'withdrawal' then 'withdrawal_failed'
      when p_status = 'expired' then 'deposit_expired'
      else 'deposit_failed'
    end;
  end if;

  update public.famipay_payment_intents
  set status = case when p_status = 'succeeded' then 'successful'
                    when p_status = 'expired' then 'expired'
                    else 'failed' end,
      provider_reference = p_provider_id::text,
      reconciliation_required = false,
      updated_at = now()
  where id = payment.id
  returning * into payment;

  insert into public.famipay_transaction_notifications(user_id, payment_id, event_type)
  values (payment.user_id, payment.id, phase_name)
  on conflict (payment_id, event_type) do nothing;
  update public.famipay_payment_reconciliation
  set payment_id = coalesce(payment_id, payment.id),
      status = 'resolved',
      updated_at = now()
  where status <> 'resolved'
    and (payment_id = payment.id or provider_id = p_provider_id or event_id = p_event_id);
  update public.famipay_monerails_sandbox_events
  set processing_status = 'processed', processed_at = now(), error_code = null
  where event_id = p_event_id;

  return jsonb_build_object(
    'settled', true,
    'duplicate', false,
    'status', payment.status,
    'sandbox', true
  );
end
$$;

create or replace function public.famipay_sandbox_owned_payment(
  p_user uuid,
  p_payment_id uuid
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object('payment', to_jsonb(p))
  from public.famipay_payment_intents p
  where p.id = p_payment_id and p.user_id = p_user and p.environment = 'test'
$$;

create or replace function public.famipay_sandbox_mark_uncertain(
  p_payment_id uuid,
  p_error_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment public.famipay_payment_intents;
begin
  if p_error_code is null or p_error_code !~ '^[a-z_]{1,48}$' then
    raise exception 'Invalid reconciliation code';
  end if;
  select * into payment from public.famipay_payment_intents
  where id = p_payment_id and environment = 'test'
  for update;
  if not found then raise exception 'Payment intent not found'; end if;

  if payment.status not in ('successful', 'failed', 'expired', 'cancelled', 'reversed') then
    update public.famipay_payment_intents
    set status = 'reconciliation_required',
        reconciliation_required = true,
        updated_at = now()
    where id = payment.id
    returning * into payment;
    insert into public.famipay_payment_reconciliation(
      payment_id, reason, last_error_code
    ) values (payment.id, 'provider_status_uncertain', p_error_code)
    on conflict do nothing;
  end if;
  return to_jsonb(payment);
end
$$;

create or replace function public.famipay_pin_replace(
  p_user uuid,
  p_expected_hash text,
  p_hash text,
  p_salt text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_hash is null or p_salt is null
    or p_hash !~ '^[a-f0-9]{128}$'
    or p_salt !~ '^[a-f0-9]{32}$' then
    raise exception 'Invalid PIN format';
  end if;

  update private.account_pins
  set pin_hash = p_hash, pin_salt = p_salt
  where user_id = p_user and pin_hash = p_expected_hash;
  if not found then return jsonb_build_object('changed', false); end if;

  update public.famipay_payment_intents
  set status = 'initiated',
      authorization_expires_at = null,
      updated_at = now()
  where user_id = p_user
    and environment = 'test'
    and status = 'authorized';
  return jsonb_build_object('changed', true);
end
$$;

revoke all on function public.famipay_sandbox_wallet_balance(uuid),
  public.famipay_sandbox_create_intent(uuid, text, bigint, bigint, text, uuid),
  public.famipay_sandbox_authorize_payment(uuid, uuid, text),
  public.famipay_sandbox_claim_payment(uuid, uuid),
  public.famipay_sandbox_register_provider_operation(uuid, uuid, text, bigint, bigint, text, text, text, text, text, boolean),
  public.famipay_sandbox_record_webhook(uuid, text, uuid, text, text, bigint, bigint, text, text, text, boolean, jsonb),
  public.famipay_sandbox_reconcile_event(uuid),
  public.famipay_sandbox_settle_provider_operation(uuid, text, bigint, bigint, text, text, text, text, text, boolean, uuid),
  public.famipay_sandbox_owned_payment(uuid, uuid),
  public.famipay_sandbox_mark_uncertain(uuid, text),
  public.famipay_pin_replace(uuid, text, text, text)
from public, anon, authenticated;

grant execute on function public.famipay_sandbox_wallet_balance(uuid),
  public.famipay_sandbox_create_intent(uuid, text, bigint, bigint, text, uuid),
  public.famipay_sandbox_authorize_payment(uuid, uuid, text),
  public.famipay_sandbox_claim_payment(uuid, uuid),
  public.famipay_sandbox_register_provider_operation(uuid, uuid, text, bigint, bigint, text, text, text, text, text, boolean),
  public.famipay_sandbox_record_webhook(uuid, text, uuid, text, text, bigint, bigint, text, text, text, boolean, jsonb),
  public.famipay_sandbox_reconcile_event(uuid),
  public.famipay_sandbox_settle_provider_operation(uuid, text, bigint, bigint, text, text, text, text, text, boolean, uuid),
  public.famipay_sandbox_owned_payment(uuid, uuid),
  public.famipay_sandbox_mark_uncertain(uuid, text),
  public.famipay_pin_replace(uuid, text, text, text)
to service_role;

commit;
