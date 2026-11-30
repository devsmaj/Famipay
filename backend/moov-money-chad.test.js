'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createMoovMoneyChadAdapter, verifyChadPayWebhook } = require('./platform/moov-money-chad');

const baseEnv = {
  CHADPAY_MODE: 'sandbox',
  CHADPAY_API_BASE_URL: 'https://sandbox-api.example.test',
  CHADPAY_API_KEY: 'cp_test_1234567890abcdef',
  CHADPAY_WEBHOOK_SECRET: 'a'.repeat(40),
};
function fakeRequest(responses, calls) {
  return async (url, options) => {
    calls.push({ url, options });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return { ok: next.ok !== false, status: next.status || 200, json: async () => next.body };
  };
}
const future = new Date(Date.now() + 600000).toISOString();

test('disabled by default and rejects live credentials', async () => {
  const disabled = createMoovMoneyChadAdapter({
    env: { ...baseEnv, CHADPAY_MODE: 'live', CHADPAY_API_KEY: 'cp_live_1234567890abcdef' },
  });
  assert.equal(disabled.enabled, false);
  await assert.rejects(() => disabled.createQuote({ amount: 1000, merchantReference: 'FAM-123456', idempotencyKey: 'famipay-quote-123' }), { status: 503 });
  const noKey = createMoovMoneyChadAdapter({
    env: { CHADPAY_MODE: 'sandbox', CHADPAY_API_BASE_URL: baseEnv.CHADPAY_API_BASE_URL },
  });
  assert.equal(noKey.enabled, false);
});

test('creates a canonical XAF quote with server-side auth and idempotency', async () => {
  const calls = [];
  const client = createMoovMoneyChadAdapter({
    env: baseEnv,
    request: fakeRequest([{
      body: { data: { id: 'quo_12345678', amount: 1500, currency: 'XAF', merchantReference: 'FAM-123456', status: 'active', expiresAt: future } },
    }], calls),
  });
  const quote = await client.createQuote({ amount: 1500, merchantReference: 'FAM-123456', idempotencyKey: 'famipay-quote-123' });
  assert.equal(quote.id, 'quo_12345678');
  assert.equal(calls[0].url, 'https://sandbox-api.example.test/v1/quotes');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer ' + baseEnv.CHADPAY_API_KEY);
  assert.equal(calls[0].options.headers['Idempotency-Key'], 'famipay-quote-123');
  assert.deepEqual(JSON.parse(calls[0].options.body), { amount: 1500, currency: 'XAF', merchantReference: 'FAM-123456' });
});

test('rejects a provider quote whose amount does not match', async () => {
  const client = createMoovMoneyChadAdapter({
    env: baseEnv,
    request: fakeRequest([{
      body: { data: { id: 'quo_12345678', amount: 1, currency: 'XAF', merchantReference: 'FAM-123456', status: 'active', expiresAt: future } },
    }], []),
  });
  await assert.rejects(() => client.createQuote({ amount: 1500, merchantReference: 'FAM-123456', idempotencyKey: 'famipay-quote-123' }), { status: 502 });
});

test('initiates Moov mobile-money payment idempotently and normalizes pending', async () => {
  const calls = [];
  const client = createMoovMoneyChadAdapter({
    env: baseEnv,
    request: fakeRequest([{
      body: { data: { id: 'pay_12345678', reference: 'PAY-123', amount: 1500, currency: 'XAF', merchantReference: 'FAM-123456', paymentMethod: 'MOBILE_MONEY', rail: 'MOOV', status: 'pending' } },
    }], calls),
  });
  const payment = await client.initiate({
    quoteId: 'quo_12345678', amount: 1500, merchantReference: 'FAM-123456',
    payerMsisdn: '+23566123456', idempotencyKey: 'famipay-order-123',
  });
  assert.equal(payment.status, 'pending');
  assert.equal(payment.rail, 'MOOV');
  assert.equal(calls[0].options.headers['Idempotency-Key'], 'famipay-order-123');
});

test('rejects a non-Moov rail or mismatched amount', async () => {
  for (const data of [
    { id: 'pay_12345678', amount: 1500, currency: 'XAF', merchantReference: 'FAM-123456', status: 'completed', rail: 'AIRTEL' },
    { id: 'pay_12345678', amount: 1400, currency: 'XAF', merchantReference: 'FAM-123456', status: 'completed', rail: 'MOOV' },
  ]) {
    const client = createMoovMoneyChadAdapter({ env: baseEnv, request: fakeRequest([{ body: { data } }], []) });
    await assert.rejects(() => client.initiate({
      quoteId: 'quo_12345678', amount: 1500, merchantReference: 'FAM-123456',
      payerMsisdn: '+23566123456', idempotencyKey: 'famipay-order-123',
    }), { status: 502 });
  }
});

test('status maps completed, failed and uncertain provider outcomes', async () => {
  for (const [providerStatus, expected] of [
    ['completed', 'successful'], ['failed', 'failed'], ['status_to_confirm', 'pending'],
  ]) {
    const client = createMoovMoneyChadAdapter({
      env: baseEnv,
      request: fakeRequest([{
        body: { data: { id: 'pay_12345678', amount: 1500, currency: 'XAF', merchantReference: 'FAM-123456', paymentMethod: 'MOBILE_MONEY', status: providerStatus, rail: 'MOOV' } },
      }], []),
    });
    assert.equal((await client.status('pay_12345678')).status, expected);
  }
});

test('status synchronization uses a stable idempotency key per minute', async () => {
  let clock = Date.now();
  const calls = [];
  const client = createMoovMoneyChadAdapter({
    env: baseEnv, now: () => clock,
    request: fakeRequest([
      { body: { data: { id: 'pay_12345678', amount: 1500, currency: 'XAF', merchantReference: 'FAM-123456', paymentMethod: 'MOBILE_MONEY', status: 'pending', rail: 'MOOV' } } },
      { body: { data: { id: 'pay_12345678', amount: 1500, currency: 'XAF', merchantReference: 'FAM-123456', paymentMethod: 'MOBILE_MONEY', status: 'pending', rail: 'MOOV' } } },
    ], calls),
  });
  await client.sync('pay_12345678');
  clock += 60000;
  await client.sync('pay_12345678');
  assert.notEqual(calls[0].options.headers['Idempotency-Key'], calls[1].options.headers['Idempotency-Key']);
});

test('network ambiguity remains unavailable, never a false payment failure', async () => {
  const client = createMoovMoneyChadAdapter({ env: baseEnv, request: fakeRequest([new Error('timeout')], []) });
  await assert.rejects(() => client.status('pay_12345678'), { status: 503 });
});

test('payouts and refunds fail closed until official API contracts exist', async () => {
  const client = createMoovMoneyChadAdapter({ env: baseEnv, request: fakeRequest([], []) });
  await assert.rejects(() => client.payout(), { status: 503 });
  await assert.rejects(() => client.refund(), { status: 503 });
});

test('verifies HMAC webhook with event id and rejects tampering and replay', () => {
  const secret = 'webhook-secret-at-least-32-bytes-long';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const event = {
    id: 'evt_12345678', type: 'payment.completed',
    data: { paymentId: 'pay_12345678', amount: 1500, currency: 'XAF', merchantReference: 'FAM-123456' },
  };
  const rawBody = Buffer.from(JSON.stringify(event));
  const signature = crypto.createHmac('sha256', secret)
    .update(Buffer.concat([Buffer.from(`${timestamp}.${event.id}.`), rawBody])).digest('hex');
  const args = { rawBody, signatureHeader: `v1=${signature}`, timestampHeader: timestamp, eventIdHeader: event.id, secret };
  assert.equal(verifyChadPayWebhook(args)?.id, event.id);
  assert.equal(verifyChadPayWebhook({ ...args, rawBody: Buffer.from('{}') }), null);
  assert.equal(verifyChadPayWebhook({ ...args, now: (Number(timestamp) + 301) * 1000 }), null);
  assert.equal(verifyChadPayWebhook({ ...args, eventIdHeader: 'evt_87654321' }), null);
});

test('supports compact signature header and explicitly configured alternate canonical form', () => {
  const secret = 'webhook-secret-at-least-32-bytes-long';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const event = { id: 'evt_12345678', type: 'payment.failed', data: { paymentId: 'pay_12345678' } };
  const rawBody = Buffer.from(JSON.stringify(event));
  const signature = crypto.createHmac('sha256', secret)
    .update(Buffer.concat([Buffer.from(`${timestamp}.`), rawBody])).digest('hex');
  assert.equal(verifyChadPayWebhook({
    rawBody, signatureHeader: `t=${timestamp},v1=${signature}`,
    eventIdHeader: event.id, secret, signatureFormat: 'timestamp.rawBody',
  })?.type, 'payment.failed');
});
