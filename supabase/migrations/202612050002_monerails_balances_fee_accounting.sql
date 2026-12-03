begin;

alter table public.famipay_payment_intents
  add column if not exists famipay_fee bigint generated always as (fee) stored,
  add column if not exists provider_fee bigint
    check (provider_fee between 0 and 9007199254740991),
  add column if not exists balance_before bigint
    check (balance_before between 0 and 9007199254740991),
  add column if not exists balance_after bigint
    check (balance_after between 0 and 9007199254740991);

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
      if found then
        update public.famipay_payment_intents
        set status = 'failed',
            balance_before = account.sandbox_available,
            balance_after = account.sandbox_available,
            updated_at = now()
        where id = payment.id
        returning * into payment;
      else
        update public.famipay_payment_intents
        set status = 'failed', updated_at = now()
        where id = payment.id
        returning * into payment;
      end if;
      insert into public.famipay_transaction_notifications(user_id, payment_id, event_type)
      values (payment.user_id, payment.id, 'withdrawal_failed')
      on conflict (payment_id, event_type) do nothing;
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
  set status = 'pending',
      balance_before = case
        when payment.direction = 'withdrawal' then account.sandbox_available
        else balance_before
      end,
      balance_after = null,
      updated_at = now()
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
    or (p_fee is not null and (p_fee < 0 or p_fee > 9007199254740991))
    or (p_status = 'succeeded' and p_fee is null)
    or (payment.direction = 'withdrawal' and p_fee is null)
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
    p_recipient, p_amount, p_fee, p_currency, p_operator, p_country, false, p_status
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
    or operation.amount <> p_amount
    or operation.direction <> payment.direction then
    insert into public.famipay_payment_reconciliation(payment_id, provider_id, reason)
    values (payment.id, p_provider_id, 'provider_data_conflict')
    on conflict do nothing;
    update public.famipay_payment_intents
    set reconciliation_required = true, status = 'reconciliation_required', updated_at = now()
    where id = payment.id;
    return jsonb_build_object('registered', false, 'reconciliation_required', true);
  end if;

  update public.famipay_monerails_sandbox_operations
  set fee = coalesce(p_fee, fee), status = p_status, updated_at = now()
  where provider_id = p_provider_id
  returning * into operation;

  update public.famipay_payment_intents
  set provider_reference = p_provider_id::text,
      provider_operation_id = p_provider_id,
      provider_fee = coalesce(p_fee, provider_fee),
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
  wallet_credit bigint;
  before_balance bigint;
  after_balance bigint;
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
    or (p_fee is not null and (p_fee < 0 or p_fee > 9007199254740991))
    or (p_status = 'succeeded' and p_fee is null)
    or (operation.direction = 'withdrawal' and p_fee is null)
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
    set status = p_status,
        provider_fee = coalesce(p_fee, provider_fee),
        updated_at = now()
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
  if payment.direction = 'deposit' then
    select * into account
    from public.famipay_wallet_accounts
    where user_id = payment.user_id
    for update;
    if not found then raise exception 'Sandbox wallet account not found'; end if;
    before_balance := account.sandbox_available;

    if p_status = 'succeeded' then
      wallet_credit := payment.amount - payment.fee;
      if wallet_credit <= 0 or wallet_credit > 9007199254740991 then
        raise exception 'Invalid settled collection net amount';
      end if;
      update public.famipay_wallet_accounts
      set sandbox_available = sandbox_available + wallet_credit
      where user_id = payment.user_id
        and sandbox_available <= 9007199254740991 - wallet_credit
      returning sandbox_available into after_balance;
      if not found then raise exception 'Sandbox wallet balance limit exceeded'; end if;
      insert into public.famipay_sandbox_wallet_journal(
        payment_id, phase, available_delta, reserved_delta, clearing_delta
      ) values (payment.id, 'settle', wallet_credit, 0, -wallet_credit);
      phase_name := 'deposit_successful';
    else
      after_balance := before_balance;
      phase_name := case when p_status = 'expired' then 'deposit_expired' else 'deposit_failed' end;
    end if;
  else
    select * into account
    from public.famipay_wallet_accounts
    where user_id = payment.user_id
    for update;
    if not found then raise exception 'Sandbox wallet account not found'; end if;
    before_balance := payment.balance_before;
    if not exists (
      select 1 from public.famipay_sandbox_wallet_journal
      where payment_id = payment.id and phase = 'reserve' and reserved_delta = total
    ) or account.sandbox_reserved < total then
      raise exception 'Withdrawal reservation missing';
    end if;

    if p_status = 'succeeded' then
      update public.famipay_wallet_accounts
      set sandbox_reserved = sandbox_reserved - total
      where user_id = payment.user_id
      returning sandbox_available into after_balance;
      insert into public.famipay_sandbox_wallet_journal(
        payment_id, phase, available_delta, reserved_delta, clearing_delta
      ) values (payment.id, 'settle', 0, -total, total);
      phase_name := 'withdrawal_successful';
    else
      update public.famipay_wallet_accounts
      set sandbox_available = sandbox_available + total,
          sandbox_reserved = sandbox_reserved - total
      where user_id = payment.user_id
        and sandbox_available <= 9007199254740991 - total
      returning sandbox_available into after_balance;
      if not found then raise exception 'Sandbox wallet balance limit exceeded'; end if;
      insert into public.famipay_sandbox_wallet_journal(
        payment_id, phase, available_delta, reserved_delta, clearing_delta
      ) values (payment.id, 'release', total, -total, 0);
      phase_name := case when p_status = 'expired' then 'withdrawal_expired' else 'withdrawal_failed' end;
    end if;
  end if;

  update public.famipay_payment_intents
  set status = case when p_status = 'succeeded' then 'successful'
                    when p_status = 'expired' then 'expired'
                    else 'failed' end,
      provider_reference = p_provider_id::text,
      provider_fee = coalesce(p_fee, provider_fee),
      balance_before = before_balance,
      balance_after = after_balance,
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

create or replace function public.famipay_sandbox_reject_submission(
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
  account public.famipay_wallet_accounts;
  total bigint;
  before_balance bigint;
  after_balance bigint;
begin
  if p_payment_id is null or p_error_code is null
    or p_error_code !~ '^[a-z][a-z0-9_]{0,63}$' then
    raise exception 'Invalid provider rejection';
  end if;

  select * into payment
  from public.famipay_payment_intents
  where id = p_payment_id and environment = 'test'
  for update;
  if not found then raise exception 'Payment intent not found'; end if;

  if payment.status in ('successful', 'failed', 'expired', 'cancelled', 'reversed') then
    return jsonb_build_object('rejected', false, 'payment', to_jsonb(payment), 'sandbox', true);
  end if;
  if payment.status not in ('pending', 'reconciliation_required') then
    raise exception 'Payment is not awaiting provider submission';
  end if;

  if payment.provider_operation_id is not null
    or exists (
      select 1 from public.famipay_monerails_sandbox_operations
      where payment_id = payment.id
    )
    or exists (
      select 1 from public.famipay_monerails_sandbox_events
      where client_reference = payment.client_reference
    ) then
    return jsonb_build_object(
      'rejected', false, 'payment', to_jsonb(payment),
      'reconciliation_required', true, 'sandbox', true
    );
  end if;

  select * into account
  from public.famipay_wallet_accounts
  where user_id = payment.user_id
  for update;
  if not found then raise exception 'Sandbox wallet account not found'; end if;

  if payment.direction = 'withdrawal' then
    total := payment.amount + payment.fee;
    if account.sandbox_reserved < total
      or not exists (
        select 1 from public.famipay_sandbox_wallet_journal
        where payment_id = payment.id and phase = 'reserve' and reserved_delta = total
      ) then
      raise exception 'Withdrawal reservation is unavailable';
    end if;

    before_balance := payment.balance_before;
    update public.famipay_wallet_accounts
    set sandbox_available = sandbox_available + total,
        sandbox_reserved = sandbox_reserved - total
    where user_id = payment.user_id
      and sandbox_available <= 9007199254740991 - total
    returning sandbox_available into after_balance;
    if not found then raise exception 'Sandbox wallet balance limit exceeded'; end if;
    insert into public.famipay_sandbox_wallet_journal(
      payment_id, phase, available_delta, reserved_delta, clearing_delta
    ) values (payment.id, 'release', total, -total, 0);
  else
    before_balance := account.sandbox_available;
    after_balance := account.sandbox_available;
  end if;

  update public.famipay_payment_intents
  set status = 'failed',
      balance_before = before_balance,
      balance_after = after_balance,
      reconciliation_required = false,
      updated_at = now()
  where id = payment.id
  returning * into payment;

  insert into public.famipay_transaction_notifications(user_id, payment_id, event_type)
  values (
    payment.user_id, payment.id,
    case when payment.direction = 'deposit' then 'deposit_failed' else 'withdrawal_failed' end
  )
  on conflict (payment_id, event_type) do nothing;

  update public.famipay_payment_reconciliation
  set status = 'resolved', last_error_code = p_error_code, updated_at = now()
  where payment_id = payment.id
    and reason = 'provider_status_uncertain'
    and status <> 'resolved';

  return jsonb_build_object('rejected', true, 'payment', to_jsonb(payment), 'sandbox', true);
end
$$;

commit;
