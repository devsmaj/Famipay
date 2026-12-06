const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { createApp } = require("./platform/app");
const { ApiError, createSupabase } = require("./platform/supabase");
const { roadRoute } = require("./platform/routing");
const { providers } = require("./platform/payments");
const { promisify } = require("node:util");
const crypto = require("node:crypto");
const scrypt = promisify(crypto.scrypt);
const id = "00000000-0000-4000-8000-000000000001";

test("Mobile Data catalog requires authentication and fails closed without an approved provider", async () => {
  const db = {
    configured: true,
    authenticate: async token => token === "valid"
      ? ({ id, role: "customer", onboarding_complete: true })
      : (() => { throw new ApiError(401, "Please sign in."); })(),
  };
  const server = createApp({ env: {}, db }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    const unauthenticated = await fetch(base + "/api/mobile-data/catalog?operator=airtel&category=Popular");
    assert.equal(unauthenticated.status, 401);
    const unsupported = await fetch(base + "/api/mobile-data/catalog?operator=other&category=Popular", {
      headers: { Authorization: "Bearer valid" },
    });
    assert.equal(unsupported.status, 400);
    const unconfigured = await fetch(base + "/api/mobile-data/catalog?operator=airtel&category=Daily", {
      headers: { Authorization: "Bearer valid" },
    });
    assert.equal(unconfigured.status, 503);
    assert.deepEqual(await unconfigured.json(), {
      code: "service_unavailable",
      message: "Mobile data bundle provider is not configured.",
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("app unlock requires an authenticated returning customer and verifies the existing six-digit PIN", async () => {
  const pepper = "test-only-pin-pepper-with-at-least-32-bytes";
  const pin = "123456";
  const salt = Buffer.alloc(16, 7);
  const hash = await scrypt(crypto.createHmac("sha256", pepper).update(pin).digest(), salt, 64, {
    N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024,
  });
  const db = {
    configured: true,
    authenticate: async token => token === "valid"
      ? ({ id, role: "customer", onboarding_complete: true })
      : (() => { throw new ApiError(401, "Please sign in."); })(),
    rpc: async name => {
      assert.equal(name, "famipay_pin_attempt");
      return { allowed: true, pin_hash: hash.toString("hex"), pin_salt: salt.toString("hex") };
    },
  };
  const server = createApp({ env: { FAMINA_PIN_PEPPER: pepper }, db }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    const unauthenticated = await fetch(base + "/api/security/app-unlock", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }),
    });
    assert.equal(unauthenticated.status, 401);
    const malformed = await fetch(base + "/api/security/app-unlock", {
      method: "POST", headers: { Authorization: "Bearer valid", "Content-Type": "application/json" }, body: JSON.stringify({ pin: "12345" }),
    });
    assert.equal(malformed.status, 400);
    const incorrect = await fetch(base + "/api/security/app-unlock", {
      method: "POST", headers: { Authorization: "Bearer valid", "Content-Type": "application/json" }, body: JSON.stringify({ pin: "654321" }),
    });
    assert.equal(incorrect.status, 403);
    const unlocked = await fetch(base + "/api/security/app-unlock", {
      method: "POST", headers: { Authorization: "Bearer valid", "Content-Type": "application/json" }, body: JSON.stringify({ pin }),
    });
    assert.equal(unlocked.status, 200);
    assert.deepEqual(await unlocked.json(), { ok: true });
    assert.equal(unlocked.headers.get("cache-control"), "no-store");
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("trusted frontend can preflight PATCH profile updates", async () => {
  const server = createApp({
    env: { FRONTEND_ORIGINS: "https://devsmaj.github.io" },
    db: { configured: true, authenticate: async () => ({ id, role: "customer" }) },
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    const response = await fetch(base + "/api/profile/metadata", {
      method: "OPTIONS",
      headers: {
        Origin: "https://devsmaj.github.io",
        "Access-Control-Request-Method": "PATCH",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "https://devsmaj.github.io");
    assert.match(response.headers.get("access-control-allow-methods") || "", /PATCH/);
    assert.match(response.headers.get("access-control-allow-headers") || "", /authorization/i);
    assert.match(response.headers.get("access-control-allow-headers") || "", /content-type/i);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Monerails webhook bypasses customer authentication but stays disabled without sandbox secrets", async () => {
  const db = {
    configured: false,
    authenticate: async () => {
      throw new ApiError(401, "Please sign in.");
    },
  };
  const server = createApp({ env: { MONERAILS_MODE: "disabled" }, db }).listen(
    0,
    "127.0.0.1",
  );
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/webhooks/monerails`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      },
    );
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      message: "Sandbox webhook is not configured.",
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("customers can review server-priced deposit quotes while provider authorization remains disabled", async () => {
  const paymentId = "10000000-0000-4000-8000-000000000091";
  const calls = [];
  const db = {
    configured: true,
    authenticate: async () => ({
      id, role: "customer", name: "Ada Customer", onboarding_complete: true,
    }),
    rpc: async (name, args) => {
      if (name === "famipay_identity_status") return "verified";
      calls.push({ name, args });
      if (name === "famipay_sandbox_create_intent") {
        return {
          id: paymentId, user_id: id, direction: args.p_direction,
          amount: args.p_amount, fee: args.p_fee, recipient: args.p_recipient,
          idempotency_key: args.p_idempotency_key, client_reference: "fp_" + "b".repeat(32),
          currency: "XAF", service: "mobile_money", environment: "test",
          status: "initiated",
        };
      }
      return {};
    },
  };
  const server = createApp({
    env: {
      SUPABASE_SERVICE_ROLE_KEY: "server-only",
      MONERAILS_DEPOSIT_FEE_BPS: "50",
    },
    db,
  }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = {
    "Content-Type": "application/json",
    Authorization: "Bearer valid",
    "Idempotency-Key": "30000000-0000-4000-8000-000000000091",
  };
  try {
    const config = await (await fetch(base + "/api/config")).json();
    assert.equal(config.paymentQuotesEnabled, true);
    assert.equal(config.payments.find(item => item.id === "moov_money").enabled, false);

    const response = await fetch(base + "/api/payments/moov_money", {
      method: "POST",
      headers,
      body: JSON.stringify({
        direction: "deposit", phone: "23500000001", amount: 1000,
      }),
    });
    assert.equal(response.status, 201);
    const quote = await response.json();
    assert.equal(quote.quote.fee, 0);
    assert.equal(quote.quote.wallet_credit, 1000);
    assert.equal(quote.provider_enabled, false);
    assert.equal(quote.sandbox, true);

    const authorization = await fetch(base + `/api/payments/${paymentId}/authorize`, {
      method: "POST",
      headers,
      body: JSON.stringify({ payment_pin: "123456" }),
    });
    assert.equal(authorization.status, 503);
    assert.deepEqual(calls.map(call => call.name), ["famipay_sandbox_create_intent"]);

    const withdrawal = await fetch(base + "/api/payments/moov_money", {
      method: "POST",
      headers: {
        ...headers,
        "Idempotency-Key": "30000000-0000-4000-8000-000000000092",
      },
      body: JSON.stringify({
        direction: "withdrawal", phone: "23500000001", amount: 1000,
      }),
    });
    assert.equal(withdrawal.status, 503);
    assert.deepEqual(calls.map(call => call.name), ["famipay_sandbox_create_intent"]);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("sandbox receive QR is genuine and internal transfers require PIN and return the committed receipt", async () => {
  const pepper = "internal-transfer-test-pepper-0123456789";
  const salt = Buffer.from("0123456789abcdef");
  const pin = "123456";
  const hash = await scrypt(
    crypto.createHmac("sha256", pepper).update(pin).digest(),
    salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
  );
  const receiverId = "00000000-0000-4000-8000-000000000002";
  const paymentId = "10000000-0000-4000-8000-000000000093";
  const calls = [];
  const payment = {
    id: paymentId, user_id: id, counterparty_user_id: receiverId,
    direction: "internal_transfer", service: "internal_transfer",
    recipient: "00000002", amount: 5000, fee: 0, currency: "XAF",
    status: "successful", client_reference: "fp_" + "c".repeat(32),
    environment: "test", created_at: new Date().toISOString(),
  };
  const receipt = {
    payment,
    sender: { name: "Ada Customer", account_number: "00000001" },
    recipient: { name: "Bea Receiver", account_number: "00000002" },
    sandbox: true,
  };
  const db = {
    configured: true,
    authenticate: async () => ({
      id, role: "customer", name: "Ada Customer", phone: "+23500000001",
      onboarding_complete: true,
    }),
    rpc: async (name, args) => {
      if (name === "famipay_identity_status") return "verified";
      calls.push({ name, args });
      if (name === "famipay_sandbox_lookup_recipient") return {
        user_id: receiverId, account_number: "00000002",
        account_holder_name: "Bea Receiver",
      };
      if (name === "famipay_pin_attempt") return {
        allowed: true, pin_hash: hash.toString("hex"), pin_salt: salt.toString("hex"),
      };
      if (name === "famipay_sandbox_wallet_balance") return {
        available: 12000, reserved: 0, currency: "XAF", sandbox: true,
      };
      if (name === "famipay_sandbox_internal_transfer") return {
        payment, sender_name: "Ada Customer", recipient_name: "Bea Receiver", sandbox: true,
      };
      if (name === "famipay_sandbox_transfer_receipt") return receipt;
      return null;
    },
  };
  const server = createApp({
    env: {
      SUPABASE_SERVICE_ROLE_KEY: "server-only",
      FAMINA_PIN_PEPPER: pepper,
      FAMIPAY_SANDBOX_TRANSFERS: "true",
    },
    db,
  }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = {
    "Content-Type": "application/json",
    Authorization: "Bearer valid",
    "Idempotency-Key": "30000000-0000-4000-8000-000000000093",
  };
  try {
    const config = await (await fetch(base + "/api/config")).json();
    assert.equal(config.sandboxWalletTransfersEnabled, true);

    const qrResponse = await fetch(base + "/api/receiving/qr", { headers });
    assert.equal(qrResponse.status, 200);
    const qr = await qrResponse.json();
    assert.equal(qr.payload, "famipay://transfer?account=00000001");
    assert.match(qr.image_data_url, /^data:image\/png;base64,/);

    const quoteResponse = await fetch(base + "/api/transfers/quote", {
      method: "POST",
      headers,
      body: JSON.stringify({ recipient_account_number: "00000002", amount: 5000 }),
    });
    assert.equal(quoteResponse.status, 200);
    const quote = await quoteResponse.json();
    assert.equal(quote.total_debit, 5000);
    assert.equal(quote.sufficient_balance, true);
    assert.equal(quote.recipient.account_holder_name, "Bea Receiver");

    const wrongPin = await fetch(base + "/api/transfers", {
      method: "POST",
      headers,
      body: JSON.stringify({
        recipient_account_number: "00000002", amount: 5000, payment_pin: "000000",
      }),
    });
    assert.equal(wrongPin.status, 403);
    assert.equal(calls.some(call => call.name === "famipay_sandbox_internal_transfer"), false);

    const transferResponse = await fetch(base + "/api/transfers", {
      method: "POST",
      headers,
      body: JSON.stringify({
        recipient_account_number: "00000002", amount: 5000, payment_pin: pin,
      }),
    });
    assert.equal(transferResponse.status, 201);
    const result = await transferResponse.json();
    assert.equal(result.transfer.status, "successful");
    assert.equal(result.transfer.client_reference, payment.client_reference);
    assert.equal(result.receipt.recipient.name, "Bea Receiver");
    assert.equal(result.sandbox, true);
    assert.deepEqual(calls.map(call => call.name), [
      "famipay_sandbox_lookup_recipient",
      "famipay_sandbox_wallet_balance",
      "famipay_sandbox_lookup_recipient",
      "famipay_pin_attempt",
      "famipay_sandbox_lookup_recipient",
      "famipay_pin_attempt",
      "famipay_sandbox_internal_transfer",
      "famipay_sandbox_transfer_receipt",
      "famipay_sandbox_wallet_balance",
    ]);

    const receiptResponse = await fetch(base + `/api/transfers/${paymentId}`, { headers });
    assert.equal(receiptResponse.status, 200);
    assert.equal((await receiptResponse.json()).receipt.payment.client_reference,
      payment.client_reference);
    assert.equal(calls.at(-1).name, "famipay_sandbox_transfer_receipt");
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("sandbox Moov payment intents use server fees, PIN authorization, and provider idempotency", async () => {
      const pepper = "payment-test-pepper-0123456789abcdef";
      const salt = Buffer.from("0123456789abcdef");
      const pin = "123456";
      const hash = await scrypt(
        crypto.createHmac("sha256", pepper).update(pin).digest(),
        salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      );
      const paymentId = "10000000-0000-4000-8000-000000000001";
      const providerId = "20000000-0000-4000-8000-000000000001";
      const calls = [];
      let payment;
      const db = {
        configured: true,
        authenticate: async () => ({
          id, role: "customer", name: "Ada Customer", onboarding_complete: true,
        }),
        rpc: async (name, args) => {
          if (name === "famipay_identity_status") return "verified";
          calls.push({ name, args });
          if (name === "famipay_sandbox_create_intent") {
            payment = {
              id: paymentId, user_id: id, direction: args.p_direction,
              amount: args.p_amount, fee: args.p_fee, recipient: args.p_recipient,
              idempotency_key: args.p_idempotency_key, client_reference: "fp_" + "a".repeat(32),
              currency: "XAF", service: "mobile_money", environment: "test",
              status: "initiated",
            };
            return payment;
          }
          if (name === "famipay_sandbox_owned_payment") return { payment };
          if (name === "famipay_pin_attempt") return {
            allowed: true, pin_hash: hash.toString("hex"), pin_salt: salt.toString("hex"),
          };
          if (name === "famipay_sandbox_authorize_payment") {
            payment = { ...payment, status: "authorized" };
            return payment;
          }
          if (name === "famipay_sandbox_claim_payment") {
            payment = { ...payment, status: "pending" };
            return { claimed: true, payment };
          }
          if (name === "famipay_sandbox_register_provider_operation") {
            payment = { ...payment, provider_operation_id: args.p_provider_id };
            return { registered: true };
          }
          return {};
        },
        rows: async () => [],
      };
      let providerCalls = 0;
      const server = createApp({
        env: {
          FAMINA_PIN_PEPPER: pepper,
          FAMIPAY_SANDBOX_PAYMENTS: "true",
          MONERAILS_MODE: "test",
          MONERAILS_API_URL: "https://api.monerails.com/v1",
          MONERAILS_API_KEY: "mr_test_12345678",
          MONERAILS_WEBHOOK_SECRET: "whsec_" + "s".repeat(32),
          MONERAILS_DEPOSIT_FEE_BPS: "50",
          MONERAILS_WITHDRAWAL_FEE_BPS: "350",
          SUPABASE_SERVICE_ROLE_KEY: "server-only",
        },
        db,
        fetch: async (url, options) => {
          providerCalls++;
          if (String(url).endsWith("/operators?currency=XAF&country=TD"))
            return Response.json({data: [{code: "MOOV", country: "TD", currency: "XAF"}]});
          assert.equal(url, "https://api.monerails.com/v1/collections");
          assert.equal(options.headers.Authorization, "Bearer mr_test_12345678");
          const request = JSON.parse(options.body);
          assert.equal(request.amount, 5000);
          assert.equal(request.currency, "XAF");
          assert.equal(request.operator, "MOOV");
          assert.equal(request.phone, "23500000001");
          return Response.json({
            id: providerId, object: "collection", livemode: false, status: "pending",
            amount: 5000, currency: "XAF", operator: "MOOV",
            customer: { country: "TD", phone: "23500000001" },
            client_reference: payment.client_reference,
          });

        },
      }).listen(0, "127.0.0.1");
      await new Promise(resolve => server.once("listening", resolve));
      const base = "http://127.0.0.1:" + server.address().port;
      const headers = {
        "Content-Type": "application/json",
        Authorization: "Bearer valid",
        "Idempotency-Key": "30000000-0000-4000-8000-000000000001",
      };
      try {
        const intentResponse = await fetch(base + "/api/payments/moov_money", {
          method: "POST",
          headers,
          body: JSON.stringify({ direction: "deposit", phone: "+235 00 000 00 1", amount: 5000 }),
        });
        assert.equal(intentResponse.status, 201);
        const intent = await intentResponse.json();
        assert.equal(intent.payment.fee, 0);
        assert.equal(intent.quote.wallet_credit, 5000);
        assert.equal(intent.sandbox, true);
        assert.equal(providerCalls, 1);

        const authorize = () => fetch(base + `/api/payments/${paymentId}/authorize`, {
          method: "POST",
          headers,
          body: JSON.stringify({ payment_pin: pin }),
        });
        const started = await authorize();
        assert.equal(started.status, 202);
        const pending = await started.json();
        assert.equal(pending.payment.status, "pending");
        assert.equal(pending.payment.sandbox, true);
        assert.equal(providerCalls, 2);

        const duplicate = await authorize();
        assert.equal(duplicate.status, 200);
        assert.equal((await duplicate.json()).payment.status, "pending");
        assert.equal(providerCalls, 2);
        assert.equal(calls.find(call => call.name === "famipay_sandbox_create_intent").args.p_fee, 0);
      } finally {
        await new Promise(resolve => server.close(resolve));
      }
});

test("unapproved cart items remain visible and removable without inventing a price", async () => {
  const calls = [];
  const db = {
    configured: true,
    authenticate: async () => ({ id, role: "customer" }),
    rows: async () => [{ item_id: id, quantity: 2, menu_items: null }],
    rpc: async (name, args) => {
      calls.push({ name, args });
    },
  };
  const server = createApp({ db }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    const cart = await (
      await fetch(base + "/api/cart", {
        headers: { Authorization: "Bearer TEST" },
      })
    ).json();
    assert.equal(cart[0].id, id);
    assert.equal(cart[0].price, null);
    assert.equal(cart[0].available, false);
    assert.equal(
      (
        await fetch(base + "/api/cart/" + id, {
          method: "DELETE",
          headers: { Authorization: "Bearer TEST" },
        })
      ).status,
      200,
    );
    assert.equal(calls[0].args.p_quantity, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test("protected API rejects forged identity, amounts and role escalation", async () => {
  const calls = [];
  const db = {
    configured: true,
    url: "https://project.supabase.co",
    key: "PUBLIC",
    authenticate: async (token) => {
      if (token !== "valid") throw new ApiError(401, "Please sign in.");
      return { id, role: "customer" };
    },
    rows: async () => [],
    rpc: async (name, args, token) => {
      if (name === "famipay_identity_status") return "verified";
      calls.push({ name, args, token });
      return { id, total: 3500 };
    },
  };
  const server = createApp({ db }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (path, body, token = "valid", headers = {}) =>
    fetch(base + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
        ...headers,
      },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await post("/api/orders", {}, "forged")).status, 401);
    assert.equal(
      (
        await post("/api/admin/actions", {
          action: "profile",
          id,
          data: { role: "admin" },
        })
      ).status,
      403,
    );
    for (const quantity of [-1, 1.5, 51, "2"])
      assert.equal(
        (await post("/api/cart", { itemId: id, quantity })).status,
        400,
      );
    for (const items of [
      [],
      [null],
      [{ itemId: id, quantity: -1 }],
      [{ itemId: "bad", quantity: 1 }],
    ])
      assert.equal(
        (await post("/api/cart/merge", { importKey: id, items })).status,
        400,
      );
    assert.equal(
      (
        await post("/api/orders", {
          quoteId: id,
          paymentMethod: "airtel_money",
        })
      ).status,
      409,
    );
    assert.equal((await post("/api/payments/moov_money", {})).status, 503);
    assert.equal(
      (
        await post(
          "/api/orders",
          {
            quoteId: id,
            paymentMethod: "cash_on_delivery",
            total: 1,
            price: 1,
          },
          "valid",
          { "Idempotency-Key": id },
        )
      ).status,
      201,
    );
    assert.deepEqual(calls[0], {
      name: "checkout",
      args: { p_quote: id, p_key: id, p_method: "cash_on_delivery" },
      token: "valid",
    });
    assert.equal(
      (
        await post("/api/cart/merge", {
          importKey: id,
          items: [{ itemId: id, quantity: 2, price: 1, total: 1 }],
        })
      ).status,
      200,
    );
    assert.deepEqual(calls[1], {
      name: "merge_guest_cart",
      args: { p_key: id, p_items: [{ itemId: id, quantity: 2 }] },
      token: "valid",
    });
    const config = await (await fetch(base + "/api/config")).json();
    assert.equal(JSON.stringify(config).includes("SERVICE"), false);
    const cors = await fetch(base + "/health", {
      headers: { Origin: "https://untrusted.example" },
    });
    assert.equal(cors.headers.get("access-control-allow-origin"), null);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("profile details save authenticated first name, last name and E.164 phone", async () => {
  const calls = [];
  const db = {
    configured: true,
    authenticate: async () => ({ id, role: "customer" }),
    rpc: async (name, args, token) => {
      calls.push({ name, args, token });
      return { id, ...args };
    },
  };
  const server = createApp({ db }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const update = (body) =>
    fetch(base + "/api/profile", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid",
      },
      body: JSON.stringify(body),
    });
  try {
    const health = await (await fetch(base + "/health")).json();
    assert.equal(health.profileDetails, true);
    const saved = await update({
      firstName: "Ada",
      lastName: "Customer",
      phone: "+33612345678",
    });
    assert.equal(saved.status, 200);
    assert.deepEqual(calls[0], {
      name: "update_personal_details",
      args: {
        p_first_name: "Ada",
        p_last_name: "Customer",
        p_phone: "+33612345678",
      },
      token: "valid",
    });
    const formattedPhone = await update({
      firstName: "Amina",
      lastName: "Customer",
      phone: "+235 63 80 86 36",
    });
    assert.equal(formattedPhone.status, 200);
    assert.equal(calls[1].args.p_phone, "+23563808636");
    const missingPhone = await update({
      firstName: "Amina",
      lastName: "Customer",
    });
    assert.equal(missingPhone.status, 400);
    assert.equal((await missingPhone.json()).field, "phone");
    const invalidPhone = await update({
      firstName: "Ada",
      lastName: "Customer",
      phone: "+123",
    });
    assert.equal(invalidPhone.status, 400);
    assert.equal((await invalidPhone.json()).field, "phone");
    assert.equal(calls.length, 2);
    const missingName = await update({
      lastName: "Customer",
      phone: "+33612345678",
    });
    assert.equal(missingName.status, 400);
    assert.equal((await missingName.json()).field, "firstName");
    assert.equal(calls.length, 2);
    assert.equal((await update({ name: "Legacy Name" })).status, 200);
    assert.equal(calls[2].name, "update_profile");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("secure PIN onboarding requires verification and stores only a server hash", async () => {
  const calls = [];
  let user = {
    id,
    role: "customer",
    email_verified: true,
    phone_verified: false,
    onboarding_complete: false,
  };
  const db = {
    configured: true,
    authenticate: async () => user,
    rpc: async (...args) => {
      calls.push(args);
      return { onboarding_complete: true };
    },
  };
  const server = createApp({
    env: { FAMINA_PIN_PEPPER: "p".repeat(32) },
    db,
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const postPin = (pin) =>
    fetch(base + "/api/auth/pin", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid",
      },
      body: JSON.stringify({ pin }),
    });
  try {
    assert.equal((await postPin("12345")).status, 400);
    assert.equal(calls.length, 0);

    user = { ...user, email_verified: false };
    assert.equal((await postPin("123456")).status, 403);
    assert.equal(calls.length, 0);

    user = { ...user, phone_verified: true };
    const response = await postPin("123456");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { onboarding_complete: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], "set_secure_pin");
    assert.equal(calls[0][1].p_user, id);
    assert.match(calls[0][1].p_pin_hash, /^[0-9a-f]{128}$/);
    assert.match(calls[0][1].p_pin_salt, /^[0-9a-f]{32}$/);
    assert.notEqual(calls[0][1].p_pin_hash, "123456");
    assert.equal(calls[0][2], null);
    assert.equal(calls[0][3], true);

    user = { ...user, onboarding_complete: true };
    const retry = await postPin("123456");
    assert.equal(retry.status, 200);
    assert.deepEqual(await retry.json(), { onboarding_complete: true });
    assert.equal(calls.length, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test("PIN onboarding fails closed when the server pepper is missing", async () => {
  const db = {
    configured: true,
    authenticate: async () => ({
      id,
      role: "customer",
      phone_verified: true,
      onboarding_complete: false,
    }),
    rpc: async () => assert.fail("must not persist an unpeppered PIN"),
  };
  const server = createApp({ env: {}, db }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/auth/pin",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid",
        },
        body: JSON.stringify({ pin: "123456" }),
      },
    );
    assert.equal(response.status, 503);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test("Supabase identity is verified remotely and database requests use user tokens", async () => {
  const calls = [];
  const db = createSupabase(
    {
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_ANON_KEY: "PUBLIC",
      SUPABASE_SERVICE_ROLE_KEY: "SERVER_SECRET",
    },
    async (url, init) => {
      calls.push({ url, init });
      return Response.json(
        url.endsWith("/auth/v1/user")
          ? {
              id,
              email: "test@example.test",
              email_confirmed_at: "2026-01-01T00:00:00Z",
            }
          : [{ id, active: true, role: "customer" }],
      );
    },
  );
  const user = await db.authenticate("SIGNED_USER_TOKEN");
  assert.equal(user.id, id);
  assert.equal(user.email_verified, true);
  assert.equal(user.phone_verified, false);
  assert(
    calls.every(
      (c) =>
        c.init.headers.apikey === "PUBLIC" &&
        c.init.headers.Authorization === "Bearer SIGNED_USER_TOKEN",
    ),
  );
  await db.rpc("create_quote", {}, null, true);
  assert.equal(calls[2].init.headers.apikey, "SERVER_SECRET");
  await assert.rejects(db.authenticate(""), (e) => e.status === 401);
});
test("verified Supabase users recover a missing profile without widening RLS", async () => {
  const calls = [];
  const db = createSupabase(
    {
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_ANON_KEY: "PUBLIC",
      SUPABASE_SERVICE_ROLE_KEY: "SERVER_SECRET",
    },
    async (url, init) => {
      calls.push({url, init});
      if (url.endsWith("/auth/v1/user"))
        return Response.json({
          id,
          email: "verified@example.test",
          email_confirmed_at: "2026-11-27T00:00:00Z",
          user_metadata: {name: "  Customer  ", role: "admin"},
        });
      if (url.includes("on_conflict=id"))
        return new Response(null, {status: 204});
      if (init.headers.apikey === "SERVER_SECRET")
        return Response.json([{id, active: true, role: "customer", name: "Customer"}]);
      return Response.json([]);
    },
  );
  const user = await db.authenticate("VERIFIED_TOKEN");
  assert.equal(user.id, id);
  assert.equal(user.email_verified, true);
  const create = calls.find(({url}) => url.includes("on_conflict=id"));
  assert(create);
  assert.equal(create.init.headers.apikey, "SERVER_SECRET");
  assert.equal(create.init.headers.Prefer, "resolution=ignore-duplicates,return=minimal");
  assert.deepEqual(JSON.parse(create.init.body), {
    id,
    name: "Customer",
    phone: null,
    role: "customer",
    active: true,
  });
});
test("unverified Supabase users cannot create a profile during recovery", async () => {
  const calls = [];
  const db = createSupabase(
    {
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_ANON_KEY: "PUBLIC",
      SUPABASE_SERVICE_ROLE_KEY: "SERVER_SECRET",
    },
    async (url, init) => {
      calls.push({url, init});
      if (url.endsWith("/auth/v1/user"))
        return Response.json({id, email: "pending@example.test"});
      return Response.json([]);
    },
  );
  await assert.rejects(db.authenticate("UNVERIFIED_TOKEN"), (error) => error.status === 403);
  assert.equal(calls.some(({url}) => url.includes("on_conflict=id")), false);
});
test("routing never fabricates road distance or falls back to live GPS", async () => {
  const a = { latitude: 13.83, longitude: 20.83 },
    b = { latitude: 13.84, longitude: 20.84 };
  await assert.rejects(roadRoute(a, b, {}), /not configured/);
  await assert.rejects(
    roadRoute(a, b, { ROUTING_BASE_URL: "https://routing.example" }, async () =>
      Response.json({ code: "NoRoute" }),
    ),
    /No supported road/,
  );
  const result = await roadRoute(
    a,
    b,
    { ROUTING_BASE_URL: "https://routing.example" },
    async () =>
      Response.json({
        code: "Ok",
        routes: [
          {
            distance: 2500.2,
            duration: 600.1,
            geometry: {
              type: "LineString",
              coordinates: [
                [20.83, 13.83],
                [20.84, 13.84],
              ],
            },
          },
        ],
      }),
  );
  assert.equal(result.distance, 2501);
  assert.equal(result.duration, 601);
  for (const provider of Object.values(providers)) {
    assert.equal(provider.enabled, false);
    await assert.rejects(provider.initiate(), /not activated/);
    await assert.rejects(provider.verifyWebhook(), /not configured/);
    await assert.rejects(provider.refund(), /not activated/);
  }
});
test("unconfigured API starts but fails closed for business operations", async () => {
  const server = createApp({ env: {} }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    assert.equal((await fetch(base + "/health")).status, 200);
    assert.equal((await fetch(base + "/api/menu")).status, 503);
    assert.equal((await fetch(base + "/api/orders")).status, 401);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("valid signed Monerails webhooks bypass Firebase auth and invoke durable reconciliation", async () => {
  const secret = "whsec_" + "w".repeat(32);
  const calls = [];
  const db = {
    configured: true,
    authenticate: async () => { throw new ApiError(401, "Please sign in."); },
    rpc: async (name, args) => {
      calls.push({ name, args });
      return name === "famipay_sandbox_record_webhook"
        ? { received: true, duplicate: false }
        : { settled: true, status: "successful" };
    },
  };
  const server = createApp({
    env: { MONERAILS_MODE: "test", MONERAILS_WEBHOOK_SECRET: secret },
    db,
  }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const eventId = "40000000-0000-4000-8000-000000000001";
  const providerId = "20000000-0000-4000-8000-000000000001";
  const event = {
    id: eventId,
    object: "event",
    livemode: false,
    type: "collection.succeeded",
    data: {object: {
      id: providerId,
      object: "collection",
      livemode: false,
      status: "succeeded",
      amount: 5000,
      fee: 250,
      currency: "XAF",
      operator: "MOOV",
      customer: {country: "TD", phone: "23500000001"},
      client_reference: "fp_" + "a".repeat(32),
    }},
  };
  const rawBody = JSON.stringify(event);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = crypto.createHmac("sha256", secret)
    .update(`${timestamp}.`).update(rawBody).digest("hex");
  const headers = {
    "Content-Type": "application/json",
    "Monerail-Signature": `t=${timestamp},v1=${signature}`,
    "Monerail-Event-Id": eventId,
    "Monerail-Event-Type": event.type,
  };
  try {
    const invalid = await fetch(base + "/api/webhooks/monerails", {
      method: "POST",
      headers: {...headers, "Monerail-Signature": `t=${timestamp},v1=${"0".repeat(64)}`},
      body: rawBody,
    });
    assert.equal(invalid.status, 400);
    assert.equal(calls.length, 0);
    const response = await fetch(base + "/api/webhooks/monerails", {
      method: "POST", headers, body: rawBody,
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {received: true, sandbox: true});
    assert.deepEqual(calls.map(call => call.name), [
      "famipay_sandbox_record_webhook", "famipay_sandbox_reconcile_event",
    ]);
    assert.equal(calls[0].args.p_recipient, "23500000001");
    assert.equal(calls[0].args.p_fee, 250);
    assert.equal(calls[1].args.p_event_id, eventId);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});


test("transaction history refreshes pending Airtel and Moov withdrawals from the provider", async () => {
  for (const operator of ["AIRTEL", "MOOV"]) {
    const paymentId = operator === "AIRTEL"
      ? "40000000-0000-4000-8000-000000000001"
      : "40000000-0000-4000-8000-000000000002";
    const providerId = operator === "AIRTEL"
      ? "50000000-0000-4000-8000-000000000001"
      : "50000000-0000-4000-8000-000000000002";
    const payment = {
      id: paymentId, user_id: id, direction: "withdrawal", service: "mobile_money",
      operator, recipient: "23500000001", amount: 500, fee: 50, famipay_fee: 50,
      currency: "XAF", status: "pending", provider_operation_id: providerId,
      provider_reference: providerId, client_reference: "fp_" + "b".repeat(32),
      environment: "test", created_at: "2026-12-06T08:00:00.000Z",
    };
    const calls = [];
    const db = {
      configured: true,
      authenticate: async () => ({ id, role: "customer" }),
      rows: async table => table === "famipay_payment_intents" ? [{ ...payment }] : [],
      rpc: async (name, args) => {
        calls.push({ name, args });
        if (name === "famipay_sandbox_transfer_history") return [];
        if (name === "famipay_sandbox_settle_provider_operation") {
          payment.status = "failed";
          return { settled: true, status: "failed" };
        }
        if (name === "famipay_sandbox_owned_payment") return { payment: { ...payment } };
        return {};
      },
    };
    const server = createApp({
      env: {
        FAMIPAY_SANDBOX_PAYMENTS: "true", MONERAILS_MODE: "test",
        MONERAILS_API_URL: "https://api.monerails.com/v1",
        MONERAILS_API_KEY: "mr_test_12345678",
        MONERAILS_WEBHOOK_SECRET: "whsec_" + "s".repeat(32),
        MONERAILS_DEPOSIT_FEE_BPS: "50", MONERAILS_WITHDRAWAL_FEE_BPS: "350",
        SUPABASE_SERVICE_ROLE_KEY: "server-only",
      },
      db,
      fetch: async url => {
        assert.equal(String(url), "https://api.monerails.com/v1/payouts/" + providerId);
        return Response.json({
          id: providerId, object: "payout", livemode: false, status: "failed",
          amount: 500, fee: 50, currency: "XAF",
          recipient: { type: "mobile_money", operator, country: "TD", phone: "23500000001" },
          client_reference: payment.client_reference,
        });
      },
    }).listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    try {
      const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/transactions", {
        headers: { Authorization: "Bearer valid" },
      });
      assert.equal(response.status, 200);
      const transactions = await response.json();
      assert.equal(transactions[0].status, "failed");
      assert.ok(calls.some(call => call.name === "famipay_sandbox_settle_provider_operation"));
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  }
});
