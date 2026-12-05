'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  createMonerailsMoovAdapter, verifyMonerailsWebhook,
} = require('./platform/monerails-moov');

const env = {
  MONERAILS_MODE: 'test',
  MONERAILS_API_KEY: 'mr_test_1234567890abcdef',
  MONERAILS_WEBHOOK_SECRET: 'whsec_' + 'x'.repeat(40),
};
const collection = (overrides = {}) => ({
  id: '3b8f6c1e-2a47-4d1b-9e35-7c0a9d2f4e61',
  object: 'collection', livemode: false, status: 'pending', amount: 5000, currency: 'XAF',
  fee: null, net: null,
  customer: { name: 'Awa Saleh', phone: '23500000001', country: 'TD' },
  operator: 'MOOV', description: 'FAMIPAY deposit', client_reference: 'order_42',
  metadata: { order_id: '42' }, next_action: { type: 'customer_approval', message: 'Approve on your phone' },
  ...overrides,
});
const payout = (overrides = {}) => ({
  id: '7b05e2b6-6638-4088-a984-7155dfd6a036',
  object: 'payout', livemode: false, status: 'pending', amount: 15000, currency: 'XAF', fee: 525,
  recipient: { type: 'mobile_money', name: 'Awa Saleh', phone: '23500000001', operator: 'MOOV', country: 'TD' },
  client_reference: 'withdrawal_42', description: 'FAMIPAY withdrawal', metadata: {},
  ...overrides,
});
function fakeRequest(responses, calls) {
  return async (url, options) => {
    calls.push({ url, options });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return { ok: next.ok !== false, status: next.status || 200, json: async () => next.body };
  };
}

test('provider stays disabled by default and refuses live keys', async () => {
  const disabled = createMonerailsMoovAdapter({ env: { ...env, MONERAILS_MODE: 'live', MONERAILS_API_KEY: 'mr_live_1234567890abcdef' } });
  assert.equal(disabled.enabled, false);
  await assert.rejects(() => disabled.createCollection({}), { status: 503 });
  const noKey = createMonerailsMoovAdapter({ env: { MONERAILS_MODE: 'test' } });
  assert.equal(noKey.enabled, false);
});

test('provider accepts only the documented HTTPS Monerails API base URL', async () => {
  for (const MONERAILS_API_URL of [
    'http://api.monerails.com/v1',
    'https://example.com/v1',
    'https://api.monerails.com/v2',
    'https://user:password@api.monerails.com/v1',
    'https://api.monerails.com/v1?redirect=example.com',
  ]) {
    const client = createMonerailsMoovAdapter({ env: { ...env, MONERAILS_API_URL } });
    assert.equal(client.enabled, false, MONERAILS_API_URL);
    await assert.rejects(() => client.listOperators(), { status: 503 });
  }

  const calls = [];
  const client = createMonerailsMoovAdapter({
    env: { ...env, MONERAILS_API_URL: 'https://api.monerails.com/v1/' },
    request: fakeRequest([{ body: { data: [] } }], calls),
  });
  await client.listOperators();
  assert.equal(calls[0].url, 'https://api.monerails.com/v1/operators?currency=XAF&country=TD');
});

test('creates a Chad Moov collection with XAF, TD, MOOV and idempotency', async () => {
  const calls = [];
  const client = createMonerailsMoovAdapter({
    env, request: fakeRequest([{ body: { data: [{ code: 'MOOV', country: 'TD', currency: 'XAF' }] } }, { body: collection() }], calls),
  });
  const result = await client.createCollection({
    amount: 5000, phone: '+235 000 000 01', customerName: 'Awa Saleh',
    clientReference: 'order_42', idempotencyKey: 'famipay-order-42-collection',
  });
  assert.equal(result.status, 'pending');
  assert.equal(result.operator, 'MOOV');
  assert.equal(result.country, 'TD');
  assert.equal(calls[1].url, 'https://api.monerails.com/v1/collections');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer ' + env.MONERAILS_API_KEY);
  assert.equal(calls[1].options.headers['Idempotency-Key'], 'famipay-order-42-collection');
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    amount: 5000, currency: 'XAF', phone: '23500000001', operator: 'MOOV',
    country: 'TD', customer: { name: 'Awa Saleh' },
    description: 'FAMIPAY wallet deposit', client_reference: 'order_42', metadata: {},
  });
});

test('rejects non-Chad numbers, malformed amounts and missing idempotency', async () => {
  const client = createMonerailsMoovAdapter({ env, request: fakeRequest([], []) });
  const valid = { amount: 5000, phone: '+23500000001', customerName: 'Awa Saleh', clientReference: 'order_42', idempotencyKey: 'famipay-order-42' };
  await assert.rejects(() => client.createCollection({ ...valid, phone: '+237670000001' }), { status: 400 });
  await assert.rejects(() => client.createCollection({ ...valid, amount: 0 }), { status: 400 });
  await assert.rejects(() => client.createCollection({ ...valid, idempotencyKey: '' }), { status: 400 });
});

test('rejects a collection response with the wrong rail, country, amount or live mode', async () => {
  for (const overrides of [
    { operator: 'AIRTEL' },
    { customer: { name: 'Awa Saleh', phone: '23500000001', country: 'CM' } },
    { amount: 4000 },
    { livemode: true },
  ]) {
    const client = createMonerailsMoovAdapter({ env, request: fakeRequest([{ body: collection(overrides) }], []) });
    await assert.rejects(() => client.createCollection({
      amount: 5000, phone: '23500000001', customerName: 'Awa Saleh',
      clientReference: 'order_42', idempotencyKey: 'famipay-order-42',
    }), { status: 502 });
  }
});

test('creates a Moov payout with explicit Chad routing and returns fee-inclusive debit', async () => {
  const calls = [];
  const client = createMonerailsMoovAdapter({ env, request: fakeRequest([{ body: { data: [{ code: 'MOOV', country: 'TD', currency: 'XAF' }] } }, { body: payout() }], calls) });
  const result = await client.createPayout({
    amount: 15000, phone: '23500000001', recipientName: 'Awa Saleh',
    clientReference: 'withdrawal_42', idempotencyKey: 'famipay-withdrawal-42',
  });
  assert.equal(result.status, 'pending');
  assert.equal(result.fee, 525);
  assert.equal(result.totalDebit, 15525);
  assert.equal(calls[1].url, 'https://api.monerails.com/v1/payouts');
  assert.equal(calls[1].options.headers['Idempotency-Key'], 'famipay-withdrawal-42');
  assert.deepEqual(JSON.parse(calls[1].options.body).recipient, {
    type: 'mobile_money', name: 'Awa Saleh', phone: '23500000001', operator: 'MOOV', country: 'TD',
  });
});

test('rejects payout responses that do not match the withdrawal or are live', async () => {
  for (const overrides of [
    { recipient: { type: 'mobile_money', name: 'Awa Saleh', phone: '23500000001', operator: 'AIRTEL', country: 'TD' } },
    { amount: 14000 },
    { livemode: true },
  ]) {
    const client = createMonerailsMoovAdapter({ env, request: fakeRequest([{ body: payout(overrides) }], []) });
    await assert.rejects(() => client.createPayout({
      amount: 15000, phone: '23500000001', recipientName: 'Awa Saleh',
      clientReference: 'withdrawal_42', idempotencyKey: 'famipay-withdrawal-42',
    }), { status: 502 });
  }
});

test('retrieves collection and payout status by provider UUID', async () => {
  const calls = [];
  const client = createMonerailsMoovAdapter({
    env, request: fakeRequest([{ body: collection({ status: 'succeeded', fee: 250, net: 4750 }) }, { body: payout({ status: 'succeeded' }) }], calls),
  });
  assert.equal((await client.getCollection(collection().id)).status, 'succeeded');
  assert.equal((await client.getPayout(payout().id)).status, 'succeeded');
  assert.match(calls[0].url, /\/v1\/collections\//);
  assert.match(calls[1].url, /\/v1\/payouts\//);
});

test('network ambiguity is not converted into a failed payment', async () => {
  const client = createMonerailsMoovAdapter({ env, request: fakeRequest([new Error('timeout')], []) });
  await assert.rejects(() => client.createPayout({
    amount: 15000, phone: '23500000001', recipientName: 'Awa Saleh',
    clientReference: 'withdrawal_42', idempotencyKey: 'famipay-withdrawal-42',
  }), { status: 503 });
});

test('verifies Monerails HMAC webhook over exact raw body and rejects replay/tampering', () => {
  const secret = env.MONERAILS_WEBHOOK_SECRET;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const event = {
    id: '3ab70bfc-785d-45ce-99de-fd9ab67e5cd4', object: 'event', type: 'collection.succeeded',
    livemode: false, created_at: new Date().toISOString(),
    data: { object: collection({ status: 'succeeded', fee: 250, net: 4750 }) },
  };
  const rawBody = Buffer.from(JSON.stringify(event));
  const sig = crypto.createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
  const args = { rawBody, signatureHeader: `t=${timestamp},v1=${sig}`, eventIdHeader: event.id, secret };
  assert.equal(verifyMonerailsWebhook(args)?.type, 'collection.succeeded');
  assert.equal(verifyMonerailsWebhook({ ...args, rawBody: Buffer.from('{}') }), null);
  assert.equal(verifyMonerailsWebhook({ ...args, now: (Number(timestamp) + 301) * 1000 }), null);
  assert.equal(verifyMonerailsWebhook({ ...args, eventIdHeader: '7b05e2b6-6638-4088-a984-7155dfd6a036' }), null);
});

test('requires webhook livemode false and approved event types', () => {
  const secret = env.MONERAILS_WEBHOOK_SECRET;
  const timestamp = String(Math.floor(Date.now() / 1000));
  for (const overrides of [{ livemode: true }, { type: 'wallet.updated' }]) {
    const event = {
      id: '3ab70bfc-785d-45ce-99de-fd9ab67e5cd4', object: 'event', type: 'collection.succeeded',
      livemode: false, data: { object: collection() }, ...overrides,
    };
    const rawBody = Buffer.from(JSON.stringify(event));
    const sig = crypto.createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
    assert.equal(verifyMonerailsWebhook({
      rawBody, signatureHeader: `t=${timestamp},v1=${sig}`, eventIdHeader: event.id, secret,
    }), null);
  }
});
