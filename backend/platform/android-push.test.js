const test = require('node:test');
const assert = require('node:assert/strict');
const {createAndroidPush} = require('./android-push');
const {createNotificationService} = require('./notifications');
const customerId = '11111111-1111-4111-8111-111111111111';
test('Android push uses the official icon, localized generic text and account-scoped tokens', async () => {
    const calls = [], messages = [];
    const db = {call: async (path, options) => {calls.push({path, options});return [{fcm_token:'old'}, {fcm_token:'valid'}];}};
    const messaging = {sendEachForMulticast: async message => {messages.push(message);return {responses:[{error:{code:'messaging/registration-token-not-registered'}},{success:true}]};}};
    await createAndroidPush(db, {messaging})(customerId);
    assert.match(calls[0].path, new RegExp('customer_id=eq.'+customerId));
    assert.match(calls[0].path, /platform=eq.android/);
    assert.deepEqual(messages[0].tokens, ['old','valid']);
    assert.equal(messages[0].android.notification.icon, 'ic_stat_famipay');
    assert.equal(messages[0].android.notification.bodyLocKey, 'fp_notification_body');
    assert.equal(messages[0].android.notification.visibility, 'private');
    assert.match(calls[1].path, /customer_id=eq.*&fcm_token=eq.old/);
    assert.equal(calls[1].options.method, 'DELETE');
});
test('deduplicated notifications do not send twice and provider failures do not break account operations', async () => {
    let row = {id:'notification'}, attempts = 0;
    const service = createNotificationService({call:async()=>row?[row]:[]}, {sendPush:async()=>{attempts++;throw new Error('FCM offline');}});
    const event = {customerId,category:'security',eventType:'successful_login',translationKey:'notifications.login.success'};
    assert.deepEqual(await service.create(event), row);
    row = null;
    assert.equal(await service.create(event), null);
    assert.equal(attempts, 1);
});
