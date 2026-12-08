const test = require('node:test');
const assert = require('node:assert/strict');
async function fixture(permission = 'granted') {
    const {installPush} = await import('../src/push.mjs');
    const calls = [], listeners = {}, events = {};
    const window = {
        Famina: {user: {id: 'customer'}, api: async (...args) => calls.push(['api', ...args]), client: {auth: {signOut: async () => calls.push(['signOut'])}}},
        location: {assign: value => calls.push(['navigate', value])},
        document: {addEventListener() {}},
        addEventListener: (name, callback) => events[name] = callback,
        dispatchEvent() {}, Event: class {}, CustomEvent: class {},
    };
    const messaging = {
        createChannel: async value => calls.push(['channel', value]),
        addListener: async (name, callback) => listeners[name] = callback,
        checkPermissions: async () => ({receive: permission}),
        requestPermissions: async () => { calls.push(['permission']); return {receive: permission}; },
        getToken: async () => {calls.push(['getToken']); return {token: 'device-token'};},
        deleteToken: async () => calls.push(['deleteToken']),
    };
    await installPush(window, messaging);
    await new Promise(resolve => setImmediate(resolve));
    return {window, calls, listeners, events};
}
test('notification permission denial does not retrieve or register a token', async () => {
    const {calls} = await fixture('denied');
    assert.equal(calls.some(call => call[0] === 'getToken' || call[0] === 'api'), false);
});
test('Android registers tokens under the authenticated account and removes them before sign out', async () => {
    const {window, calls, listeners} = await fixture();
    assert.deepEqual(calls.find(call => call[0] === 'api').slice(1), ['/notifications/devices', {method:'POST', body:{token:'device-token', platform:'android', locale:'en'}, background:true}]);
    await listeners.tokenReceived({token:'refreshed-token'});
    await window.Famina.client.auth.signOut();
    const remove = calls.findIndex(call => call[0] === 'api' && call[2].method === 'DELETE');
    assert(remove >= 0);
    assert(remove < calls.findIndex(call => call[0] === 'signOut'));
    assert(calls.some(call => call[0] === 'deleteToken'));
});
test('notification taps cannot open a remote or untrusted destination', async () => {
    const {calls, listeners} = await fixture();
    listeners.notificationActionPerformed({notification:{data:{url:'https://evil.invalid'}}});
    assert.deepEqual(calls.find(call => call[0] === 'navigate'), ['navigate','famipay-app.html#notifications']);
});
test('foreground notifications display event-specific title and body', async () => {
    const {window, listeners} = await fixture();
    const shown = [];
    window.Famina.notify = (message, kind) => shown.push({message, kind});
    listeners.notificationReceived({notification:{title:'Money received', body:'You received 5000 XAF.'}});
    assert.deepEqual(shown, [{message:'Money received: You received 5000 XAF.', kind:'info'}]);
});
test('foreground notifications prefer exact FCM data when the native notification shell is generic', async () => {
    const {window, listeners} = await fixture();
    const shown = [];
    window.Famina.notify = (message, kind) => shown.push({message, kind});
    listeners.notificationReceived({
        notification:{title:'Transaction update',body:'You have a new message.'},
        data:{title:'Transfer successful',body:'Your test transfer of 1000 XAF to Issa Abdou MAHAMAT succeeded. Reference: fp_aac09a02856c468aab9ee4848e915549.'},
    });
    assert.deepEqual(shown, [{message:'Transfer successful: Your test transfer of 1000 XAF to Issa Abdou MAHAMAT succeeded. Reference: fp_aac09a02856c468aab9ee4848e915549.',kind:'info'}]);
});
test('signed-out devices do not request notification tokens', async () => {
    const {window, calls} = await fixture();
    window.Famina.user = null;
    calls.length = 0;
    assert.equal(await window.FaminaPushNotifications.enable(), null);
    assert.deepEqual(calls, []);
});
test('the first foreground push refreshes an initially empty notification center and cleans up on sign-out', async () => {
    const fs = require('node:fs'), vm = require('node:vm');
    const source = fs.readFileSync(require('node:path').resolve(__dirname, '../../assets/js/platform.js'), 'utf8');
    const start = source.indexOf('  F.subscribe = async');
    const end = source.indexOf('    return stop;', start) + '    return stop;'.length;
    let rows = [], received = [], requests = 0;
    const listeners = {};
    const F = {user:{id:'customer'},ready:Promise.resolve(),client:{},api:async()=>{requests++;return rows;}};
    const window = {addEventListener:(key,fn)=>listeners[key]=fn,removeEventListener:key=>delete listeners[key]};
    vm.runInNewContext(source.slice(start,end)+'\n};', {F,window,console,setTimeout:()=>1,clearTimeout(){}});
    const stop = await F.subscribe('notifications',null,event=>received.push(event));
    rows = [{id:'new-notification'}];
    listeners['famina-notifications-updated']();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(requests,2);assert.equal(received[0].new.id,'new-notification');
    stop();assert.equal(listeners['famina-notifications-updated'],undefined);
});
