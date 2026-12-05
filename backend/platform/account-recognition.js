'use strict';
const { ApiError } = require('./supabase');
const mobile = Object.freeze({ kind: 'mobile_money', localDigits: 8, internationalDigits: 11, country: 'TD', currency: 'XAF' });
const registry = new Map([['AIRTEL', mobile], ['MOOV', mobile]]);
function normalizeAccount(code, input, rules = registry) {
  const rule = rules.get(code);
  if (!rule) throw new ApiError(422, 'Institution account format is not configured.');
  if (typeof input !== 'string' || input.length > 100) throw new ApiError(400, 'Invalid account number.');
  let value = input.trim().replace(/[\s-]/g, '');
  if (rule.kind === 'mobile_money') {
    if (/^\d{8}$/.test(value)) value = '235' + value;
    else if (/^\+235\d{8}$/.test(value)) value = value.slice(1);
    else if (/^00235\d{8}$/.test(value)) value = value.slice(2);
    if (!/^235\d{8}$/.test(value)) throw new ApiError(400, 'Enter a complete Chad mobile number.');
  } else {
    if (!Array.isArray(rule.lengths) || !rule.lengths.includes(value.length) || !(rule.pattern instanceof RegExp) || rule.pattern.global || rule.pattern.sticky || !rule.pattern.test(value) || (rule.checksum && !rule.checksum(value))) throw new ApiError(400, 'Invalid institution account number.');
  }
  return value;
}
async function verifyAccount(code, input, { rules = registry, providers = new Map() } = {}) {
  const account = normalizeAccount(code, input, rules);
  const lookup = providers.get(code);
  if (typeof lookup !== 'function') throw new ApiError(503, 'Institution account verification is unavailable.');
  const result = await lookup(account);
  if (!result || result.verified !== true || result.account !== account || result.institution !== code || typeof result.name !== 'string' || !result.name.trim()) throw new ApiError(422, 'Recipient account could not be verified.');
  return { institution: code, account, name: result.name.trim(), verified: true };
}
module.exports = { normalizeAccount, verifyAccount };
