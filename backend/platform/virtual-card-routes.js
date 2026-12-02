'use strict';
const express = require('express');
const { ApiError } = require('./supabase');
const { authenticateFirebase } = require('./firebase-auth');
const { createMonerailsCardsAdapter } = require('./monerails-cards');
const { verifyPaymentPin } = require('./payment-pin');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDEMPOTENCY = /^[A-Za-z0-9._:-]{8,255}$/;
const CARD_STATUSES = new Set(['pending', 'active', 'frozen', 'failed', 'terminated']);

function mountVirtualCardRoutes(app, { env = process.env, db, fetch: fetchImplementation = globalThis.fetch } = {}) {
  if (!app || !db) throw new TypeError('An Express app and database adapter are required.');
  const router = express.Router();
  const provider = createMonerailsCardsAdapter({ env, request: fetchImplementation });
  const enabled = env.MONERAILS_MODE === 'test' && env.FAMIPAY_SANDBOX_CARDS === 'true' && provider.enabled;
  const run = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  const requireCustomer = (req, res, next) => req.user?.role === 'customer' ? next() : next(new ApiError(403, 'Access denied.'));

  router.use(async (req, res, next) => {
    try {
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
      if (!token) throw new ApiError(401, 'Please sign in.');
      const firebaseConfigured = Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON || env.FIREBASE_USE_APPLICATION_DEFAULT === 'true' || env.GOOGLE_APPLICATION_CREDENTIALS);
      if (firebaseConfigured && token.split('.').length === 3) {
        const auth = await authenticateFirebase(token, { env, db });
        req.user = auth.profile;
        req.token = auth.supabaseToken;
      } else {
        req.user = await db.authenticate(token);
        req.token = token;
      }
      next();
    } catch (error) { next(error); }
  }, requireCustomer);

  const requireEnabled = () => { if (!enabled) throw new ApiError(503, 'Virtual card sandbox is not enabled.'); };
  const idem = req => {
    const value = req.get('Idempotency-Key');
    if (typeof value !== 'string' || !IDEMPOTENCY.test(value)) throw new ApiError(400, 'A unique idempotency key is required.');
    return value;
  };
  const ownCards = async (customerId, cardId = null) => {
    const filter = cardId ? `&id=eq.${cardId}` : '';
    return db.rows('famipay_cards', `select=id,customer_id,cardholder_id,provider_card_id,network,status,masked_number,balance_minor,currency,created_at&customer_id=eq.${encodeURIComponent(customerId)}${filter}&order=created_at.desc&limit=100`, null, true);
  };
  const ownedCard = async (req) => {
    const id = req.params.id;
    if (!UUID.test(id || '')) throw new ApiError(400, 'Invalid card identifier.');
    const rows = await ownCards(req.user.id, id);
    if (!rows?.[0]) throw new ApiError(404, 'Card was not found.');
    return rows[0];
  };
  const ownHolder = async customerId => {
    const rows = await db.rows('famipay_cardholders', `select=id,customer_id,provider_cardholder_id,status,provider_status,identity_consent_at,created_at&customer_id=eq.${encodeURIComponent(customerId)}&limit=1`, null, true);
    return rows?.[0] || null;
  };
  const storeHolder = (customerId, providerHolder, existing, key) => db.rpc('famipay_card_store_cardholder', {
    p_customer: customerId, p_provider: providerHolder.id, p_status: providerHolder.status,
    p_provider_status: providerHolder.status, p_consent_at: existing?.identity_consent_at || new Date().toISOString(),
    p_consent_reference: key || existing?.identity_consent_reference || null, p_metadata: {},
  }, null, true);
  const storeCard = (customerId, holderId, card) => {
    if (!CARD_STATUSES.has(card.status) || !Number.isSafeInteger(card.balance) || card.balance < 0)
      throw new ApiError(502, 'The card provider returned invalid card data.');
    return db.rpc('famipay_card_store_card', {
      p_customer: customerId, p_cardholder: holderId, p_provider_card: card.id,
      p_network: card.network, p_status: card.status,
      p_masked: card.last4 ? `•••• •••• •••• ${card.last4}` : null,
      p_balance: card.balance, p_payload: { pending: card.pending === true },
    }, null, true);
  };

  router.get('/', run(async (req, res) => {
    const cards = await ownCards(req.user.id);
    res.set('Cache-Control', 'no-store').json({ cards: Array.isArray(cards) ? cards : [], sandbox: enabled });
  }));

  router.get('/cardholder', run(async (req, res) => {
    const saved = await ownHolder(req.user.id);
    if (!saved) return res.set('Cache-Control', 'no-store').json({ cardholder: null, status: 'not_created', sandbox: enabled });
    let cardholder = saved;
    if (enabled) {
      try {
        const current = await provider.getCardholder(saved.provider_cardholder_id);
        cardholder = await storeHolder(req.user.id, current, saved, null);
      } catch (error) { if (error.status !== 503) throw error; }
    }
    res.set('Cache-Control', 'no-store').json({ cardholder, sandbox: enabled });
  }));

  router.post('/cardholder', run(async (req, res) => {
    requireEnabled();
    if (req.user.onboarding_complete !== true) throw new ApiError(403, 'Complete account setup first.');
    const status = await db.rpc('famipay_identity_status', { p_user: req.user.id }, null, true);
    if (status !== 'verified') throw new ApiError(403, 'Complete identity verification before applying for a card.');
    const existing = await ownHolder(req.user.id);
    if (existing) return res.set('Cache-Control', 'no-store').json({ cardholder: existing, duplicate: true, sandbox: true });
    const body = req.body || {};
    if (body.identity_consent !== true) throw new ApiError(400, 'Consent is required before identity data is shared.');
    const first = typeof body.first_name === 'string' ? body.first_name.trim() : (req.user.first_name || '').trim();
    const last = typeof body.last_name === 'string' ? body.last_name.trim() : (req.user.last_name || '').trim();
    const email = typeof body.email === 'string' ? body.email.trim() : (req.user.email || '').trim();
    const phone = typeof body.phone === 'string' ? body.phone.trim() : (req.user.phone || '').trim();
    const dateOfBirth = typeof body.date_of_birth === 'string' ? body.date_of_birth : '';
    const address = body.address;
    if (!first || !last || !email || !phone || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || !address || typeof address !== 'object')
      throw new ApiError(400, 'First and last name, date of birth, email, phone and residential address are required.');
    const dob = new Date(`${dateOfBirth}T00:00:00Z`);
    const age = new Date().getUTCFullYear() - dob.getUTCFullYear() - (Date.now() < new Date(Date.UTC(new Date().getUTCFullYear(), dob.getUTCMonth(), dob.getUTCDate())).getTime() ? 1 : 0);
    if (!Number.isFinite(dob.getTime()) || age < 18) throw new ApiError(400, 'Cardholders must be at least 18 years old.');
    const key = idem(req);
    const holder = await provider.createCardholder({ first_name: first, last_name: last, email, phone, country: 'TD', date_of_birth: dateOfBirth, address }, key);
    const stored = await storeHolder(req.user.id, holder, null, key);
    res.status(201).set('Cache-Control', 'no-store').json({ cardholder: stored, sandbox: true });
  }));

  router.post('/cardholder/verification', run(async (req, res) => {
    requireEnabled();
    const saved = await ownHolder(req.user.id);
    if (!saved) throw new ApiError(404, 'Create a cardholder before submitting verification.');
    // Document transfer is intentionally fail-closed until the provider's precise file-upload
    // contract is confirmed. Never convert private document paths into public URLs.
    if (!req.body || !req.body.provider_verification_payload || typeof req.body.provider_verification_payload !== 'object')
      throw new ApiError(503, 'The provider verification document upload contract is not configured. Your documents were not submitted.');
    const holder = await provider.verifyCardholder(saved.provider_cardholder_id, req.body.provider_verification_payload, idem(req));
    const stored = await storeHolder(req.user.id, holder, saved, null);
    res.status(202).set('Cache-Control', 'no-store').json({ cardholder: stored, sandbox: true });
  }));

  router.post('/', run(async (req, res) => {
    requireEnabled();
    const body = req.body || {};
    if (!['visa', 'mastercard'].includes(body.network)) throw new ApiError(400, 'Choose Visa or Mastercard.');
    const holder = await ownHolder(req.user.id);
    if (!holder) throw new ApiError(409, 'Create and verify a cardholder first.');
    if (holder.status !== 'verified') throw new ApiError(409, `Cardholder verification status: ${holder.status}.`);
    const cents = Number(body.initial_deposit_cents);
    if (!Number.isSafeInteger(cents) || cents < 100) throw new ApiError(400, 'Minimum initial load is USD 1.');
    const key = idem(req);
    const pinHash = await verifyPaymentPin({ db, env, userId: req.user.id, pin: body.payment_pin });
    // There is no linked FAMIPAY XAF-to-provider USD settlement yet. Issue only against
    // isolated provider test funds; this operation must never touch a customer's XAF wallet.
    const card = await provider.issueCard({ cardholder: holder.provider_cardholder_id, network: body.network, initialDebitCents: cents }, key);
    const stored = await storeCard(req.user.id, holder.id, card);
    await db.rpc('famipay_card_record_operation', { p_customer: req.user.id, p_card: stored.id, p_operation: 'create', p_idempotency: key, p_provider: card.id, p_status: card.pending ? 'pending' : 'successful', p_amount: cents, p_currency: 'USD', p_payload: { pin_hash_version: pinHash.slice(0, 8) } }, null, true);
    res.status(card.pending ? 202 : 201).set('Cache-Control', 'no-store').json({ card: stored, balance: card.balance, currency: 'USD', sandbox: true });
  }));

  router.get('/:id', run(async (req, res) => {
    requireEnabled();
    const card = await ownedCard(req);
    const current = await provider.getCard(card.provider_card_id);
    const holder = await ownHolder(req.user.id);
    const stored = await storeCard(req.user.id, holder.id, current);
    res.set('Cache-Control', 'no-store').json({ card: stored, sandbox: true });
  }));

  for (const action of ['freeze', 'unfreeze']) router.post(`/:id/${action}`, run(async (req, res) => {
    requireEnabled();
    const card = await ownedCard(req);
    const key = idem(req);
    await verifyPaymentPin({ db, env, userId: req.user.id, pin: req.body?.payment_pin });
    const current = await provider.getCard(card.provider_card_id);
    if (action === 'freeze' && current.status === 'frozen' || action === 'unfreeze' && current.status === 'active')
      return res.set('Cache-Control', 'no-store').json({ card: current, sandbox: true, unchanged: true });
    const changed = action === 'freeze' ? await provider.freeze(card.provider_card_id, key) : await provider.unfreeze(card.provider_card_id, key);
    const holder = await ownHolder(req.user.id);
    const stored = await storeCard(req.user.id, holder.id, changed);
    await db.rpc('famipay_card_record_operation', { p_customer: req.user.id, p_card: card.id, p_operation: action, p_idempotency: key, p_provider: changed.id, p_status: changed.pending ? 'pending' : 'successful', p_amount: null, p_currency: 'USD', p_payload: {} }, null, true);
    res.set('Cache-Control', 'no-store').json({ card: stored, sandbox: true });
  }));

  router.post('/:id/fund', run(async (req, res) => {
    requireEnabled();
    const card = await ownedCard(req);
    const cents = Number(req.body?.usd_cents);
    if (!Number.isSafeInteger(cents) || cents < 1) throw new ApiError(400, 'Enter a positive USD cent amount.');
    const key = idem(req);
    // Direct funding from the provider's shared test balance only; no FAMIPAY wallet debit.
    const result = await provider.fund(card.provider_card_id, cents, key);
    const holder = await ownHolder(req.user.id);
    const stored = await storeCard(req.user.id, holder.id, result);
    await db.rpc('famipay_card_record_operation', { p_customer: req.user.id, p_card: card.id, p_operation: 'fund', p_idempotency: key, p_provider: result.id, p_status: result.pending ? 'pending' : 'successful', p_amount: cents, p_currency: 'USD', p_payload: {} }, null, true);
    res.set('Cache-Control', 'no-store').json({ card: stored, sandbox: true });
  }));

  router.post('/:id/withdraw', run(async (req, res) => {
    requireEnabled();
    const card = await ownedCard(req);
    const cents = Number(req.body?.usd_cents);
    if (!Number.isSafeInteger(cents) || cents < 1 || cents > Number(card.balance_minor)) throw new ApiError(400, 'Enter an amount within the available card balance.');
    const key = idem(req);
    await verifyPaymentPin({ db, env, userId: req.user.id, pin: req.body?.payment_pin });
    const result = await provider.withdraw(card.provider_card_id, cents, key);
    const holder = await ownHolder(req.user.id);
    const stored = await storeCard(req.user.id, holder.id, result);
    await db.rpc('famipay_card_record_operation', { p_customer: req.user.id, p_card: card.id, p_operation: 'withdraw', p_idempotency: key, p_provider: result.id, p_status: result.pending ? 'pending' : 'successful', p_amount: cents, p_currency: 'USD', p_payload: {} }, null, true);
    res.set('Cache-Control', 'no-store').json({ card: stored, sandbox: true, wallet_credit_status: 'not_credited' });
  }));

  router.get('/:id/transactions', run(async (req, res) => {
    const card = await ownedCard(req);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
    const offset = Math.min(100000, Math.max(0, Number.parseInt(req.query.offset, 10) || 0));
    const rows = await db.rows('famipay_card_transactions', `select=id,provider_transaction_id,transaction_type,status,amount_minor,currency,merchant_name,reference,occurred_at&card_id=eq.${card.id}&customer_id=eq.${encodeURIComponent(req.user.id)}&order=occurred_at.desc&limit=${limit}&offset=${offset}`, null, true);
    res.set('Cache-Control', 'no-store').json({ transactions: Array.isArray(rows) ? rows : [], limit, offset, sandbox: true });
  }));

  // Register before createApp's catch-all. The server entrypoint uses this same ordering.
  const stack = app._router?.stack;
  if (!Array.isArray(stack)) throw new Error('Express router stack is unavailable.');
  const notFound = stack.findIndex(layer => !layer.route && layer.handle?.toString().includes('Endpoint not found.'));
  if (notFound < 0) throw new Error('Could not locate API catch-all; refusing to register unreachable card routes.');
  stack.splice(notFound, 0, { name: 'router', handle: router, regexp: /^\/?(?=\/|$)/i, keys: [], params: undefined, path: undefined, route: undefined });
}

module.exports = { mountVirtualCardRoutes };
