'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../assets/js/firebase-auth-observer.js'), 'utf8');

function boot() {
    let observer;
    const warnings = [];
    const callbacks = [];
    const window = { console: { warn: (...args) => warnings.push(args) } };
    vm.runInNewContext(source, { window, Promise });
    const auth = {
        onIdTokenChanged(callback) { observer = callback; return () => {}; },
    };
    const unsubscribe = window.FaminaFirebaseAuthObserver.subscribe(auth, (...args) => callbacks.push(args));
    return { observer, callbacks, warnings, unsubscribe };
}

test('Firebase ID-token refresh failures are caught and do not become unhandled rejections', async () => {
    const state = boot();
    let unhandled;
    const capture = reason => { unhandled = reason; };
    process.on('unhandledRejection', capture);
    try {
        state.observer({ uid: 'firebase-user', getIdToken: async () => { throw new Error('temporary network failure'); } });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(unhandled, undefined);
        assert.equal(state.callbacks.length, 0);
        assert.equal(state.warnings.length, 1);
        assert.match(state.warnings[0][0], /could not refresh the Firebase ID token/i);
    } finally {
        process.off('unhandledRejection', capture);
    }
});

test('Firebase ID-token success notifies the auth listener with the UID and token', async () => {
    const state = boot();
    state.observer({ uid: 'firebase-user', getIdToken: async () => 'firebase-id-token' });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(state.callbacks.length, 1);
    assert.equal(state.callbacks[0][0], 'SIGNED_IN');
    assert.equal(state.callbacks[0][1].user.uid, 'firebase-user');
    assert.equal(state.callbacks[0][1].access_token, 'firebase-id-token');
    assert.equal(state.warnings.length, 0);
});

test('Firebase sign-out is forwarded immediately without requesting a token', () => {
    const state = boot();
    state.observer(null);
    assert.deepEqual(state.callbacks, [['SIGNED_OUT', null]]);
    assert.equal(state.warnings.length, 0);
});
