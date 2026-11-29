const test = require('node:test');
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');

async function fixture(initial = null) {
    const {createSecureAuthStorage} = await import('../src/secure-auth-storage.mjs');
    const values = new Map(initial === null ? [] : [['sb-project-auth-token', initial]]);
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
    return {storage: createSecureAuthStorage(runtime, legacy), calls, values, secureValues, runtime};
}

test('legacy Supabase sessions migrate only after secure storage succeeds', async () => {
    const {storage, calls, values, secureValues} = await fixture('legacy-session');
    assert.equal(await storage.getItem('sb-project-auth-token'), 'legacy-session');
    assert.equal(secureValues.get('sb-project-auth-token'), 'legacy-session');
    assert.equal(values.has('sb-project-auth-token'), false);
    assert.deepEqual(calls.map(call => call[0]), ['secure-get', 'legacy-get', 'secure-set', 'legacy-remove']);
});

test('native auth storage prefers encrypted session values and clears legacy copies', async () => {
    const {storage, calls, secureValues} = await fixture();
    secureValues.set('sb-project-auth-token', 'encrypted-session');
    assert.equal(await storage.getItem('sb-project-auth-token'), 'encrypted-session');
    assert.deepEqual(calls.map(call => call[0]), ['secure-get', 'legacy-remove']);
});

test('failed secure migration retains the old session and propagates the error', async () => {
    const {storage, values, runtime} = await fixture('legacy-session');
    runtime.setItem = async () => { throw new Error('keystore unavailable'); };
    await assert.rejects(storage.getItem('sb-project-auth-token'), /keystore unavailable/);
    assert.equal(values.get('sb-project-auth-token'), 'legacy-session');
});

test('set and remove operations update secure storage before clearing legacy copies', async () => {
    const {storage, calls, values, secureValues} = await fixture('old-session');
    await storage.setItem('sb-project-auth-token', 'new-session');
    assert.equal(secureValues.get('sb-project-auth-token'), 'new-session');
    assert.equal(values.has('sb-project-auth-token'), false);
    await storage.removeItem('sb-project-auth-token');
    assert.equal(secureValues.has('sb-project-auth-token'), false);
    assert.deepEqual(calls.map(call => call[0]), ['secure-set', 'legacy-remove', 'secure-remove', 'legacy-remove']);
});

test('auth storage rejects keys outside Supabase session tokens', async () => {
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
