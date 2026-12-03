'use strict';

const crypto = require('node:crypto');
const { ApiError } = require('./supabase');

const API_BASE = 'https://api.monerails.com/v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REF_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,63}$/;
const OPERATORS = new Set(['MOOV','AIRTEL']);
const PHONE_RE = /^235\d{8}$/;
const COLLECTION_STATUSES = new Set(['pending', 'requires_otp', 'processing', 'succeeded', 'failed', 'expired']);
const PAYOUT_STATUSES = new Set(['pending', 'processing', 'succeeded', 'failed']);
const OPERATOR_CACHE_MS = 10 * 60 * 1000;

function normalizePhone(phone) {
  if (typeof phone !== 'string') return null;
  const formatted = phone.trim().replace(/[\s().-]/g, '');
  if (!/^\+?\d+$/.test(formatted)) return null;
  let digits = formatted.startsWith('+') ? formatted.slice(1) : formatted;
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 8) digits = `235${digits}`;
  return PHONE_RE.test(digits) ? digits : null;
}

function normalizeMetadata(metadata) {
  const entries = Object.entries(metadata);
  if (entries.length > 20 || entries.some(([key, value]) =>
    !/^[A-Za-z0-9_.-]{1,40}$/.test(key) ||
    !['string', 'number', 'boolean'].includes(typeof value) ||
    String(value).length > 500)) throw new ApiError(400, 'Invalid mobile money metadata.');
  return Object.fromEntries(entries.map(([key, value]) => [key, String(value)]));
}

function validAmount(amount) {
  return Number.isSafeInteger(amount) && amount > 0;
}

function validateIdempotencyKey(key) {
  return typeof key === 'string' && key.length >= 8 && key.length <= 255 && /^[A-Za-z0-9._:-]+$/.test(key);
}

function apiBaseFrom(value) {
  try {
    const url = new URL(value || API_BASE);
    if (url.protocol !== 'https:' || url.hostname !== 'api.monerails.com' ||
        url.username || url.password || url.search || url.hash ||
        !['/v1', '/v1/'].includes(url.pathname)) return null;
    return API_BASE;
  } catch {
    return null;
  }
}

function verifyMonerailsWebhook({ rawBody, signatureHeader, eventIdHeader, secret, now = Date.now() }) {
  if (!Buffer.isBuffer(rawBody) || rawBody.length > 65536 ||
      typeof secret !== 'string' || Buffer.byteLength(secret) < 32 ||
      typeof eventIdHeader !== 'string' || !UUID_RE.test(eventIdHeader) ||
      typeof signatureHeader !== 'string') return null;

  let timestamp = '';
  const signatures = [];
  for (const item of signatureHeader.split(',')) {
    const i = item.indexOf('=');
    if (i <= 0) continue;
    const key = item.slice(0, i).trim();
    const value = item.slice(i + 1).trim();
    if (key === 't') timestamp = value;
    if (key === 'v1' && /^[a-f0-9]{64}$/i.test(value)) signatures.push(value);
  }
  const seconds = Number(timestamp);
  if (!/^\d{10}$/.test(timestamp) || !signatures.length ||
      Math.abs(Math.floor(now / 1000) - seconds) > 300) return null;

  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
  const valid = signatures.some((value) => {
    const supplied = Buffer.from(value, 'hex');
    return supplied.length === expected.length && crypto.timingSafeEqual(expected, supplied);
  });
  if (!valid) return null;

  let event;
  try { event = JSON.parse(rawBody.toString('utf8')); } catch { return null; }
  if (!event || event.id !== eventIdHeader || event.object !== 'event' ||
      event.livemode !== false ||
      !['collection.succeeded', 'collection.failed', 'collection.expired', 'payout.succeeded', 'payout.failed'].includes(event.type) ||
      !event.data || !event.data.object || typeof event.data.object !== 'object') return null;
  return Object.freeze(event);
}

function normalizeCollection(data, expected = {}) {
  if (!data || data.object !== 'collection' || !UUID_RE.test(data.id || '') ||
      data.livemode !== false || !COLLECTION_STATUSES.has(data.status) ||
      !validAmount(data.amount) || data.currency !== 'XAF' || !OPERATORS.has(data.operator) ||
      !data.customer || data.customer.country !== 'TD' ||
      !normalizePhone(data.customer.phone) ||
      (data.fee !== undefined && data.fee !== null && (!Number.isSafeInteger(data.fee) || data.fee < 0)) ||
      !REF_RE.test(data.client_reference || '')) {
    throw new ApiError(502, 'Monerails returned an invalid Moov collection.');
  }
  if ((expected.operator !== undefined && data.operator !== expected.operator) || (expected.amount !== undefined && data.amount !== expected.amount) ||
      (expected.clientReference !== undefined && data.client_reference !== expected.clientReference) ||
      (expected.phone !== undefined && normalizePhone(data.customer.phone) !== expected.phone)) {
    throw new ApiError(502, 'Monerails collection did not match the FAMIPAY order.');
  }
  return Object.freeze({
    id: data.id, status: data.status, amount: data.amount, currency: data.currency,
    fee: Number.isSafeInteger(data.fee) ? data.fee : null,
    net: Number.isSafeInteger(data.net) ? data.net : null,
    phone: normalizePhone(data.customer.phone), operator: data.operator,
    country: data.customer.country, clientReference: data.client_reference,
    nextAction: data.next_action || null, livemode: data.livemode,
  });
}

function normalizePayout(data, expected = {}) {
  if (!data || data.object !== 'payout' || !UUID_RE.test(data.id || '') ||
      data.livemode !== false || !PAYOUT_STATUSES.has(data.status) ||
      !validAmount(data.amount) || data.currency !== 'XAF' ||
      !Number.isSafeInteger(data.fee) || data.fee < 0 ||
      !data.recipient || data.recipient.type !== 'mobile_money' ||
      !OPERATORS.has(data.recipient.operator) || data.recipient.country !== 'TD' ||
      !normalizePhone(data.recipient.phone) ||
      !REF_RE.test(data.client_reference || '')) {
    throw new ApiError(502, 'Monerails returned an invalid Moov payout.');
  }
  if ((expected.operator !== undefined && data.recipient.operator !== expected.operator) || (expected.amount !== undefined && data.amount !== expected.amount) ||
      (expected.clientReference !== undefined && data.client_reference !== expected.clientReference) ||
      (expected.phone !== undefined && normalizePhone(data.recipient.phone) !== expected.phone)) {
    throw new ApiError(502, 'Monerails payout did not match the FAMIPAY withdrawal.');
  }
  return Object.freeze({
    id: data.id, status: data.status, amount: data.amount, fee: data.fee,
    totalDebit: data.amount + data.fee, currency: data.currency,
    phone: normalizePhone(data.recipient.phone), operator: data.recipient.operator,
    country: data.recipient.country, clientReference: data.client_reference,
    livemode: data.livemode,
  });
}

function createMonerailsMoovAdapter({ env = process.env, request = fetch, now = () => Date.now() } = {}) {
  const mode = env.MONERAILS_MODE || 'disabled';
  const apiKey = env.MONERAILS_API_KEY || '';
  const webhookSecret = env.MONERAILS_WEBHOOK_SECRET || '';
  const apiBase = apiBaseFrom(env.MONERAILS_API_URL);
  const enabled = mode === 'test' && /^mr_test_[A-Za-z0-9_-]{8,}$/.test(apiKey) && Boolean(apiBase);
  let operatorsCache;
  let operatorsCacheExpiresAt = 0;
  let operatorsRequest;

  function assertEnabled() {
    if (!enabled) throw new ApiError(503, 'Moov Money Chad test mode is not configured.');
  }

  async function call(path, { method = 'GET', body, idempotencyKey } = {}) {
    assertEnabled();
    const headers = { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    let response;
    try {
      response = await request(`${apiBase}${path}`, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ApiError(503, 'Mobile money provider is temporarily unavailable.');
    }
    let payload;
    try { payload = await response.json(); } catch { payload = null; }
    if (!response.ok) {
      const status = response.status === 429 ? 429 : response.status >= 500 ? 503 : response.status;
      const code = typeof payload?.error?.code === 'string' ? payload.error.code : 'provider_error';
      const safeCode = /^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/.test(code) ? code : 'provider_error';
      const field = payload?.error?.field || payload?.error?.param;
      const requestId = response.headers?.get?.('x-request-id') || payload?.error?.request_id || payload?.request_id;
      console.warn('Monerails mobile money rejection', {
        status, method, endpoint: path.split('?')[0].replace(/\/[0-9a-f-]{36}$/i, '/:id'),
        code: safeCode,
        field: typeof field === 'string' && /^[a-zA-Z_][a-zA-Z0-9_.]{0,63}$/.test(field) ? field : undefined,
        requestId: typeof requestId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(requestId) ? requestId : undefined,
      });
      const message = ({
        operator_unsupported: 'This mobile money operator is not enabled for Chad XAF payments in Monerails test mode.',
        country_unsupported: 'Chad XAF payments are not enabled for this Monerails test key.',
        currency_unsupported: 'XAF payments are not enabled for this Monerails test key.',
        phone_invalid: 'Enter a valid Chad mobile number.',
        test_phone_required: 'Use a Monerails Chad sandbox test phone number.',
        permission_denied: 'This Monerails test key is not authorized to create this payment.',
        rate_limited: 'The payment provider is busy. Please wait before trying again.',
        provider_insufficient_funds: 'The provider cannot process this payout right now.',
      })[safeCode] || 'Mobile money provider request failed.';
      throw new ApiError(status, message, null, safeCode);
    }
    return payload;
  }

  async function listOperators() {
    assertEnabled();
    if (operatorsCache && operatorsCacheExpiresAt > now()) return operatorsCache;
    if (operatorsRequest) return operatorsRequest;
    operatorsRequest = (async () => {
      const payload = await call('/operators?currency=XAF&country=TD');
      const operators = Array.isArray(payload) ? payload : payload?.data;
      if (!Array.isArray(operators)) throw new ApiError(502, 'Monerails returned an invalid operator list.');
      operatorsCache = Object.freeze(operators.filter((item) =>
        item && item.country === 'TD' && item.currency === 'XAF' && OPERATORS.has(item.code)));
      operatorsCacheExpiresAt = now() + OPERATOR_CACHE_MS;
      return operatorsCache;
    })();
    try {
      return await operatorsRequest;
    } finally {
      operatorsRequest = null;
    }
  }

  async function assertOperatorSupported(operator) {
    if (!OPERATORS.has(operator)) throw new ApiError(400, 'Choose a supported Chad mobile money operator.');
    let operators;
    try {
      operators = await listOperators();
    } catch (error) {
      error.submissionNotSent = true;
      throw error;
    }
    if (!operators.some((item) => item.code === operator)) {
      throw new ApiError(400, 'This mobile money operator is not enabled for Chad XAF payments in Monerails test mode.', null, 'operator_unsupported');
    }
    return operator;
  }

  return Object.freeze({
    enabled,
    mode: enabled ? 'test' : 'disabled',
    listOperators,
    assertOperatorSupported,
    async createCollection({ operator = 'MOOV', amount, phone, customerName, clientReference, idempotencyKey, description = 'FAMIPAY wallet deposit', metadata = {} }) {
      assertEnabled();
      const normalizedPhone = normalizePhone(phone);
      if (!OPERATORS.has(operator) || !validAmount(amount) || !normalizedPhone ||
          typeof customerName !== 'string' || customerName.trim().length < 2 || customerName.trim().length > 80 ||
          !REF_RE.test(clientReference || '') || !validateIdempotencyKey(idempotencyKey) ||
          typeof description !== 'string' || description.length > 500 ||
          !metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
        throw new ApiError(400, 'Invalid Moov Money collection details.');
      }
      const providerOperator = await assertOperatorSupported(operator);
      const data = await call('/collections', {
        method: 'POST', idempotencyKey,
        body: {
          amount, currency: 'XAF', phone: normalizedPhone, operator: providerOperator,
          country: 'TD',
          customer: { name: customerName.trim() },
          description, client_reference: clientReference, metadata: normalizeMetadata(metadata),
        },
      });
      return normalizeCollection(data, { amount, phone: normalizedPhone, clientReference, operator: providerOperator });
    },
    async findCollection({ clientReference, amount, phone }) {
      assertEnabled();
      if (!REF_RE.test(clientReference || '') || !validAmount(amount) || !normalizePhone(phone))
        throw new ApiError(400, 'Invalid collection recovery details.');
      const result = await call('/collections?limit=2&client_reference=' + encodeURIComponent(clientReference));
      if (result?.object !== 'list' || !Array.isArray(result.data) || result.has_more !== false || result.data.length > 1)
        throw new ApiError(502, 'Ambiguous collection recovery result.');
      if (!result.data.length) return null;
      return normalizeCollection(result.data[0], { clientReference, amount, phone: normalizePhone(phone) });
    },
    async getCollection(id) {
      assertEnabled();
      if (!UUID_RE.test(id || '')) throw new ApiError(400, 'Invalid collection identifier.');
      return normalizeCollection(await call(`/collections/${id}`));
    },
    async createPayout({ operator = 'MOOV', amount, phone, recipientName, clientReference, idempotencyKey, description = 'FAMIPAY wallet withdrawal', metadata = {} }) {
      assertEnabled();
      const normalizedPhone = normalizePhone(phone);
      if (!OPERATORS.has(operator) || !validAmount(amount) || !normalizedPhone ||
          typeof recipientName !== 'string' || recipientName.trim().length < 2 || recipientName.trim().length > 80 ||
          !REF_RE.test(clientReference || '') || !validateIdempotencyKey(idempotencyKey) ||
          typeof description !== 'string' || description.length > 500 ||
          !metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
        throw new ApiError(400, 'Invalid Moov Money payout details.');
      }
      const providerOperator = await assertOperatorSupported(operator);
      const data = await call('/payouts', {
        method: 'POST', idempotencyKey,
        body: {
          amount, currency: 'XAF',
          recipient: { type: 'mobile_money', name: recipientName.trim(), phone: normalizedPhone, operator: providerOperator, country: 'TD' },
          description, client_reference: clientReference, metadata: normalizeMetadata(metadata),
        },
      });
      return normalizePayout(data, { amount, phone: normalizedPhone, clientReference, operator: providerOperator });
    },
    async getPayout(id) {
      assertEnabled();
      if (!UUID_RE.test(id || '')) throw new ApiError(400, 'Invalid payout identifier.');
      return normalizePayout(await call(`/payouts/${id}`));
    },
    verifyWebhook({ rawBody, signatureHeader, eventIdHeader, now: timestamp = now() }) {
      return verifyMonerailsWebhook({
        rawBody, signatureHeader, eventIdHeader, secret: webhookSecret, now: timestamp,
      });
    },
  });
}

module.exports = { createMonerailsMoovAdapter, verifyMonerailsWebhook, normalizeCollection, normalizePayout };
