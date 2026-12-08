const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./platform/app');
const { ApiError } = require('./platform/supabase');

const id = '00000000-0000-4000-8000-000000000001';
const icons = ['original', 'christmas', 'new_year', 'ramadan', 'eid', 'chad_independence'].map(icon_key => ({
  icon_key, asset_path: `assets/seasonal-icons/${icon_key}.png`, asset_url: `assets/seasonal-icons/${icon_key}.png`, active: false,
}));

async function serverFor(db) {
  const server = createApp({ env: {}, db }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

test('public seasonal icon resolver is available without authentication', async () => {
  const db = { configured: true, rpc: async name => {
    assert.equal(name, 'famipay_seasonal_icon_current');
    return [{ icon_key: 'original', asset_path: 'assets/seasonal-icons/original.png', asset_url: 'assets/seasonal-icons/original.png' }];
  }, authenticate: async () => { throw new ApiError(401, 'Please sign in.'); } };
  const { server, base } = await serverFor(db);
  try {
    const response = await fetch(`${base}/api/app-icon/current`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).icon_key, 'original');
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('seasonal icon admin APIs enforce role, validate keys and call audited RPCs', async () => {
  const calls = [];
  const db = {
    configured: true,
    authenticate: async token => ({ id, role: token === 'admin' ? 'admin' : 'customer', active: true }),
    rows: async () => icons,
    rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === 'famipay_seasonal_icon_current') return [{ icon_key: 'original' }];
      return { icon_key: args.p_icon_key, active: name.endsWith('activate') };
    },
  };
  const { server, base } = await serverFor(db);
  const admin = { Authorization: 'Bearer admin', 'Content-Type': 'application/json' };
  const customer = { Authorization: 'Bearer customer', 'Content-Type': 'application/json' };
  try {
    assert.equal((await fetch(`${base}/api/admin/seasonal-icons`, { headers: customer })).status, 403);
    assert.equal((await fetch(`${base}/api/admin/seasonal-icons`, { headers: admin })).status, 200);
    assert.equal((await fetch(`${base}/api/admin/seasonal-icons/nope/activate`, { method: 'POST', headers: admin })).status, 400);
    assert.equal((await fetch(`${base}/api/admin/seasonal-icons/christmas/activate`, { method: 'POST', headers: admin })).status, 200);
    const invalid = await fetch(`${base}/api/admin/seasonal-icons/christmas/schedule`, { method: 'POST', headers: admin, body: JSON.stringify({ starts_at: '2026-12-20T12:00', ends_at: '2026-12-19T12:00' }) });
    assert.equal(invalid.status, 400);
    const scheduled = await fetch(`${base}/api/admin/seasonal-icons/christmas/schedule`, { method: 'POST', headers: admin, body: JSON.stringify({ starts_at: '2099-12-20T12:00', ends_at: '2099-12-25T12:00' }) });
    assert.equal(scheduled.status, 200);
    assert.equal((await fetch(`${base}/api/admin/seasonal-icons/christmas/reset`, { method: 'POST', headers: admin })).status, 200);
    assert.deepEqual(calls.map(call => call.name), [
      'famipay_seasonal_icon_current', 'famipay_seasonal_icon_activate',
      'famipay_seasonal_icon_schedule', 'famipay_seasonal_icon_reset',
    ]);
    assert.equal(calls[2].args.p_starts_at, '2099-12-20T11:00:00.000Z');
  } finally { await new Promise(resolve => server.close(resolve)); }
});
