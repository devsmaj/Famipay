begin;

-- Card settlement migration.
-- This ledger uses only sandbox wallet balances; it never touches live wallet funds.

alter table public.famipay_card_fx_quotes
  add column if not exists direction text not null default 'fund'
    check (direction in ('fund','withdraw')),
  add column if not exists rate_source text,
  add column if not exists rate_verified_at timestamptz,
  add column if not exists wallet_credit_xaf bigint not null default 0
    check (wallet_credit_xaf >= 0),
  add column if not exists provider_operation_id uuid,
  add column if not exists idempotency_key text;

alter table public.famipay_card_operations
  add column if not exists quote_id uuid references public.famipay_card_fx_quotes(id),
  add column if not exists wallet_xaf bigint not null default 0
    check (wallet_xaf >= 0),
  add column if not exists settled_at timestamptz,
  add column if not exists failure_code text;

create unique index if not exists famipay_card_fx_idempotency_idx
  on public.famipay_card_fx_quotes(customer_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists famipay_card_operations_provider_idx
  on public.famipay_card_operations(provider_operation_id)
  where provider_operation_id is not null;

create table if not exists public.famipay_card_wallet_journal (
  operation_id uuid not null references public.famipay_card_operations(id),
  phase text not null check (phase in ('reserve','settle','release','credit')),
  available_delta bigint not null,
  reserved_delta bigint not null,
  clearing_delta bigint not null,
  created_at timestamptz not null default now(),
  primary key(operation_id, phase),
  check (available_delta + reserved_delta + clearing_delta = 0)
);

alter table public.famipay_card_wallet_journal enable row level security;
revoke all on public.famipay_card_wallet_journal from public, anon, authenticated;
grant select, insert, update on public.famipay_card_wallet_journal to service_role;

create or replace function public.famipay_card_create_fx_quote(
  p_customer uuid,
  p_card uuid,
  p_direction text,
  p_xaf_amount bigint,
  p_rate_numerator bigint,
  p_rate_denominator bigint,
  p_fee_bps integer,
  p_provider_fee_usd_cents bigint,
  p_rate_source text,
  p_rate_verified_at timestamptz,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
AS $function$
declare
  v_card public.famipay_cards;
  v_quote public.famipay_card_fx_quotes;
  v_fee_xaf bigint;
  v_usd_cents bigint;
  v_credit_xaf bigint;
  v_existing public.famipay_card_fx_quotes;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'Service access required' using errcode = '42501';
  end if;

  if p_customer is null
     or p_card is null
     or p_direction not in ('fund','withdraw')
     or p_xaf_amount < 100
     or p_rate_numerator <= 0
     or p_rate_denominator <= 0
     or p_fee_bps < 0
     or p_fee_bps > 10000
     or p_provider_fee_usd_cents < 0
     or p_rate_source is null
     or length(trim(p_rate_source)) < 8
     or p_rate_verified_at is null
     or p_rate_verified_at > now()
     or p_rate_verified_at < now() - interval '15 minutes'
     or p_idempotency_key is null
     or length(p_idempotency_key) not between 8 and 255 then
    raise exception 'A valid, recent verified card exchange quote is required'
      using errcode = '22023';
  end if;

  select * into v_card
  from public.famipay_cards
  where id = p_card
    and customer_id = p_customer
    and environment = 'test'
  for update;

  if not found or v_card.status <> 'active' then
    raise exception 'Active sandbox card required'
      using errcode = 'P0001';
  end if;

  select * into v_existing
  from public.famipay_card_fx_quotes
  where customer_id = p_customer
    and idempotency_key = p_idempotency_key
  for update;

  if found then
    if v_existing.card_id is distinct from p_card
       or v_existing.direction is distinct from p_direction
       or v_existing.xaf_amount is distinct from p_xaf_amount then
      raise exception 'Idempotency key reused for different quote details'
        using errcode = '23505';
    end if;
    return to_jsonb(v_existing);
  end if;

  v_fee_xaf :=
    ((p_xaf_amount::numeric * p_fee_bps + 9999) / 10000)::bigint;

  if p_direction = 'fund' then
    v_usd_cents :=
      floor(
        ((p_xaf_amount - v_fee_xaf)::numeric
          * 100
          * p_rate_denominator)
        / p_rate_numerator
      )::bigint - p_provider_fee_usd_cents;
    v_credit_xaf := 0;
  else
    v_credit_xaf := p_xaf_amount - v_fee_xaf;
    v_usd_cents :=
      ceil(
        (p_xaf_amount::numeric
          * 100
          * p_rate_denominator)
        / p_rate_numerator
      )::bigint + p_provider_fee_usd_cents;
  end if;

  if v_usd_cents < 1
     or v_usd_cents > 9000000000000000
     or v_credit_xaf < 0 then
    raise exception 'Quote is below the minimum supported amount'
      using errcode = '22023';
  end if;

  if p_direction = 'fund'
     and not exists (
       select 1
       from public.famipay_wallet_accounts
       where user_id = p_customer
         and sandbox_available >= p_xaf_amount
     ) then
    raise exception 'Insufficient sandbox wallet balance'
      using errcode = 'P0001';
  end if;

  insert into public.famipay_card_fx_quotes(
    customer_id, card_id, direction, xaf_amount, usd_cents,
    exchange_rate_numerator, exchange_rate_denominator,
    famipay_fee_xaf, provider_fee_usd_cents, wallet_credit_xaf,
    rate_source, rate_verified_at, expires_at, idempotency_key
  )
  values(
    p_customer, p_card, p_direction, p_xaf_amount, v_usd_cents,
    p_rate_numerator, p_rate_denominator,
    v_fee_xaf, p_provider_fee_usd_cents, v_credit_xaf,
    trim(p_rate_source), p_rate_verified_at,
    now() + interval '5 minutes', p_idempotency_key
  )
  returning * into v_quote;

  return to_jsonb(v_quote);
end
$function$;

create or replace function public.famipay_card_begin_operation(
  p_customer uuid,
  p_quote uuid,
  p_idempotency_key text,
  p_expected_pin_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
AS $function$
declare
  q public.famipay_card_fx_quotes;
  c public.famipay_cards;
  o public.famipay_card_operations;
  pin text;
  account public.famipay_wallet_accounts;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'Service access required' using errcode = '42501';
  end if;

  select * into o
  from public.famipay_card_operations
  where customer_id = p_customer
    and idempotency_key = p_idempotency_key
  for update;

  if found then
    return jsonb_build_object('operation', to_jsonb(o), 'duplicate', true);
  end if;

  select * into q
  from public.famipay_card_fx_quotes
  where id = p_quote
    and customer_id = p_customer
    and consumed_at is null
  for update;

  if not found or q.expires_at <= now() then
    raise exception 'Quote expired or unavailable' using errcode = 'P0001';
  end if;

  select * into c
  from public.famipay_cards
  where id = q.card_id
    and customer_id = p_customer
    and environment = 'test'
  for update;

  if not found or c.status <> 'active' then
    raise exception 'Active sandbox card required' using errcode = 'P0001';
  end if;

  select pin_hash into pin
  from private.account_pins
  where user_id = p_customer
  for update;

  if pin is null or pin is distinct from p_expected_pin_hash then
    raise exception 'Payment PIN changed or unavailable'
      using errcode = '42501';
  end if;

  insert into public.famipay_card_operations(
    customer_id, card_id, operation, idempotency_key,
    status, amount_minor, currency, quote_id, wallet_xaf
  )
  values(
    p_customer, c.id, q.direction, p_idempotency_key,
    'initiated', q.usd_cents, 'USD', q.id,
    case when q.direction = 'fund' then q.xaf_amount else 0 end
  )
  returning * into o;

  if q.direction = 'fund' then
    insert into public.famipay_wallet_accounts(user_id)
    values(p_customer)
    on conflict(user_id) do nothing;

    select * into account
    from public.famipay_wallet_accounts
    where user_id = p_customer
    for update;

    if account.sandbox_available < q.xaf_amount then
      raise exception 'Insufficient sandbox wallet balance'
        using errcode = 'P0001';
    end if;

    update public.famipay_wallet_accounts
    set sandbox_available = sandbox_available - q.xaf_amount,
        sandbox_reserved = sandbox_reserved + q.xaf_amount
    where user_id = p_customer;

    insert into public.famipay_card_wallet_journal(
      operation_id, phase, available_delta, reserved_delta, clearing_delta
    )
    values(o.id, 'reserve', -q.xaf_amount, q.xaf_amount, 0);
  end if;

  update public.famipay_card_fx_quotes
  set consumed_at = now()
  where id = q.id;

  update public.famipay_card_operations
  set status = 'pending', updated_at = now()
  where id = o.id
  returning * into o;

  return jsonb_build_object(
    'operation', to_jsonb(o),
    'quote', to_jsonb(q),
    'duplicate', false
  );
end
$function$;

create or replace function public.famipay_card_settle_operation(
  p_operation uuid,
  p_status text,
  p_provider_operation uuid,
  p_confirmed_balance bigint,
  p_failure_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
AS $function$
declare
  o public.famipay_card_operations;
  q public.famipay_card_fx_quotes;
  a public.famipay_wallet_accounts;
  c public.famipay_cards;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'Service access required' using errcode = '42501';
  end if;

  if p_status not in ('pending','successful','failed','reconciliation_required') then
    raise exception 'Invalid settlement state' using errcode = '22023';
  end if;

  select * into o
  from public.famipay_card_operations
  where id = p_operation
  for update;

  if not found then
    raise exception 'Card operation not found' using errcode = 'P0001';
  end if;

  if o.status in ('successful','failed','cancelled') then
    return jsonb_build_object('operation', to_jsonb(o), 'duplicate', true);
  end if;

  select * into q
  from public.famipay_card_fx_quotes
  where id = o.quote_id
  for update;

  if p_status in ('pending','reconciliation_required') then
    update public.famipay_card_operations
    set status = p_status,
        provider_operation_id = coalesce(p_provider_operation, provider_operation_id),
        failure_code = p_failure_code,
        updated_at = now()
    where id = o.id
    returning * into o;

    return jsonb_build_object('operation', to_jsonb(o), 'settled', false);
  end if;

  if o.operation = 'fund' then
    select * into a
    from public.famipay_wallet_accounts
    where user_id = o.customer_id
    for update;

    if not exists (
      select 1
      from public.famipay_card_wallet_journal
      where operation_id = o.id
        and phase = 'reserve'
    ) or a.sandbox_reserved < o.wallet_xaf then
      raise exception 'Card funding reservation missing'
        using errcode = 'P0001';
    end if;

    if p_status = 'successful' then
      update public.famipay_wallet_accounts
      set sandbox_reserved = sandbox_reserved - o.wallet_xaf
      where user_id = o.customer_id;

      insert into public.famipay_card_wallet_journal(
        operation_id, phase, available_delta, reserved_delta, clearing_delta
      )
      values(o.id, 'settle', 0, -o.wallet_xaf, o.wallet_xaf);
    else
      update public.famipay_wallet_accounts
      set sandbox_available = sandbox_available + o.wallet_xaf,
          sandbox_reserved = sandbox_reserved - o.wallet_xaf
      where user_id = o.customer_id
        and sandbox_available <= 9007199254740991 - o.wallet_xaf;

      if not found then
        raise exception 'Sandbox wallet limit exceeded';
      end if;

      insert into public.famipay_card_wallet_journal(
        operation_id, phase, available_delta, reserved_delta, clearing_delta
      )
      values(o.id, 'release', o.wallet_xaf, -o.wallet_xaf, 0);
    end if;
  elsif o.operation = 'withdraw' and p_status = 'successful' then
    if p_confirmed_balance is null then
      raise exception 'Provider-confirmed card balance required'
        using errcode = '22023';
    end if;

    select * into c
    from public.famipay_cards
    where id = o.card_id
      and customer_id = o.customer_id
    for update;

    if not found then
      raise exception 'Card ownership mismatch'
        using errcode = 'P0001';
    end if;

    update public.famipay_wallet_accounts
    set sandbox_available = sandbox_available + q.wallet_credit_xaf
    where user_id = o.customer_id
      and sandbox_available <= 9007199254740991 - q.wallet_credit_xaf;

    if not found then
      raise exception 'Sandbox wallet limit exceeded';
    end if;

    insert into public.famipay_card_wallet_journal(
      operation_id, phase, available_delta, reserved_delta, clearing_delta
    )
    values(o.id, 'credit', q.wallet_credit_xaf, 0, -q.wallet_credit_xaf);
  end if;

  update public.famipay_card_operations
  set status = p_status,
      provider_operation_id = coalesce(p_provider_operation, provider_operation_id),
      settled_at = now(),
      failure_code = p_failure_code,
      updated_at = now()
  where id = o.id
  returning * into o;

  return jsonb_build_object(
    'operation', to_jsonb(o),
    'settled', true,
    'duplicate', false,
    'sandbox', true
  );
end
$function$;

create or replace function public.famipay_card_owned_operation(
  p_customer uuid,
  p_operation uuid
)
returns jsonb
language sql
security definer
set search_path = ''
AS $function$
  select jsonb_build_object(
    'operation', to_jsonb(o),
    'quote', to_jsonb(q)
  )
  from public.famipay_card_operations o
  left join public.famipay_card_fx_quotes q
    on q.id = o.quote_id
  where o.customer_id = p_customer
    and o.id = p_operation
    and (q.customer_id = p_customer or q.id is null)
$function$;

revoke all on function
  public.famipay_card_create_fx_quote(
    uuid, uuid, text, bigint, bigint, bigint,
    integer, bigint, text, timestamptz, text
  ),
  public.famipay_card_begin_operation(
    uuid, uuid, text, text
  ),
  public.famipay_card_settle_operation(
    uuid, text, uuid, bigint, text
  ),
  public.famipay_card_owned_operation(
    uuid, uuid
  )
from public, anon, authenticated;

grant execute on function
  public.famipay_card_create_fx_quote(
    uuid, uuid, text, bigint, bigint, bigint,
    integer, bigint, text, timestamptz, text
  ),
  public.famipay_card_begin_operation(
    uuid, uuid, text, text
  ),
  public.famipay_card_settle_operation(
    uuid, text, uuid, bigint, text
  ),
  public.famipay_card_owned_operation(
    uuid, uuid
  )
to service_role;

commit;
