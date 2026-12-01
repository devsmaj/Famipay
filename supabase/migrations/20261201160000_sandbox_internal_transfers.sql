begin;

alter table public.famipay_payment_intents
  drop constraint if exists famipay_payment_intents_direction_check,
  add constraint famipay_payment_intents_direction_check
    check (direction in ('deposit', 'withdrawal', 'internal_transfer')),
  drop constraint if exists famipay_payment_intents_service_check,
  add constraint famipay_payment_intents_service_check
    check (service in (
      'wallet', 'mobile_money', 'bank_transfer', 'card', 'qr',
      'bill', 'airtime_data', 'merchant', 'internal_transfer'
    )),
  add column if not exists counterparty_user_id uuid references auth.users(id);

alter table public.famipay_sandbox_wallet_journal
  add column if not exists entry_id uuid not null default gen_random_uuid(),
  add column if not exists user_id uuid references auth.users(id);

update public.famipay_sandbox_wallet_journal j
set user_id = p.user_id
from public.famipay_payment_intents p
where p.id = j.payment_id and j.user_id is null;

alter table public.famipay_sandbox_wallet_journal
  alter column user_id set not null,
  drop constraint if exists famipay_sandbox_wallet_journal_pkey,
  add constraint famipay_sandbox_wallet_journal_pkey primary key (entry_id);

create unique index if not exists famipay_sandbox_wallet_journal_payment_phase_user_key
  on public.famipay_sandbox_wallet_journal(payment_id, phase, user_id);

create or replace function public.famipay_sandbox_journal_default_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is null then
    select user_id into new.user_id
    from public.famipay_payment_intents
    where id = new.payment_id;
  end if;
  if new.user_id is null then
    raise exception 'Sandbox journal owner is unavailable';
  end if;
  return new;
end
$$;

drop trigger if exists famipay_sandbox_journal_default_user on public.famipay_sandbox_wallet_journal;
create trigger famipay_sandbox_journal_default_user
before insert on public.famipay_sandbox_wallet_journal
for each row execute function public.famipay_sandbox_journal_default_user();

create or replace function public.famipay_sandbox_lookup_recipient(
  p_account_number text
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'user_id', p.id,
    'account_number', right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 8),
    'account_holder_name', p.name
  )
  from public.profiles p
  where p.role = 'customer'
    and p.active
    and p.onboarding_complete
    and p_account_number ~ '^[0-9]{8}$'
    and regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') = '235' || p_account_number
  limit 1
$$;

create or replace function public.famipay_sandbox_internal_transfer(
  p_sender uuid,
  p_recipient uuid,
  p_recipient_account_number text,
  p_amount bigint,
  p_idempotency_key uuid,
  p_expected_pin_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  sender_profile public.profiles;
  recipient_profile public.profiles;
  sender_account public.famipay_wallet_accounts;
  recipient_account public.famipay_wallet_accounts;
  existing public.famipay_payment_intents;
  payment public.famipay_payment_intents;
  current_hash text;
  client_reference text;
begin
  if p_sender is null or p_recipient is null or p_sender = p_recipient then
    raise exception 'Choose another FAMIPAY account' using errcode = '22023';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 100000000
    or p_idempotency_key is null
    or p_recipient_account_number is null
    or p_recipient_account_number !~ '^[0-9]{8}$'
    or p_expected_pin_hash is null
    or p_expected_pin_hash !~ '^[a-f0-9]{128}$' then
    raise exception 'Invalid transfer details' using errcode = '22023';
  end if;

  select * into sender_profile
  from public.profiles
  where id = p_sender and role = 'customer' and active and onboarding_complete
  for share;
  if not found then
    raise exception 'Sender account is unavailable' using errcode = '42501';
  end if;

  select * into recipient_profile
  from public.profiles
  where id = p_recipient
    and role = 'customer'
    and active
    and onboarding_complete
    and regexp_replace(coalesce(phone, ''), '\D', '', 'g') = '235' || p_recipient_account_number
  for share;
  if not found then
    raise exception 'Receiving account is unavailable' using errcode = 'P0001';
  end if;

  select pin_hash into current_hash
  from private.account_pins
  where user_id = p_sender
  for update;
  if current_hash is null or current_hash <> p_expected_pin_hash then
    raise exception 'Payment PIN changed or is unavailable' using errcode = '42501';
  end if;

  insert into public.famipay_wallet_accounts(user_id)
  select account_id
  from (values (p_sender), (p_recipient)) accounts(account_id)
  order by account_id
  on conflict (user_id) do nothing;

  perform 1
  from public.famipay_wallet_accounts
  where user_id in (p_sender, p_recipient)
  order by user_id
  for update;

  select * into existing
  from public.famipay_payment_intents
  where user_id = p_sender and idempotency_key = p_idempotency_key
  for update;
  if found then
    if existing.direction <> 'internal_transfer'
      or existing.counterparty_user_id <> p_recipient
      or existing.recipient <> p_recipient_account_number
      or existing.amount <> p_amount then
      raise exception 'Idempotency key was already used for different transfer details'
        using errcode = '23505';
    end if;
    return jsonb_build_object(
      'payment', to_jsonb(existing),
      'recipient_name', recipient_profile.name,
      'sandbox', true
    );
  end if;

  select * into sender_account
  from public.famipay_wallet_accounts
  where user_id = p_sender;
  select * into recipient_account
  from public.famipay_wallet_accounts
  where user_id = p_recipient;

  if sender_account.sandbox_available < p_amount then
    raise exception 'Insufficient sandbox balance' using errcode = 'P0001';
  end if;
  if recipient_account.sandbox_available > 9007199254740991 - p_amount then
    raise exception 'Receiving wallet balance limit exceeded' using errcode = '22003';
  end if;

  client_reference := 'fp_' || replace(gen_random_uuid()::text, '-', '');
  insert into public.famipay_payment_intents(
    user_id, counterparty_user_id, idempotency_key, service, direction,
    recipient, amount, fee, status, client_reference
  ) values (
    p_sender, p_recipient, p_idempotency_key, 'internal_transfer',
    'internal_transfer', p_recipient_account_number, p_amount, 0,
    'successful', client_reference
  ) returning * into payment;

  update public.famipay_wallet_accounts
  set sandbox_available = sandbox_available - p_amount
  where user_id = p_sender;
  update public.famipay_wallet_accounts
  set sandbox_available = sandbox_available + p_amount
  where user_id = p_recipient;

  insert into public.famipay_sandbox_wallet_journal(
    payment_id, user_id, phase, available_delta, reserved_delta, clearing_delta
  ) values
    (payment.id, p_sender, 'settle', -p_amount, 0, p_amount),
    (payment.id, p_recipient, 'settle', p_amount, 0, -p_amount);

  insert into public.notifications(
    user_id, order_id, message, category, event_type, translation_key,
    params, related_reference, dedupe_key
  ) values
    (
      p_sender, null, 'notifications.transfer.sent', 'transaction',
      'transfer_sent', 'notifications.transfer.sent',
      jsonb_build_object('amount', p_amount, 'currency', 'XAF',
        'reference', client_reference, 'counterparty_name', recipient_profile.name),
      client_reference, client_reference || ':sender'
    ),
    (
      p_recipient, null, 'notifications.transfer.received', 'transaction',
      'transfer_received', 'notifications.transfer.received',
      jsonb_build_object('amount', p_amount, 'currency', 'XAF',
        'reference', client_reference, 'counterparty_name', sender_profile.name),
      client_reference, client_reference || ':recipient'
    )
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object(
    'payment', to_jsonb(payment),
    'sender_name', sender_profile.name,
    'recipient_name', recipient_profile.name,
    'sandbox', true
  );
end
$$;

create or replace function public.famipay_sandbox_transfer_receipt(
  p_user uuid,
  p_payment_id uuid
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'payment', to_jsonb(p),
    'sender', jsonb_build_object(
      'name', sender.name,
      'account_number', right(regexp_replace(coalesce(sender.phone, ''), '\D', '', 'g'), 8)
    ),
    'recipient', jsonb_build_object(
      'name', recipient.name,
      'account_number', right(regexp_replace(coalesce(recipient.phone, ''), '\D', '', 'g'), 8)
    ),
    'sandbox', true
  )
  from public.famipay_payment_intents p
  join public.profiles sender on sender.id = p.user_id
  join public.profiles recipient on recipient.id = p.counterparty_user_id
  where p.id = p_payment_id
    and p.direction = 'internal_transfer'
    and p.environment = 'test'
    and p.status = 'successful'
    and p_user in (p.user_id, p.counterparty_user_id)
$$;

create or replace function public.famipay_sandbox_transfer_history(
  p_user uuid
)
returns setof jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'direction', case when p.user_id = p_user then 'sent' else 'received' end,
    'service', 'internal_transfer',
    'counterparty_name', case
      when p.user_id = p_user then recipient.name
      else sender.name
    end,
    'amount', p.amount,
    'fee', p.fee,
    'currency', p.currency,
    'status', p.status,
    'client_reference', p.client_reference,
    'reference', p.client_reference,
    'created_at', p.created_at,
    'sandbox', true
  )
  from public.famipay_payment_intents p
  join public.profiles sender on sender.id = p.user_id
  join public.profiles recipient on recipient.id = p.counterparty_user_id
  where p.direction = 'internal_transfer'
    and p.environment = 'test'
    and p.status = 'successful'
    and p_user in (p.user_id, p.counterparty_user_id)
  order by p.created_at desc
  limit 100
$$;

revoke all on function public.famipay_sandbox_journal_default_user(),
  public.famipay_sandbox_lookup_recipient(text),
  public.famipay_sandbox_internal_transfer(uuid, uuid, text, bigint, uuid, text),
  public.famipay_sandbox_transfer_receipt(uuid, uuid),
  public.famipay_sandbox_transfer_history(uuid)
from public, anon, authenticated;

grant execute on function public.famipay_sandbox_lookup_recipient(text),
  public.famipay_sandbox_internal_transfer(uuid, uuid, text, bigint, uuid, text),
public.famipay_sandbox_transfer_receipt(uuid, uuid),
public.famipay_sandbox_transfer_history(uuid)
to service_role;

commit;
