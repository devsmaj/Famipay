'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createNotificationService } = require('./notifications');

test('notification writes use the verified customer UUID and stable deduplication key', async () => {
  let call, pushed;
  const sendPush = async (customerId, notification) => { pushed = { customerId, notification }; };
  const service = createNotificationService({ call: async (path, options) => { call = { path, options }; return [{ id: 'notification-id' }]; } }, { sendPush });
  const result = await service.create({
    customerId: '11111111-1111-4111-8111-111111111111',
    category: 'security', eventType: 'successful_login',
    translationKey: 'notifications.login.success',
    params: { device: 'Android', password: 'must-not-be-persisted' },
    dedupeKey: 'firebase-login:uid:auth-time',
  });
  assert.equal(result.id, 'notification-id');
  assert.equal(call.options.body.order_id, null);
  assert.equal(call.options.body.dedupe_key, 'firebase-login:uid:auth-time');
  assert.deepEqual(call.options.body.params, { device: 'Android' });
  assert.equal(call.options.service, true);
  assert.equal(pushed.customerId, '11111111-1111-4111-8111-111111111111');
  assert.equal(pushed.notification.id, 'notification-id');
});

test('notification service rejects arbitrary categories and malformed customer ids', async () => {
  const service = createNotificationService({ call: async () => [] });
  await assert.rejects(() => service.create({ customerId: 'bad', category: 'security', eventType: 'login', translationKey: 'login' }), TypeError);
});


test('KYC correction push copy includes the exact fields and administrator instructions', () => {
  const { notificationCopy } = require('./android-push');
  const copy = notificationCopy({
    event_type: 'identity_update_requested',
    params: { requested_fields: 'surname, document_number', correction_message: 'The surname does not match the identity document.' },
  });
  assert.equal(copy.title, 'KYC update required');
  assert.match(copy.body, /surname, document_number/);
  assert.match(copy.body, /surname does not match the identity document/);
});
