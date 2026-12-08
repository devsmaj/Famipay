const test = require('node:test');
const assert = require('node:assert/strict');
const {createAndroidPush, notificationCopy} = require('./android-push');
const {createNotificationService} = require('./notifications');
const customerId = '11111111-1111-4111-8111-111111111111';
test('Android push uses event-specific text, metadata, the official icon and account-scoped tokens', async () => {
    const calls = [], messages = [];
    const db = {call: async (path, options) => {calls.push({path, options});return [{fcm_token:'old'}, {fcm_token:'valid'}];}};
    const messaging = {sendEachForMulticast: async message => {messages.push(message);return {responses:[{error:{code:'messaging/registration-token-not-registered'}},{success:true}]};}};
    await createAndroidPush(db, {messaging})(customerId, {id:'notification-id', event_type:'card_frozen', params:{amount:1200,currency:'XAF'}, related_reference:'card-id'});
    assert.match(calls[0].path, new RegExp('customer_id=eq.'+customerId));
    assert.match(calls[0].path, /platform=eq.android/);
    assert.deepEqual(messages[0].tokens, ['old','valid']);
    assert.equal(messages[0].android.notification.icon, 'ic_stat_famipay');
    assert.equal(messages[0].android.notification.title, 'Virtual card frozen');
    assert.match(messages[0].android.notification.body, /frozen/);
    assert.equal(messages[0].data.event_type, 'card_frozen');
    assert.equal(messages[0].data.notification_id, 'notification-id');
    assert.equal(messages[0].android.notification.visibility, 'private');
    assert.match(calls[1].path, /customer_id=eq.*&fcm_token=eq.old/);
    assert.equal(calls[1].options.method, 'DELETE');
});
test('notification copy covers received money and falls back safely', () => {
    const copy = notificationCopy({event_type:'transfer_received', params:{amount:5000, currency:'XAF'}});
    assert.equal(copy.title, 'Money received');
    assert.match(copy.body, /5000 XAF/);
    assert.equal(notificationCopy({event_type:'unknown_event'}).title, 'FAMIPAY account update');
});
test('transfer pushes contain the same actionable amount, counterparty and reference as the transaction message', () => {
    const sent = notificationCopy({event_type:'transfer_sent', params:{amount:1000,currency:'XAF',counterparty_name:'Issa Abdou MAHAMAT',reference:'fp_aac09a02856c468aab9ee4848e915549'}});
    assert.equal(sent.title, 'Transfer successful');
    assert.equal(sent.body, 'Your test transfer of 1000 XAF to Issa Abdou MAHAMAT succeeded. Reference: fp_aac09a02856c468aab9ee4848e915549.');
    const received = notificationCopy({event_type:'transfer_received', params:{amount:1000,currency:'XAF',counterparty_name:'Awa Saleh',reference:'fp_0123456789abcdef'}});
    assert.equal(received.body, 'You received 1000 XAF from Awa Saleh. Reference: fp_0123456789abcdef.');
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


test('KYC correction push copy is localized for English, French and Arabic customers', () => {
    const notification = {event_type:'identity_update_requested',params:{requested_fields:'surname, document_number',correction_message:'Please use the exact name shown on your passport.'}};
    const en = notificationCopy(notification, 'en');
    const fr = notificationCopy(notification, 'fr');
    const ar = notificationCopy(notification, 'ar');
    assert.equal(en.title, 'KYC update required');
    assert.match(en.body, /Correct: surname, document number/);
    assert.equal(fr.title, 'Mise à jour KYC requise');
    assert.match(fr.body, /nom de famille, numéro du document/);
    assert.match(fr.body, /Please use the exact name/);
    assert.equal(ar.title, 'تحديث بيانات التحقق مطلوب');
    assert.match(ar.body, /اسم العائلة، رقم الوثيقة/);
});

test('Android KYC push is grouped by the saved language of each device', async () => {
    const messages=[];
    const db={call:async()=>[{fcm_token:'en-token',locale:'en'},{fcm_token:'fr-token',locale:'fr'},{fcm_token:'ar-token',locale:'ar'}]};
    const messaging={sendEachForMulticast:async message=>{messages.push(message);return {responses:message.tokens.map(()=>({success:true}))};}};
    await createAndroidPush(db,{messaging})(customerId,{id:'n',event_type:'identity_update_requested',params:{requested_fields:'surname',correction_message:'Correct the name.'}});
    assert.equal(messages.length,3);
    assert.equal(messages.find(x=>x.tokens[0]==='en-token').android.notification.title,'KYC update required');
    assert.equal(messages.find(x=>x.tokens[0]==='fr-token').android.notification.title,'Mise à jour KYC requise');
    assert.equal(messages.find(x=>x.tokens[0]==='ar-token').android.notification.title,'تحديث بيانات التحقق مطلوب');
});
