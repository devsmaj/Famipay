begin;

alter table public.famipay_payment_intents
  drop constraint if exists famipay_payment_intents_operator_check,
  add constraint famipay_payment_intents_operator_check
    check (operator in ('MOOV', 'AIRTEL'));

alter table public.famipay_monerails_sandbox_operations
  drop constraint if exists famipay_monerails_sandbox_operations_operator_check,
  add constraint famipay_monerails_sandbox_operations_operator_check
    check (operator in ('MOOV', 'AIRTEL'));

drop function if exists public.famipay_sandbox_create_intent(uuid, text, bigint, bigint, text, uuid);
drop function if exists public.famipay_sandbox_create_intent(uuid, text, bigint, bigint, text, uuid, text);

create function public.famipay_sandbox_create_intent(
  p_user uuid,
  p_direction text,
  p_amount bigint,
  p_fee bigint,
  p_recipient text,
  p_idempotency_key uuid,
  p_operator text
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
    or p_operator is null or p_operator not in ('MOOV', 'AIRTEL')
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
    p_amount, p_fee, 'XAF', p_operator, 'TD', 'test', 'initiated', reference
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
      or existing.operator <> p_operator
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

  if payment.direction = 'withdrawal' then
    total := payment.amount + payment.fee;
    select * into account
    from public.famipay_wallet_accounts
    where user_id = payment.user_id
    for update;
    if not found
      or account.sandbox_reserved < total
      or not exists (
        select 1 from public.famipay_sandbox_wallet_journal
        where payment_id = payment.id and phase = 'reserve' and reserved_delta = total
      ) then
      raise exception 'Withdrawal reservation is unavailable';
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

  update public.famipay_payment_intents
  set status = 'failed',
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

revoke all on function public.famipay_sandbox_create_intent(uuid, text, bigint, bigint, text, uuid, text),
  public.famipay_sandbox_reject_submission(uuid, text)
from public, anon, authenticated;

grant execute on function public.famipay_sandbox_create_intent(uuid, text, bigint, bigint, text, uuid, text),
  public.famipay_sandbox_reject_submission(uuid, text)
to service_role;

commit;
