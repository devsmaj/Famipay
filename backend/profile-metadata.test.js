"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createApp } = require("./platform/app");

async function withServer(fn) {
  const writes = [];
  const metadata = { nickname: "Before" };
  const db = {
    configured: true,
    url: "https://database.example",
    key: "public-test-key",
    authenticate: async token => {
      if (token !== "test-session") throw Object.assign(new Error("Unauthorized"), { status: 401 });
      return { id: "00000000-0000-4000-8000-000000000001", role: "customer", active: true, name: "Test User", email: "test@example.com" };
    },
    rows: async (table, query) => {
      assert.equal(table, "famipay_user_settings");
      assert.match(query, /user_id=eq\./);
      return [{ profile_metadata: { ...metadata } }];
    },
    call: async (path, options) => { writes.push({ path, options }); return null; },
    rpc: async () => null,
  };
  const app = createApp({
    env: { FRONTEND_ORIGINS: "https://test.example", SUPABASE_URL: db.url, SUPABASE_ANON_KEY: db.key },
    db,
  });
  const server = await new Promise(resolve => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    await fn({ base, writes, metadata });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test("Firebase-exchanged customer token can read a no-store account session", async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(base + "/api/auth/session", { headers: { Authorization: "Bearer test-session" } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { access_token: "test-session", expires_in: 240 });
  });
});

test("account profile returns persisted metadata alongside the customer profile", async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(base + "/api/auth/me", { headers: { Authorization: "Bearer test-session" } });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.user.id, "00000000-0000-4000-8000-000000000001");
    assert.deepEqual(body.user.user_metadata, { nickname: "Before" });
  });
});

test("profile metadata is merged and stored for the authenticated customer", async () => {
  await withServer(async ({ base, writes }) => {
    const response = await fetch(base + "/api/profile/metadata", {
      method: "PATCH",
      headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: { nickname: "After", address_area: "N'Djamena" } }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.user_metadata.nickname, "After");
    assert.equal(body.user_metadata.address_area, "N'Djamena");
    const profileWrites = writes.filter(write => write.path.startsWith("/rest/v1/famipay_user_settings?"));
    assert.equal(profileWrites.length, 1);
    assert.equal(profileWrites[0].path, "/rest/v1/famipay_user_settings?on_conflict=user_id");
    assert.equal(profileWrites[0].options.body.user_id, "00000000-0000-4000-8000-000000000001");
    assert.deepEqual(profileWrites[0].options.body.profile_metadata, { nickname: "After", address_area: "N'Djamena" });
    assert.equal(profileWrites[0].options.token, "test-session");
  });
});

test("card appearance metadata is validated and persisted for the authenticated customer", async () => {
  await withServer(async ({ base, writes }) => {
    const response = await fetch(base + "/api/profile/metadata", {
      method: "PATCH",
      headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: { famipay_card_appearance: { version: 1, design: "custom", color: "#ABCDEF" } } }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.user_metadata.famipay_card_appearance, { version: 1, design: "custom", color: "#abcdef" });
    assert.deepEqual(writes[0].options.body.profile_metadata.famipay_card_appearance, { version: 1, design: "custom", color: "#abcdef" });
  });
});

test("invalid card appearance metadata is rejected without a database write", async () => {
  await withServer(async ({ base, writes }) => {
    const response = await fetch(base + "/api/profile/metadata", {
      method: "PATCH",
      headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: { famipay_card_appearance: { version: 1, design: "admin", color: "#ffffff" } } }),
    });
    assert.equal(response.status, 400);
    assert.equal(writes.length, 0);
  });
});

test("profile metadata accepts address landmarks and valid ISO birth dates", async () => {
  await withServer(async ({ base, writes }) => {
    const response = await fetch(base + "/api/profile/metadata", {
      method: "PATCH",
      headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: {
        address_landmark: "Near the central market",
        address_province: "N'Djamena",
        date_of_birth: "2003-01-31",
      } }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.user_metadata.address_landmark, "Near the central market");
    assert.equal(body.user_metadata.address_province, "N'Djamena");
    assert.equal(body.user_metadata.date_of_birth, "2003-01-31");
    assert.equal(writes.filter(write => write.path.startsWith("/rest/v1/famipay_user_settings?")).length, 1);
  });
});

test("profile metadata rejects impossible calendar dates", async () => {
  await withServer(async ({ base, writes }) => {
    const response = await fetch(base + "/api/profile/metadata", {
      method: "PATCH",
      headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: { date_of_birth: "2003-02-30" } }),
    });
    assert.equal(response.status, 400);
    assert.equal(writes.length, 0);
  });
});

test("profile metadata rejects privilege fields and non-FAMIPAY avatar URLs", async () => {
  await withServer(async ({ base, writes }) => {
    const request = metadata => fetch(base + "/api/profile/metadata", {
      method: "PATCH",
      headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" },
      body: JSON.stringify({ metadata }),
    });
    assert.equal((await request({ role: "admin" })).status, 400);
    assert.equal((await request({ avatar_url: "https://attacker.example/avatar.jpg" })).status, 400);
    assert.equal(writes.length, 0);
  });
});

test("profile metadata requires authentication", async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(base + "/api/profile/metadata", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: { nickname: "No auth" } }),
    });
    assert.equal(response.status, 401);
  });
});

test("profile metadata accepts and persists a FAMIPAY avatar storage URL", async () => {
  await withServer(async ({ base, writes }) => {
    const avatarUrl = "https://database.example/storage/v1/object/public/avatars/00000000-0000-4000-8000-000000000001/profile.jpg";
    const response = await fetch(base + "/api/profile/metadata", {
      method: "PATCH",
      headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: { avatar_url: avatarUrl } }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.user_metadata.avatar_url, avatarUrl);
    const profileWrites = writes.filter(write => write.path.startsWith("/rest/v1/famipay_user_settings?"));
    assert.equal(profileWrites.length, 1);
    assert.equal(profileWrites[0].options.body.profile_metadata.avatar_url, avatarUrl);
  });
});


test("profile photos accept up to 50 MB and report validation at the top of the screen", () => {
  const source = fs.readFileSync(path.join(__dirname, "../assets/js/famipay-app.js"), "utf8");
  assert.match(source, /file\.size>50\*1024\*1024/);
  assert.match(source, /image under 50 MB/);
  assert.match(source, /window\.FaminaNotifications\?\.show/);
  assert.match(source, /photo\.onerror=/);
});

test("profile field and address saves use the shared top notification instead of an inline success card", () => {
  const source = fs.readFileSync(path.join(__dirname, "../assets/js/famipay-app.js"), "utf8");
  assert.match(source, /window\.FaminaNotifications\.show\(translateText\(message\),type\)/);
  assert.match(source, /privateToast\('Changes saved to your FAMIPAY account\.'\)/);
  assert.match(source, /privateToast\(error\?\.message\|\|'Could not save changes\.',true\)/);
});

test("per-card appearances validate Chad designs and remain isolated by card ID", async () => {
  await withServer(async ({ base, writes }) => {
    const visaId = "00000000-0000-4000-8000-000000000101";
    const mastercardId = "00000000-0000-4000-8000-000000000102";
    const appearances = { version: 1, cards: {
      [visaId]: { version: 1, design: "ennedi", color: "#183d32" },
      [mastercardId]: { version: 1, design: "sapphire", color: "#182b78" },
    } };
    const response = await fetch(base + "/api/profile/metadata", {
      method: "PATCH",
      headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: { famipay_card_appearances: appearances } }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.user_metadata.famipay_card_appearances, appearances);
    assert.deepEqual(writes[0].options.body.profile_metadata.famipay_card_appearances, appearances);
  });
});

test("per-card appearance metadata rejects malformed card IDs and unsupported designs", async () => {
  await withServer(async ({ base, writes }) => {
    const response = await fetch(base + "/api/profile/metadata", {
      method: "PATCH",
      headers: { Authorization: "Bearer test-session", "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: { famipay_card_appearances: { version: 1, cards: {
        "not-a-card-id": { version: 1, design: "admin", color: "#ffffff" },
      } } } }),
    });
    assert.equal(response.status, 400);
    assert.equal(writes.length, 0);
  });
});
