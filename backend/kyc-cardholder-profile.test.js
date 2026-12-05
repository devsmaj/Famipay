'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { validateKycCardholderProfile, normalizeKycCardholderProfile, encryptProfile, decryptProfile } = require('./platform/kyc-cardholder-profile');

const env = { FAMIPAY_KYC_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64') };
const profile = {
  surname: 'Ngarmadji', given_names: 'Amina Zara', date_of_birth: '1995-04-18',
  sex: 'female', nationality: 'TD', country_of_residence: 'TD',
  place_of_birth: 'N\'Djamena', document_type: 'td_national_id',
  document_number: 'TD-12345678', document_issuing_country: 'TD',
  document_expiry_date: '2030-06-30', residential_address: 'Quartier Centre',
  city: 'N\'Djamena', region: 'N\'Djamena', postal_code: '',
  email: 'AMINA@example.com', phone: '+235 66 12 34 56',
};

test('KYC profile validates, normalizes, and AES-GCM encrypts with authenticated integrity', () => {
  const normalized = validateKycCardholderProfile(profile, new Date('2026-12-02T12:00:00Z'));
  assert.equal(normalized.email, 'amina@example.com');
  assert.equal(normalized.phone, '+23566123456');
  assert.equal(normalized.postal_code, '');
  const sealed = encryptProfile(normalized, env);
  assert.equal(sealed.ciphertext.includes('Ngarmadji'), false);
  const opened = decryptProfile({ encrypted_profile: sealed.ciphertext, nonce: sealed.nonce, auth_tag: sealed.tag }, env);
  assert.deepEqual(opened, normalized);
  const tampered = { encrypted_profile: Buffer.from('tampered').toString('base64'), nonce: sealed.nonce, auth_tag: sealed.tag };
  assert.throws(() => decryptProfile(tampered, env), /could not be opened/);
});

test('KYC profile rejects impossible dates, expired identity and invalid country/phone', () => {
  assert.throws(() => validateKycCardholderProfile({ ...profile, date_of_birth: '1995-02-30' }), /valid date/);
  assert.throws(() => validateKycCardholderProfile({ ...profile, document_expiry_date: '2020-01-01' }), /must not be expired/);
  assert.throws(() => validateKycCardholderProfile({ ...profile, nationality: 'TCD' }), /valid .* code/);
  assert.equal(validateKycCardholderProfile({ ...profile, phone: '66123456' }).phone, '+23566123456');
  assert.equal(validateKycCardholderProfile({ ...profile, phone: '23566123456' }).phone, '+23566123456');
  assert.equal(validateKycCardholderProfile({ ...profile, country_of_residence: 'NG', phone: '09236974210' }).phone, '+2349236974210');
  assert.equal(validateKycCardholderProfile({ ...profile, country_of_residence: 'NG', phone: '9236974210' }).phone, '+2349236974210');
  assert.throws(() => validateKycCardholderProfile({ ...profile, phone: '123' }), /international phone/);
});

test('captured KYC form field names normalize to encrypted-profile API field names', () => {
  const fromScreen = {
    surname: 'Ngarmadji', given: 'Amina Zara', birth: '1995-04-18', sex: 'female',
    nationality: 'TD', residence_country: 'TD', place_birth: 'N\'Djamena',
    document_type: 'td_national_id', number: 'TD-12345678', issuer_country: 'TD',
    expiry: '2030-06-30', address: 'Quartier Centre', city: 'N\'Djamena',
    region: 'N\'Djamena', postal_code: '', email: 'AMINA@example.com', phone: '66123456',
  };
  const normalized = validateKycCardholderProfile(normalizeKycCardholderProfile({ profile: fromScreen }), new Date('2026-12-02T12:00:00Z'));
  assert.equal(normalized.given_names, 'Amina Zara');
  assert.equal(normalized.document_number, 'TD-12345678');
  assert.equal(normalized.residential_address, 'Quartier Centre');
  assert.equal(normalized.phone, '+23566123456');
});
