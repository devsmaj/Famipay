'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const migration = fs.readFileSync(
  path.join(__dirname, '../supabase/migrations/202612010001_monerails_sandbox_payment_engine.sql'),
  'utf8',
);
const legacySchema = fs.readFileSync(
  path.join(__dirname, '../supabase/drafts/payment_ledger.sql'),
  'utf8',
);
const pinSecurityMigration = fs.readFileSync(
  path.join(__dirname, '../supabase/migrations/20261129000100_famipay_pin_change_security.sql'),
  'utf8',
);
const userId = '00000000-0000-4000-8000-000000000001';
const depositId = '10000000-0000-4000-8000-000000000001';
const withdrawalId = '10000000-0000-4000-8000-000000000002';
const depositProviderId = '20000000-0000-4000-8000-000000000001';
const withdrawalProviderId = '20000000-0000-4000-8000-000000000002';
const pinHash = 'a'.repeat(128);
async function fixture(t) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key);
    create schema private;
    create table private.account_pins(
      user_id uuid primary key,
      pin_hash text not null,
      pin_salt text not null
    );
    create table public.profiles(
      id uuid primary key,
      role text not null,
      active boolean not null,
      onboarding_complete boolean not null
    );
    insert into auth.users values ('${userId}');
    insert into public.profiles values ('${userId}', 'customer', true, true);
    insert into private.account_pins values ('${userId}', '${pinHash}', '${'b'.repeat(32)}');
  `);
  await db.exec(legacySchema);
  await db.exec(pinSecurityMigration);
  await db.exec(migration);
  return db;
}

async function createPayment(db, { idempotency, direction, amount, fee, recipient }) {
  const result = await db.query(
    `select public.famipay_sandbox_create_intent(
      $1::uuid, $2::text, $3::bigint, $4::bigint, $5::text, $6::uuid
    ) as payment`,
    [userId, direction, amount, fee, recipient, idempotency],
  );
  return result.rows[0].payment;
}

async function authorizeAndClaim(db, paymentId) {
  await db.query(
    'select public.famipay_sandbox_authorize_payment($1::uuid, $2::uuid, $3::text)',
    [userId, paymentId, pinHash],
  );
  return db.query(
    'select public.famipay_sandbox_claim_payment($1::uuid, $2::uuid) as claim',
    [userId, paymentId],
  );
}

async function register(db, payment, providerId, fee) {
  return db.query(
    `select public.famipay_sandbox_register_provider_operation(
      $1::uuid, $2::uuid, 'pending', $3::bigint, $4::bigint, 'XAF',
      'MOOV', 'TD', $5::text, $6::text, false
    ) as result`,
    [payment.id, providerId, payment.amount, fee, payment.client_reference, payment.recipient],
  );
}

test('sandbox deposit credits only verified net amount once per provider operation', async (t) => {
  const db = await fixture(t);
  const payment = await createPayment(db, {
    idempotency: '30000000-0000-4000-8000-000000000001',
    direction: 'deposit',
    amount: 5000,
    fee: 250,
    recipient: '23500000001',
  });
  assert.equal(payment.status, 'initiated');
  assert.equal(payment.environment, 'test');
  assert.match(payment.client_reference, /^fp_[0-9a-f]{32}$/);

  const claim = (await authorizeAndClaim(db, payment.id)).rows[0].claim;
  assert.equal(claim.claimed, true);
  await register(db, payment, depositProviderId, null);

  const eventId = '40000000-0000-4000-8000-000000000001';
  const event = await db.query(
    `select public.famipay_sandbox_record_webhook(
      $1::uuid, 'collection.succeeded', $2::uuid, $3::text, '23500000001',
      5000, 250, 'XAF', 'MOOV', 'TD', false,
      '{"object":"event","data":{"object":{"fee":250}}}'::jsonb
    ) as result`,
    [eventId, depositProviderId, payment.client_reference],
  );
  assert.equal(event.rows[0].result.duplicate, false);
  assert.equal((await db.query(
    'select public.famipay_sandbox_reconcile_event($1::uuid) as result',
    [eventId],
  )).rows[0].result.status, 'successful');

  const settle = (eventIdArg) => db.query(
    `select public.famipay_sandbox_settle_provider_operation(
      $1::uuid, 'succeeded', 5000, 250, 'XAF', 'MOOV', 'TD',
      $2::text, '23500000001', false, $3::uuid
    ) as result`,
    [depositProviderId, payment.client_reference, eventIdArg],
  );
  assert.equal((await settle(eventId)).rows[0].result.status, 'successful');
  assert.equal((await settle('40000000-0000-4000-8000-000000000002')).rows[0].result.duplicate, true);

  const balance = await db.query(
    'select sandbox_available, sandbox_reserved, available from public.famipay_wallet_accounts where user_id = $1::uuid',
    [userId],
  );
  assert.equal(String(balance.rows[0].sandbox_available), '4750');
  assert.equal(String(balance.rows[0].sandbox_reserved), '0');
  assert.equal(String(balance.rows[0].available), '0');
  const ledger = await db.query(
    'select phase, available_delta + reserved_delta + clearing_delta as imbalance from public.famipay_sandbox_wallet_journal where payment_id = $1::uuid',
    [payment.id],
  );
  assert.deepEqual(ledger.rows.map((row) => row.phase), ['settle']);
  assert.equal(String(ledger.rows[0].imbalance), '0');
});

test('failed withdrawals release the exact reservation and reject overspending', async (t) => {
  const db = await fixture(t);
  await db.query(
    'insert into public.famipay_wallet_accounts(user_id, sandbox_available) values ($1::uuid, 1000)',
    [userId],
  );
  const payment = await createPayment(db, {
    idempotency: '30000000-0000-4000-8000-000000000002',
    direction: 'withdrawal',
    amount: 600,
    fee: 20,
    recipient: '23500000001',
  });
  assert.equal((await authorizeAndClaim(db, payment.id)).rows[0].claim.claimed, true);
  await register(db, payment, withdrawalProviderId, 20);
  await db.query(
    `select public.famipay_sandbox_settle_provider_operation(
      $1::uuid, 'failed', 600, 20, 'XAF', 'MOOV', 'TD',
      $2::text, '23500000001', false, null
    )`,
    [withdrawalProviderId, payment.client_reference],
  );
  const released = await db.query(
    'select sandbox_available, sandbox_reserved from public.famipay_wallet_accounts where user_id = $1::uuid',
    [userId],
  );
  assert.equal(String(released.rows[0].sandbox_available), '1000');
  assert.equal(String(released.rows[0].sandbox_reserved), '0');

  const tooLarge = await createPayment(db, {
    idempotency: '30000000-0000-4000-8000-000000000003',
    direction: 'withdrawal',
    amount: 1000,
    fee: 20,
    recipient: '23500000001',
  });
  await db.query(
    'select public.famipay_sandbox_authorize_payment($1::uuid, $2::uuid, $3::text)',
    [userId, tooLarge.id, pinHash],
  );
  const rejected = (await db.query(
    'select public.famipay_sandbox_claim_payment($1::uuid, $2::uuid) as claim',
    [userId, tooLarge.id],
  )).rows[0].claim;
  assert.equal(rejected.claimed, false);
  assert.equal(rejected.payment.status, 'failed');
  const unchanged = await db.query(
    'select sandbox_available, sandbox_reserved from public.famipay_wallet_accounts where user_id = $1::uuid',
    [userId],
  );
  assert.equal(String(unchanged.rows[0].sandbox_available), '1000');
  assert.equal(String(unchanged.rows[0].sandbox_reserved), '0');

  const first = await createPayment(db, {
    idempotency: '30000000-0000-4000-8000-000000000006',
    direction: 'withdrawal', amount: 600, fee: 20, recipient: '23500000001',
  });
  const second = await createPayment(db, {
    idempotency: '30000000-0000-4000-8000-000000000007',
    direction: 'withdrawal', amount: 600, fee: 20, recipient: '23500000002',
  });
  await Promise.all([first, second].map(async payment => {
    await db.query(
      'select public.famipay_sandbox_authorize_payment($1::uuid, $2::uuid, $3::text)',
      [userId, payment.id, pinHash],
    );
  }));
  const claims = await Promise.all([first, second].map(payment =>
    db.query(
      'select public.famipay_sandbox_claim_payment($1::uuid, $2::uuid) as claim',
      [userId, payment.id],
    ),
  ));
  assert.equal(claims.filter(result => result.rows[0].claim.claimed).length, 1);
  const concurrentBalance = await db.query(
    'select sandbox_available, sandbox_reserved from public.famipay_wallet_accounts where user_id = $1::uuid',
    [userId],
  );
  assert.equal(String(concurrentBalance.rows[0].sandbox_available), '380');
  assert.equal(String(concurrentBalance.rows[0].sandbox_reserved), '620');
});

test('a webhook arriving before the API response is registered binds by internal reference and settles once', async (t) => {
  const db = await fixture(t);
  const payment = await createPayment(db, {
    idempotency: '30000000-0000-4000-8000-000000000005',
    direction: 'deposit',
    amount: 5000,
    fee: 250,
    recipient: '23500000001',
  });
  await authorizeAndClaim(db, payment.id);
  const eventId = '40000000-0000-4000-8000-000000000005';
  await db.query(
    `select public.famipay_sandbox_record_webhook(
      $1::uuid, 'collection.succeeded', $2::uuid, $3::text,
      '23500000001', 5000, 250, 'XAF', 'MOOV', 'TD', false,
      '{"object":"event","data":{"object":{"fee":250}}}'::jsonb
    )`,
    [eventId, depositProviderId, payment.client_reference],
  );
  const settled = (await db.query(
    'select public.famipay_sandbox_reconcile_event($1::uuid) as result',
    [eventId],
  )).rows[0].result;
  assert.equal(settled.status, 'successful');

  await register(db, payment, depositProviderId, 250);
  const duplicate = (await db.query(
    'select public.famipay_sandbox_reconcile_event($1::uuid) as result',
    [eventId],
  )).rows[0].result;
  assert.equal(duplicate.duplicate, true);
  const state = await db.query(
    `select a.sandbox_available, e.processing_status, p.status
     from public.famipay_wallet_accounts a
     join public.famipay_monerails_sandbox_events e on e.event_id = $1::uuid
     join public.famipay_payment_intents p on p.client_reference = e.client_reference
     where a.user_id = $2::uuid`,
    [eventId, userId],
  );
  assert.equal(String(state.rows[0].sandbox_available), '4750');
  assert.equal(state.rows[0].processing_status, 'processed');
  assert.equal(state.rows[0].status, 'successful');
});

test('changing the payment PIN invalidates unsubmitted sandbox authorizations', async (t) => {
  const db = await fixture(t);
  const payment = await createPayment(db, {
    idempotency: '30000000-0000-4000-8000-000000000008',
    direction: 'deposit', amount: 5000, fee: 250, recipient: '23500000001',
  });
  await db.query(
    'select public.famipay_sandbox_authorize_payment($1::uuid, $2::uuid, $3::text)',
    [userId, payment.id, pinHash],
  );
  const result = await db.query(
    'select public.famipay_pin_replace($1::uuid, $2::text, $3::text, $4::text) as result',
    [userId, pinHash, 'c'.repeat(128), 'd'.repeat(32)],
  );
  assert.equal(result.rows[0].result.changed, true);
  const state = await db.query(
    'select status, authorization_expires_at from public.famipay_payment_intents where id = $1::uuid',
    [payment.id],
  );
  assert.equal(state.rows[0].status, 'initiated');
  assert.equal(state.rows[0].authorization_expires_at, null);
});

test('payment PIN attempts are temporarily locked after the configured failure threshold', async (t) => {
  const db = await fixture(t);
  for (let attempt = 1; attempt <= 5; attempt++) {
    const result = await db.query(
      'select public.famipay_pin_attempt($1::uuid) as result',
      [userId],
    );
    assert.equal(result.rows[0].result.allowed, true);
  }
  for (let attempt = 6; attempt <= 7; attempt++) {
    const result = await db.query(
      'select public.famipay_pin_attempt($1::uuid) as result',
      [userId],
    );
    assert.equal(result.rows[0].result.allowed, false);
  }
});

test('idempotency conflicts and provider amount mismatches cannot settle a wallet', async (t) => {
  const db = await fixture(t);
  const key = '30000000-0000-4000-8000-000000000004';
  const payment = await createPayment(db, {
    idempotency: key,
    direction: 'deposit',
    amount: 5000,
    fee: 250,
    recipient: '23500000001',
  });
  const retry = await createPayment(db, {
    idempotency: key,
    direction: 'deposit',
    amount: 5000,
    fee: 250,
    recipient: '23500000001',
  });
  assert.equal(retry.id, payment.id);
  await assert.rejects(() => createPayment(db, {
    idempotency: key,
    direction: 'deposit',
    amount: 5001,
    fee: 250,
    recipient: '23500000001',
  }));
  await authorizeAndClaim(db, payment.id);
  await register(db, payment, depositProviderId, null);
  const result = await db.query(
    `select public.famipay_sandbox_settle_provider_operation(
      $1::uuid, 'succeeded', 4999, 250, 'XAF', 'MOOV', 'TD',
      $2::text, '23500000001', false, null
    ) as result`,
    [depositProviderId, payment.client_reference],
  );
  assert.equal(result.rows[0].result.settled, false);
  assert.equal(result.rows[0].result.reconciliation_required, true);
  const balance = await db.query(
    'select sandbox_available from public.famipay_wallet_accounts where user_id = $1::uuid',
    [userId],
  );
  assert.equal(String(balance.rows[0].sandbox_available), '0');
});

test('migration can be applied repeatedly without changing production balances', async (t) => {
  const db = await fixture(t);
  await db.exec(migration);
  const balance = await db.query(
    'select available, reserved, sandbox_available, sandbox_reserved from public.famipay_wallet_accounts where user_id = $1::uuid',
    [userId],
  );
  assert.equal(balance.rows.length, 0);
});
