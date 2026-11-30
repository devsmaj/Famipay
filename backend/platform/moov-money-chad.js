'use strict';

const crypto = require('node:crypto');
const { ApiError } = require('./supabase');

const PAYMENT_STATUSES = new Set(['completed', 'pending', 'status_to_confirm', 'failed']);
const REFERENCE_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;
const PAYMENT_ID_RE = /^[A-Za-z0-9_-]{6,128}$/;

function validAmount(amount) {
  return Number.isSafeInteger(amount) && amount > 0;
}

function validMsisdn(value) {
  return typeof value === 'string' && /^\+235\d{8}$/.test(value);
}

function parseData(payload) {
  const data = payload && typeof payload === 'object' ? payload.data : null;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(502, 'Moov payment provider returned an invalid response.');
  }
  return data;
}

function normalizeStatus(status) {
  if (!PAYMENT_STATUSES.has(status)) {
    throw new ApiError(502, 'Moov payment provider returned an unknown status.');
  }
  if (status === 'completed') return 'successful';
  if (status === 'failed') return 'failed';
  return 'pending';
}

function normalizePayment(data, expected = {}) {
  const id = data.id || data.paymentId;
  if (typeof id !== 'string' || !PAYMENT_ID_RE.test(id) ||
      !validAmount(data.amount) || data.currency !== 'XAF' ||
      typeof data.merchantReference !== 'string' || !REFERENCE_RE.test(data.merchantReference) ||
      !PAYMENT_STATUSES.has(data.status) ||
      data.paymentMethod !== 'MOBILE_MONEY' || data.rail !== 'MOOV') {
    throw new ApiError(502, 'Moov payment provider response failed validation.');
  }
  for (const key of ['amount', 'currency', 'merchantReference']) {
    if (expected[key] !== undefined && data[key] !== expected[key]) {
      throw new ApiError(502, 'Moov payment provider response did not match the order.');
    }
  }
  return Object.freeze({
    id,
    reference: typeof data.reference === 'string' ? data.reference : id,
    merchantReference: data.merchantReference,
    amount: data.amount,
    currency: data.currency,
    status: normalizeStatus(data.status),
    providerStatus: data.status,
    rail: data.rail || 'MOOV',
  });
}

function verifyChadPayWebhook({ rawBody, signatureHeader, timestampHeader, eventIdHeader,
  secret, now = Date.now(), signatureFormat = 'timestamp.eventId.rawBody' }) {
  if (!Buffer.isBuffer(rawBody) || rawBody.length > 65536 ||
      typeof secret !== 'string' || Buffer.byteLength(secret) < 32 ||
      typeof eventIdHeader !== 'string' || !/^evt_[A-Za-z0-9_-]{6,120}$/.test(eventIdHeader)) return null;

  let timestamp = timestampHeader;
  let signature = '';
  if (typeof signatureHeader === 'string') {
    const compact = /^t=(\d{10}),v1=([a-f0-9]{64})$/i.exec(signatureHeader.trim());
    if (compact) {
      if (timestamp && timestamp !== compact[1]) return null;
      timestamp = compact[1];
      signature = compact[2];
    } else {
      const simple = /^v1=([a-f0-9]{64})$/i.exec(signatureHeader.trim());
      if (simple) signature = simple[1];
    }
  }
  if (typeof timestamp !== 'string' || !/^\d{10}$/.test(timestamp) ||
      Math.abs(now - Number(timestamp) * 1000) > 300000 || !signature) return null;

  let signed;
  if (signatureFormat === 'timestamp.eventId.rawBody') {
    signed = Buffer.concat([Buffer.from(`${timestamp}.${eventIdHeader}.`), rawBody]);
  } else if (signatureFormat === 'timestamp.rawBody') {
    signed = Buffer.concat([Buffer.from(`${timestamp}.`), rawBody]);
  } else {
    return null;
  }
  const expected = crypto.createHmac('sha256', secret).update(signed).digest();
  const supplied = Buffer.from(signature, 'hex');
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(expected, supplied)) return null;

  let event;
  try { event = JSON.parse(rawBody.toString('utf8')); } catch { return null; }
  if (!event || event.id !== eventIdHeader ||
      !['payment.completed', 'payment.failed'].includes(event.type) ||
      !event.data || typeof event.data !== 'object' || Array.isArray(event.data)) return null;
  return Object.freeze(event);
}

function createMoovMoneyChadAdapter({ env = process.env, request = fetch, now = () => Date.now() } = {}) {
  const mode = env.CHADPAY_MODE || 'disabled';
  const apiKey = env.CHADPAY_API_KEY || '';
  const baseValue = env.CHADPAY_API_BASE_URL || '';
  let baseUrl = null;
  try {
    const candidate = new URL(baseValue);
    if (candidate.protocol === 'https:' && !candidate.username && !candidate.password &&
        !candidate.search && !candidate.hash) baseUrl = candidate.toString().replace(/\/$/, '');
  } catch (_) {}

  const enabled = mode === 'sandbox' && /^cp_test_[A-Za-z0-9_-]{8,}$/.test(apiKey) && Boolean(baseUrl);

  async function call(path, { method = 'GET', body, idempotencyKey } = {}) {
    if (!enabled) throw new ApiError(503, 'Moov Money Chad sandbox is not configured.');
    const headers = { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    let response;
    try {
      response = await request(`${baseUrl}/v1${path}`, {
        method, headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ApiError(503, 'Moov Money provider is temporarily unavailable.');
    }
    let payload;
    try { payload = await response.json(); } catch { payload = null; }
    if (!response.ok) {
      const status = response.status === 429 ? 429 : response.status >= 500 ? 503 : 502;
      throw new ApiError(status, 'Moov Money provider rejected or could not process the request.');
    }
    return parseData(payload);
  }

  return Object.freeze({
    enabled,
    mode: enabled ? 'sandbox' : 'disabled',
    // Call only with an amount and merchant reference loaded and validated by FAMIPAY's server.
    async createQuote({ amount, merchantReference, idempotencyKey }) {
      if (!validAmount(amount) || typeof merchantReference !== 'string' || !REFERENCE_RE.test(merchantReference) ||
          typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
        throw new ApiError(400, 'Invalid Moov Money payment quote.');
      }
      const data = await call('/quotes', {
        method: 'POST',
        body: { amount, currency: 'XAF', merchantReference },
        idempotencyKey,
      });
      if (typeof data.id !== 'string' || !/^quo_[A-Za-z0-9_-]{6,120}$/.test(data.id) ||
          data.amount !== amount || data.currency !== 'XAF' || data.merchantReference !== merchantReference ||
          data.status !== 'active' || !Number.isFinite(Date.parse(data.expiresAt)) || Date.parse(data.expiresAt) <= now()) {
        throw new ApiError(502, 'Moov Money provider returned an invalid or expired quote.');
      }
      return Object.freeze({ id: data.id, amount, currency: 'XAF', merchantReference, expiresAt: data.expiresAt });
    },
    // Call only after creating and persisting the matching FAMIPAY order/payment record.
    async initiate({ quoteId, amount, merchantReference, payerMsisdn, idempotencyKey, description = 'FAMIPAY payment' }) {
      if (typeof quoteId !== 'string' || !/^quo_[A-Za-z0-9_-]{6,120}$/.test(quoteId) ||
          !validAmount(amount) || typeof merchantReference !== 'string' || !REFERENCE_RE.test(merchantReference) ||
          !validMsisdn(payerMsisdn) || typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey) ||
          typeof description !== 'string' || description.length > 140) {
        throw new ApiError(400, 'Invalid Moov Money payment details.');
      }
      const data = await call('/payments', {
        method: 'POST', idempotencyKey,
        body: { quoteId, amount, currency: 'XAF', merchantReference, paymentMethod: 'MOBILE_MONEY', payerMsisdn, description },
      });
      return normalizePayment(data, { amount, currency: 'XAF', merchantReference });
    },
    async status(paymentId) {
      if (typeof paymentId !== 'string' || !PAYMENT_ID_RE.test(paymentId)) throw new ApiError(400, 'Invalid provider payment identifier.');
      return normalizePayment(await call(`/payments/${encodeURIComponent(paymentId)}`));
    },
    async sync(paymentId) {
      if (typeof paymentId !== 'string' || !PAYMENT_ID_RE.test(paymentId)) throw new ApiError(400, 'Invalid provider payment identifier.');
      const data = await call(`/payments/${encodeURIComponent(paymentId)}/sync`, {
        method: 'POST', idempotencyKey: `sync-${paymentId}-${Math.floor(now() / 60000)}`,
      });
      return normalizePayment(data);
    },
    verifyWebhook(args) {
      return verifyChadPayWebhook({
        ...args,
        now: args?.now ?? now(),
        secret: args?.secret || env.CHADPAY_WEBHOOK_SECRET,
        signatureFormat: env.CHADPAY_WEBHOOK_SIGNATURE_FORMAT || 'timestamp.eventId.rawBody',
      });
    },
    async payout() {
      throw new ApiError(503, 'Moov Money payouts are not available until ChadPay supplies and approves the disbursement API contract.');
    },
    async refund() {
      throw new ApiError(503, 'Moov Money refunds are not available until ChadPay supplies and approves the refund API contract.');
    },
  });
}

module.exports = { createMoovMoneyChadAdapter, verifyChadPayWebhook, normalizePayment };
