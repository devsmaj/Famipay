'use strict';
const { initFirebaseAdmin } = require('./firebase-auth');
const { getMessaging } = require('firebase-admin/messaging');

// Only generic text reaches the lock screen; account details stay behind authentication.
function createAndroidPush(db, { env = process.env, messaging } = {}) {
  return async customerId => {
    if (!messaging && !initFirebaseAdmin(env)) return;
    const sender = messaging || getMessaging();
    const devices = await db.call(`/rest/v1/notification_devices?customer_id=eq.${customerId}&platform=eq.android&select=fcm_token`, { service: true });
    for (let offset = 0; offset < (devices || []).length; offset += 500) {
      const tokens = devices.slice(offset, offset + 500).map(device => device.fcm_token);
      const result = await sender.sendEachForMulticast({
        tokens,
        data: { screen: 'notifications' },
        android: {
          priority: 'high',
          notification: {
            title: 'FAMIPAY', bodyLocKey: 'fp_notification_body',
            icon: 'ic_stat_famipay', color: '#00785C', channelId: 'famipay_updates',
            visibility: 'private', defaultSound: true,
          },
        },
      });
      for (const [index, response] of result.responses.entries()) {
        if (['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(response.error?.code)) {
          await db.call(`/rest/v1/notification_devices?customer_id=eq.${customerId}&fcm_token=eq.${encodeURIComponent(tokens[index])}`, { method: 'DELETE', service: true });
        }
      }
    }
  };
}
module.exports = { createAndroidPush };
