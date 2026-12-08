'use strict';

const crypto = require('node:crypto');
const express = require('express');
const { ApiError } = require('./supabase');
const { authenticateFirebase } = require('./firebase-auth');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_COUNTRY = /^[A-Z]{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SEX = new Set(['female', 'male', 'unspecified']);
const DOCS = new Set(['td_national_id', 'td_passport']);
const PROFILE_FIELDS = Object.freeze([
  'surname', 'given_names', 'date_of_birth', 'sex', 'nationality',
  'country_of_residence', 'place_of_birth', 'document_type',
  'document_number', 'document_issuing_country', 'document_expiry_date',
  'residential_address', 'city', 'region', 'postal_code', 'email', 'phone',
]);

function normalizeKycCardholderProfile(input) {
  const source = input?.profile && typeof input.profile === 'object' ? input.profile : input;
  if (!source || typeof source !== 'object' || Array.isArray(source))
    throw new ApiError(400, 'Personal information is required.');
  return {
    surname: source.surname,
    given_names: source.given_names ?? source.given,
    date_of_birth: source.date_of_birth ?? source.birth,
    sex: source.sex,
    nationality: source.nationality,
    country_of_residence: source.country_of_residence ?? source.residence_country,
    place_of_birth: source.place_of_birth ?? source.place_birth,
    document_type: source.document_type,
    document_number: source.document_number ?? source.number,
    document_issuing_country: source.document_issuing_country ?? source.issuer_country,
    document_expiry_date: source.document_expiry_date ?? source.expiry,
    residential_address: source.residential_address ?? source.address,
    city: source.city,
    region: source.region,
    postal_code: source.postal_code,
    email: source.email,
    phone: source.phone,
  };
}

function clean(value, field, max, required = true) {
  if (value === undefined || value === null) { if (!required) return ''; throw new ApiError(400, `Invalid ${field}.`, field); }
  if (typeof value !== 'string') throw new ApiError(400, `Invalid ${field}.`, field);
  const result = value.trim().normalize('NFC');
  if ((required && !result) || result.length > max) throw new ApiError(400, `Invalid ${field}.`, field);
  if (/[\u0000-\u001f\u007f]/.test(result)) throw new ApiError(400, `Invalid ${field}.`, field);
  return result;
}
function validDate(value) {
  if (!DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function validateKycCardholderProfile(input, now = new Date()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, 'Personal information is required.');
  const out = {};
  for (const [field, max] of Object.entries({ surname: 100, given_names: 160, place_of_birth: 100, document_number: 80, residential_address: 240, city: 100, region: 100, postal_code: 24, email: 254, phone: 32 })) {
    out[field] = clean(input[field], field, max, field !== 'postal_code');
  }
  for (const field of ['date_of_birth', 'document_expiry_date']) {
    out[field] = clean(input[field], field, 10);
    if (!validDate(out[field])) throw new ApiError(400, `Enter a valid ${field.replaceAll('_', ' ')}.`, field);
  }
  if (out.date_of_birth >= now.toISOString().slice(0, 10)) throw new ApiError(400, 'Date of birth must be in the past.', 'date_of_birth');
  if (out.document_expiry_date <= now.toISOString().slice(0, 10)) throw new ApiError(400, 'The identity document must not be expired.', 'document_expiry_date');
  out.sex = clean(input.sex, 'sex', 20).toLowerCase();
  if (!SEX.has(out.sex)) throw new ApiError(400, 'Choose a valid sex value.', 'sex');
  out.document_type = clean(input.document_type, 'document_type', 32);
  if (!DOCS.has(out.document_type)) throw new ApiError(400, 'Choose a supported identity document.', 'document_type');
  for (const field of ['nationality', 'country_of_residence', 'document_issuing_country']) {
    out[field] = clean(input[field], field, 64).toUpperCase();
    if (!ISO_COUNTRY.test(out[field])) throw new ApiError(400, `Enter a valid ${field.replaceAll('_', ' ')} code.`, field);
  }
  out.email = out.email.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) throw new ApiError(400, 'Enter a valid email address.', 'email');
  // Convert local-format numbers only when the declared residence country
  // gives us a reliable calling-code context. Never silently prefix every
  // 8-digit phone with Chad's code for customers resident elsewhere.
  const phoneDigits = out.phone.replace(/[\s()+.-]/g, '');
  if (/^235\d{8}$/.test(phoneDigits)) out.phone = '+' + phoneDigits;
  else if (out.country_of_residence === 'TD' && /^\d{8}$/.test(phoneDigits)) out.phone = '+235' + phoneDigits;
  else if (out.country_of_residence === 'NG' && /^0\d{10}$/.test(phoneDigits)) out.phone = '+234' + phoneDigits.slice(1);
  else if (out.country_of_residence === 'NG' && /^\d{10}$/.test(phoneDigits)) out.phone = '+234' + phoneDigits;
  else out.phone = phoneDigits.startsWith('+') ? phoneDigits : '+' + phoneDigits;
  if (!/^\+[1-9]\d{7,14}$/.test(out.phone)) throw new ApiError(400, 'Enter a valid international phone number.', 'phone');
  return out;
}
function encryptionKey(env) {
  const key = Buffer.from(env.FAMIPAY_KYC_ENCRYPTION_KEY || '', 'base64');
  if (key.length !== 32) throw new ApiError(503, 'Encrypted identity storage is not configured.');
  return key;
}
function encryptProfile(value, env) {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(env), nonce);
  cipher.setAAD(Buffer.from('famipay-kyc-cardholder:v1'));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return { ciphertext: ciphertext.toString('base64'), nonce: nonce.toString('base64'), tag: cipher.getAuthTag().toString('base64') };
}
function decryptProfile(row, env) {
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(env), Buffer.from(row.nonce, 'base64'));
    decipher.setAAD(Buffer.from('famipay-kyc-cardholder:v1'));
    decipher.setAuthTag(Buffer.from(row.auth_tag, 'base64'));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(row.encrypted_profile, 'base64')), decipher.final()]).toString('utf8'));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, 'Encrypted identity information could not be opened.');
  }
}
function mountKycCardholderProfileRoutes(app, { env = process.env, db } = {}) {
  if (!app || !db) throw new TypeError('Express app and database adapter are required.');
  const router = express.Router();
  const authenticated = async (req, res, next) => {
    try {
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
      if (!token) throw new ApiError(401, 'Please sign in.');
      const firebaseConfigured = Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON || env.FIREBASE_USE_APPLICATION_DEFAULT === 'true' || env.GOOGLE_APPLICATION_CREDENTIALS);
      if (firebaseConfigured && token.split('.').length === 3) {
        const result = await authenticateFirebase(token, { env, db });
        req.user = result.profile;
      } else {
        req.user = await db.authenticate(token);
      }
      if (!req.user?.id || !UUID.test(req.user.id)) throw new ApiError(401, 'Please sign in again.');
      next();
    } catch (error) { next(error); }
  };
  router.use('/api/identity-verifications/cardholder-profile', authenticated);
  router.get('/api/identity-verifications/cardholder-profile', async (req, res, next) => {
    try {
      const history = await db.rows('identity_verifications', `user_id=eq.${encodeURIComponent(req.user.id)}&select=id,status&order=created_at.desc&limit=1`, null, true);
      if (!history?.length) throw new ApiError(404, 'Identity information is not available.');
      const rows = await db.rows('famipay_kyc_cardholder_profiles', `customer_id=eq.${encodeURIComponent(req.user.id)}&select=encrypted_profile,nonce,auth_tag,identity_verification_id&limit=1`, null, true);
      if (!rows?.length) {
        // Legacy customers can enter missing personal details without altering approval.
        return res.set('Cache-Control', 'no-store').json({ profile: {}, identity_verification_id: history[0].id });
      }
      res.set('Cache-Control', 'no-store').json({ profile: decryptProfile(rows[0], env), identity_verification_id: rows[0].identity_verification_id });
    } catch (error) { next(error); }
  });
  router.put('/api/identity-verifications/cardholder-profile', async (req, res, next) => {
    try {
      const verificationId = req.body?.verification_id;
      if (!UUID.test(verificationId || '')) throw new ApiError(400, 'Invalid identity verification reference.');
      const profile = validateKycCardholderProfile(req.body?.profile);
      if (profile.document_type !== req.body?.document_type) throw new ApiError(400, 'The selected document does not match the application.', 'document_type');
      const records = await db.rows('identity_verifications', `id=eq.${encodeURIComponent(verificationId)}&user_id=eq.${encodeURIComponent(req.user.id)}&select=id,status,document_type&limit=1`, null, true);
      const verification = records?.[0];
      if (!verification || !['draft', 'submitted'].includes(verification.status)) throw new ApiError(409, 'The identity verification is not available for update.');
      if (verification.document_type !== profile.document_type) throw new ApiError(409, 'The document type does not match the identity application.');
      const sealed = encryptProfile(profile, env);
      // Immutable per-verification snapshot preserves every previously reviewed profile.
      await db.call('/rest/v1/famipay_kyc_profile_revisions?on_conflict=verification_id', {
        method: 'POST', service: true,
        body: { verification_id: verification.id, customer_id: req.user.id, encrypted_profile: sealed.ciphertext, nonce: sealed.nonce, auth_tag: sealed.tag, key_version: 1 },
        extraHeaders: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      });
      // Keep the current-profile projection for existing cardholder integration.
      await db.call('/rest/v1/famipay_kyc_cardholder_profiles?on_conflict=customer_id', {
        method: 'POST', service: true,
        body: { customer_id: req.user.id, identity_verification_id: verification.id, encrypted_profile: sealed.ciphertext, nonce: sealed.nonce, auth_tag: sealed.tag, key_version: 1, updated_at: new Date().toISOString() },
        extraHeaders: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      });
      res.status(200).set('Cache-Control', 'no-store').json({ saved: true });
    } catch (error) { next(error); }
  });
  const stack = app._router?.stack;
  if (!Array.isArray(stack)) throw new Error('Express router stack unavailable.');
  const index = stack.findIndex(layer => !layer.route && layer.handle?.toString().includes('Endpoint not found'));
  if (index < 0) throw new Error('API route insertion point unavailable.');
  app.use(router);
  const layer = stack.pop();
  stack.splice(index, 0, layer);
}

module.exports = { mountKycCardholderProfileRoutes, normalizeKycCardholderProfile, validateKycCardholderProfile, encryptProfile, decryptProfile, PROFILE_FIELDS };
