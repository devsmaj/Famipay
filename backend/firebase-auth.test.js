"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { authenticateFirebase, mintSupabaseToken } = require("./platform/firebase-auth");

const customerId = "00000000-0000-4000-8000-000000000123";
const env = { SUPABASE_JWT_SECRET: "unit-test-secret-with-at-least-thirty-two-bytes" };

test("Firebase identity provisions a separate Supabase customer and signs a mapped JWT", async () => {
  const calls = [];
  const db = {
    rows: async (table, query, token, service) => {
      calls.push({ kind: "rows", table, query, service });
      if (table === "firebase_identities") return [];
      if (table === "profiles") return [{ id: customerId, role: "customer", active: true, onboarding_complete: false }];
      throw new Error("Unexpected table " + table);
    },
    call: async (path, options) => {
      calls.push({ kind: "call", path, options });
      if (path === "/auth/v1/admin/users") return { id: customerId };
      return null;
    },
  };
  const result = await authenticateFirebase("firebase-token", {
    env, db,
    verify: async token => {
      assert.equal(token, "firebase-token");
      return { uid: "firebase-user-123", email: "verified@example.com", email_verified: true, name: "Verified User" };
    },
  });
  assert.equal(result.firebaseUid, "firebase-user-123");
  assert.equal(result.profile.id, customerId);
  assert.equal(result.profile.email_verified, true);
  assert.equal(result.supabaseToken.split(".").length, 3);
  const payload = JSON.parse(Buffer.from(result.supabaseToken.split(".")[1], "base64url").toString("utf8"));
  assert.equal(payload.sub, customerId);
  assert.equal(payload.aud, "authenticated");
  assert.equal(payload.role, "authenticated");
  assert.equal(calls.filter(call => call.path === "/auth/v1/admin/users").length, 1);
  assert(calls.some(call => call.table === "firebase_identities"));
});

test("unverified Firebase accounts cannot provision a FAMIPAY customer", async () => {
  let writes = 0;
  const db = {
    rows: async () => [],
    call: async () => { writes++; return { id: customerId }; },
  };
  await assert.rejects(
    authenticateFirebase("firebase-token", {
      env, db,
      verify: async () => ({ uid: "unverified-user", email: "unverified@example.com", email_verified: false }),
    }),
    error => error.status === 403,
  );
  assert.equal(writes, 0);
});

test("existing Firebase mapping reuses the same customer UUID", async () => {
  const db = {
    rows: async table => table === "firebase_identities"
      ? [{ customer_id: customerId }]
      : [{ id: customerId, role: "customer", active: true }],
    call: async () => { throw new Error("Existing identity must not provision again."); },
  };
  const result = await authenticateFirebase("firebase-token", {
    env, db, verify: async () => ({ uid: "existing-firebase-user", phone_number: "+23566123456" }),
  });
  assert.equal(result.profile.id, customerId);
  assert.equal(result.profile.phone_verified, true);
});

test("minted customer token signature is valid and missing secret fails closed", () => {
  const token = mintSupabaseToken(customerId, env);
  const [header, payload, signature] = token.split(".");
  const input = header + "." + payload;
  const expected = crypto.createHmac("sha256", env.SUPABASE_JWT_SECRET).update(input).digest("base64url");
  assert.equal(signature, expected);
  assert.equal(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).sub, customerId);
  assert.throws(() => mintSupabaseToken(customerId, {}), error => error.status === 503);
});
