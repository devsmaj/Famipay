const test = require('node:test');
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');

async function fixture() {
    const {createSecureAuthStorage} = await import('../src/secure-auth-storage.mjs');
    const values = new Map();
    const calls = [];
    const legacy = {
        getItem(key) { calls.push(['legacy-get', key]); return values.get(key) ?? null; },
        removeItem(key) { calls.push(['legacy-remove', key]); values.delete(key); },
    };
    const secureValues = new Map();
    const runtime = {
        async getItem({key}) { calls.push(['secure-get', key]); return {value: secureValues.get(key)}; },
        async setItem({key, value}) {
            calls.push(['secure-set', key, value]);
            secureValues.set(key, value);
        },
        async removeItem({key}) { calls.push(['secure-remove', key]); secureValues.delete(key); },
    };
    return {storage: createSecureAuthStorage(runtime), calls, values, secureValues, runtime};
}

test('native auth storage never falls back to local storage', async () => {
    const {storage, calls, values, secureValues} = await fixture();
    values.set('firebase:authUser:test:[DEFAULT]', 'legacy-session');
    assert.equal(await storage.getItem('firebase:authUser:test:[DEFAULT]'), null);
    assert.equal(secureValues.has('firebase:authUser:test:[DEFAULT]'), false);
    assert.deepEqual(calls.map(call => call[0]), ['secure-get']);
});

test('native auth storage reads encrypted session values only', async () => {
    const {storage, calls, secureValues} = await fixture();
    secureValues.set('firebase:authUser:test:[DEFAULT]', 'encrypted-session');
    assert.equal(await storage.getItem('firebase:authUser:test:[DEFAULT]'), 'encrypted-session');
    assert.deepEqual(calls.map(call => call[0]), ['secure-get']);
});

test('failed secure reads propagate the keystore error', async () => {
    const {storage, runtime} = await fixture();
    runtime.getItem = async () => { throw new Error('keystore unavailable'); };
    await assert.rejects(storage.getItem('firebase:authUser:test:[DEFAULT]'), /keystore unavailable/);
});

test('set and remove operations use secure storage only', async () => {
    const {storage, calls, values, secureValues} = await fixture();
    await storage.setItem('firebase:authUser:test:[DEFAULT]', 'new-session');
    assert.equal(secureValues.get('firebase:authUser:test:[DEFAULT]'), 'new-session');
    assert.equal(values.size, 0);
    await storage.removeItem('firebase:authUser:test:[DEFAULT]');
    assert.equal(secureValues.has('firebase:authUser:test:[DEFAULT]'), false);
    assert.deepEqual(calls.map(call => call[0]), ['secure-set', 'secure-remove']);
});

test('auth storage rejects keys outside Firebase and Supabase session tokens', async () => {
    const {storage, calls} = await fixture();
    await assert.rejects(storage.getItem('unrelated-secret'), /Unsupported secure storage key/);
    assert.deepEqual(calls, []);
});

test('Android camera and geolocation WebView permissions are restricted to the packaged origin', async () => {
    const source = await readFile(new URL('../android/app/src/main/java/com/famipay/app/TrustedWebChromeClient.java', `file://${__filename}`), 'utf8');
    assert.match(source, /"https"\.equals\(uri\.getScheme\(\)\)/);
    assert.match(source, /"localhost"\.equals\(uri\.getHost\(\)\)/);
    assert.match(source, /request\.deny\(\)/);
    assert.match(source, /callback\.invoke\(origin, false, false\)/);
});
