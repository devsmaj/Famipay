'use strict';
const { randomUUID } = require('node:crypto');
const { createAndroidPush } = require('./android-push');

const CATEGORIES = new Set(['security','account','transaction','support','system']);
const EVENT = /^[a-z][a-z0-9_]{1,79}$/;
const SAFE_KEY = /^[a-zA-Z0-9_.-]{1,100}$/;

function createNotificationService(db, options = {}) {
  const sendPush = options.sendPush || createAndroidPush(db, options);
  async function create({ customerId, category, eventType, translationKey, params = {}, relatedReference = null, dedupeKey }) {
    if (typeof customerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(customerId)) throw new TypeError('Invalid customer UUID');
    if (!CATEGORIES.has(category) || !EVENT.test(eventType) || !SAFE_KEY.test(translationKey)) throw new TypeError('Invalid notification event');
    if (!params || typeof params !== 'object' || Array.isArray(params)) throw new TypeError('Invalid notification parameters');
    const safeParams = {};
    for (const [key, value] of Object.entries(params).slice(0, 12)) {
      if (/password|secret|token|pin|credential/i.test(key)) continue;
      if (!SAFE_KEY.test(key) || !['string','number','boolean'].includes(typeof value)) continue;
      if (typeof value === 'string' && value.length > (key === 'correction_message' ? 1000 : key === 'requested_fields' ? 500 : 120)) continue;
      if (typeof value === 'number' && !Number.isFinite(value)) continue;
      safeParams[key] = value;
    }
    const key = typeof dedupeKey === 'string' && dedupeKey.length <= 180 ? dedupeKey : randomUUID();
    const rows = await db.call('/rest/v1/notifications?on_conflict=dedupe_key', {
      method: 'POST', service: true,
      body: {
        user_id: customerId, order_id: null, category, event_type: eventType,
        translation_key: translationKey, params: safeParams,
        related_reference: typeof relatedReference === 'string' ? relatedReference.slice(0, 120) : null,
        dedupe_key: key, message: translationKey,
      },
      extraHeaders: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    });
    const notification = Array.isArray(rows) ? rows[0] || null : null;
    if (notification) {
      // Delivery must never roll back an account/payment operation or duplicate a deduped event.
      try { await sendPush(customerId, notification); }
      catch { console.warn('FAMIPAY Android notification delivery failed.'); }
    }
    return notification;
  }
  return { create };
}

module.exports = { createNotificationService };
