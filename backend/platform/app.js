const express = require("express");
const cors = require("cors");
const QRCode = require("qrcode");
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { createSupabase, ApiError, apiErrorCode } = require("./supabase");
const { authenticateFirebase, verifyFirebaseToken } = require("./firebase-auth");
const { createNotificationService } = require("./notifications");
const { roadRoute, validPoint } = require("./routing");
const { createMonerailsMoovAdapter, verifyMonerailsWebhook, normalizeCollection, normalizePayout } = require("./monerails-moov");
const scrypt = promisify(crypto.scrypt);
const uuid = (value) => {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new ApiError(400, "Invalid identifier.");
  return value;
};
const integer = (n, min, max) => {
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw new ApiError(400, "Invalid quantity or amount.");
  return n;
};
const text = (s, max = 500) => {
  if (typeof s !== "string" || !s.trim() || s.length > max)
    throw new ApiError(400, "Required information is missing or too long.");
  return s.trim();
};
const SEASONAL_ICON_KEYS = new Set(["original", "christmas", "new_year", "ramadan", "eid", "chad_independence"]);
const seasonalIconKey = value => {
  if (typeof value !== "string" || !SEASONAL_ICON_KEYS.has(value))
    throw new ApiError(400, "Unsupported seasonal icon.", "icon_key");
  return value;
};
const seasonalTimestamp = (value, field) => {
  if (typeof value !== "string" || !value.trim()) throw new ApiError(400, "A start and end date are required.", field);
  const raw = value.trim();
  // The admin UI submits Chad local time. Africa/Ndjamena is UTC+01:00 and
  // has no DST, so make the timezone explicit instead of using device time.
  const candidate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? raw + ":00+01:00" : raw;
  const date = new Date(candidate);
  if (!Number.isFinite(date.getTime())) throw new ApiError(400, "Invalid seasonal icon date.", field);
  return date.toISOString();
};
const profileText = (value, field, label, max) => {
  if (typeof value !== "string" || !value.trim())
    throw new ApiError(400, `${label} is required.`, field);
  if (value.trim().length > max)
    throw new ApiError(400, `${label} must be ${max} characters or fewer.`, field);
  return value.trim();
};
const chadPhone = (value) => {
  if (typeof value !== "string") return null;
  const formatted = value.trim().replace(/[\s().-]/g, "");
  if (!/^\+?\d+$/.test(formatted)) return null;
  let normalized = formatted.startsWith("+") ? formatted.slice(1) : formatted;
  if (normalized.startsWith("00")) normalized = normalized.slice(2);
  if (normalized.length === 8) normalized = "235" + normalized;
  return /^235\d{8}$/.test(normalized) ? normalized : null;
};
const displayName = (user) => {
  const firstLast = [user.first_name, user.last_name]
    .filter(value => typeof value === "string" && value.trim())
    .join(" ").trim();
  return (firstLast || (typeof user.name === "string" ? user.name.trim() : "")).slice(0, 80);
};
// Optional sandbox-only provider tariff estimates; never substitute for settlement fees.
const providerFeeEstimate = (env, operator, direction, amount) => {
  if (env.MONERAILS_MODE !== "test" || !["MOOV","AIRTEL"].includes(operator) || !["deposit","withdrawal"].includes(direction) || !Number.isSafeInteger(amount) || amount <= 0) return null;
  const raw = env["MONERAILS_"+operator+"_"+direction.toUpperCase()+"_PROVIDER_FEE_BPS"];
  if (typeof raw !== "string" || !/^\d+$/.test(raw) || Number(raw)>10000) return null;
  return Number((BigInt(amount)*BigInt(raw)+9999n)/10000n);
};
const paymentView = (payment) => {
  if (!payment || typeof payment !== "object") return payment;
  const { id, direction, service, recipient, amount, fee, currency, status,
    client_reference, provider_reference, provider_operation_id, operator, created_at,
    expires_at, authorization_expires_at, environment } = payment;
  const famipayFee = payment.famipay_fee ?? fee ?? null;
  return { id, direction, service, recipient, amount, fee: famipayFee, famipay_fee: famipayFee,
    provider_fee: payment.provider_fee ?? null, currency, status,
    client_reference, operator, provider_reference: provider_reference || provider_operation_id || null, provider_operation_id, created_at,
    updated_at: payment.updated_at || null, balance_before: payment.balance_before ?? null, balance_after: payment.balance_after ?? null,
    expires_at, authorization_expires_at, sandbox: environment === "test" };
};
function createApp({
  env = process.env,
  db = createSupabase(env),
  route = (a, b) => roadRoute(a, b, env),
  fetch: fetchImplementation = globalThis.fetch,
} = {}) {
  const app = express();
  const notificationService = createNotificationService(db, { env });
  const { createAndroidPush } = require("./android-push");
  const pushCommitted = createAndroidPush(db, { env });
  async function accountNotice(customerId,eventType,params={},dedupeKey=crypto.randomUUID()){
    try { await notificationService.create({customerId,category:eventType.includes("pin")?"security":"account",eventType,translationKey:"notifications.account."+eventType,params,dedupeKey}); }
    catch(error){ console.warn("Account notification failed",{eventType,status:Number(error?.status)||500}); }
  }
  const monerails = createMonerailsMoovAdapter({ env, request: fetchImplementation });
  const paymentFee = (direction, amount) => {
    const raw = env[direction === "deposit" ? "MONERAILS_DEPOSIT_FEE_BPS" : "MONERAILS_WITHDRAWAL_FEE_BPS"];
    if (typeof raw !== "string" || !/^\d+$/.test(raw) || !Number.isSafeInteger(amount) || amount <= 0) return null;
    const basisPoints = Number(raw);
    if (!Number.isSafeInteger(basisPoints) || basisPoints < 0 || basisPoints > 10000) return null;
    if (direction === "deposit") return 0;
    const min = Number(env.FAMIPAY_OUTBOUND_MIN_FEE_XAF ?? "50");
    const max = Number(env.FAMIPAY_OUTBOUND_MAX_FEE_XAF ?? "1000");
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 0 || max < min) return null;
    const fee = Number((BigInt(amount) * BigInt(basisPoints) + 9999n) / 10000n);
    return Math.min(max, Math.max(min, fee));
  };
  const sandboxPaymentsEnabled = env.FAMIPAY_SANDBOX_PAYMENTS === "true" &&
    monerails.enabled &&
    /^whsec_[A-Za-z0-9_-]{26,}$/.test(env.MONERAILS_WEBHOOK_SECRET || "") &&
    paymentFee("deposit", 100) !== null && paymentFee("withdrawal", 100) !== null &&
    Boolean(env.SUPABASE_SERVICE_ROLE_KEY);
  const sandboxWalletTransfersEnabled = env.FAMIPAY_SANDBOX_TRANSFERS === "true" &&
    db.configured &&
    Boolean(env.SUPABASE_SERVICE_ROLE_KEY) &&
    typeof env.FAMINA_PIN_PEPPER === "string" &&
    Buffer.byteLength(env.FAMINA_PIN_PEPPER) >= 32;
  if (env.FAMIPAY_SANDBOX_PAYMENTS === "true") {
    const missing = [];
    if (!monerails.enabled) missing.push("MONERAILS_MODE / MONERAILS_API_KEY / MONERAILS_API_URL");
    if (!/^whsec_[A-Za-z0-9_-]{26,}$/.test(env.MONERAILS_WEBHOOK_SECRET || "")) missing.push("MONERAILS_WEBHOOK_SECRET");
    if (paymentFee("deposit", 100) === null) missing.push("MONERAILS_DEPOSIT_FEE_BPS");
    if (paymentFee("withdrawal", 100) === null) missing.push("MONERAILS_WITHDRAWAL_FEE_BPS");
    if (!env.SUPABASE_SERVICE_ROLE_KEY) missing.push("SUPABASE_SERVICE_ROLE_KEY");
    if (missing.length) console.warn("Sandbox payment configuration invalid or missing: " + missing.join(", "));
    else console.info("Sandbox payment configuration validated");
  }
  const paymentQuotesEnabled = db.configured &&
    Boolean(env.SUPABASE_SERVICE_ROLE_KEY) &&
    paymentFee("deposit", 100) !== null;
  app.disable("x-powered-by");
  const origins = (
    env.FRONTEND_ORIGINS ||
    "http://localhost:3000,http://127.0.0.1:3000,https://devsmaj.github.io,https://localhost,capacitor://localhost"
  )
    .split(",")
    .map((s) => s.trim());
  for (const origin of ['https://famipay.org', 'https://www.famipay.org']) {
    if (!origins.includes(origin)) origins.push(origin);
  }
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
    });
    next();
  });
  app.use(
    cors({
      origin: (origin, done) => done(null, !origin || origins.includes(origin)),
      allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    }),
  );
  // Signed sandbox events are persisted and settled only by server-side RPCs.
  app.post("/api/webhooks/monerails", express.raw({ type: "application/json", limit: "64kb", inflate: false }), async (req, res) => {
    if (env.MONERAILS_MODE !== "test" || !/^whsec_[A-Za-z0-9_-]{26,}$/.test(env.MONERAILS_WEBHOOK_SECRET || ""))
      return res.status(503).json({ message: "Sandbox webhook is not configured." });
    const event = verifyMonerailsWebhook({
      rawBody: req.body,
      signatureHeader: req.get("Monerail-Signature"),
      eventIdHeader: req.get("Monerail-Event-Id"),
      secret: env.MONERAILS_WEBHOOK_SECRET,
    });
    if (!event || req.get("Monerail-Event-Type") !== event.type)
      return res.status(400).json({ message: "Invalid or unsupported sandbox event." });
    let operation;
    try {
      operation = event.type.startsWith("collection.") ? normalizeCollection(event.data.object) : normalizePayout(event.data.object);
      if (event.type.split(".")[1] !== operation.status) throw new Error("status mismatch");
    } catch {
      return res.status(400).json({ message: "Invalid sandbox operation." });
    }
    try {
      await db.rpc("famipay_sandbox_record_webhook", {
        p_event_id: event.id,
        p_event_type: event.type,
        p_provider_id: operation.id,
        p_client_reference: operation.clientReference,
        p_recipient: operation.phone,
        p_amount: operation.amount,
        p_fee: operation.fee,
        p_currency: operation.currency,
        p_operator: operation.operator,
        p_country: operation.country,
        p_livemode: operation.livemode,
        p_payload: event,
      }, null, true);
      await db.rpc("famipay_sandbox_reconcile_event", { p_event_id: event.id }, null, true);
      return res.status(200).json({ received: true, sandbox: true });
    } catch (error) {
      console.error("Monerails sandbox event processing failed:", apiErrorCode(error?.status || 503));
      return res.status(503).json({ message: "Sandbox event processing unavailable." });
    }
  });
  app.use(express.json({
    limit: "64kb",
    strict: true,
    verify: (req, res, buffer) => {
      if (req.method === "POST" &&
          req.originalUrl.split("?")[0] === "/api/cards/webhook")
        req.rawBody = Buffer.from(buffer);
    },
  }));
  // Do not impose a blanket per-IP request cap on all customer API traffic.
  // Shared mobile networks/NATs can make unrelated customers trip the same
  // counter while viewing cards or account details. Sensitive operations
  // retain their own authentication, PIN, idempotency and provider controls.
  const run = (fn) => (req, res, next) =>
    Promise.resolve(fn(req, res)).catch(next);
  const authenticate = async (req, res, next) => {
    try {
      if (req.method === "POST" &&
          req.originalUrl.split("?")[0] === "/api/cards/webhook")
        return next();
      const match = /^Bearer (\S+)$/.exec(req.headers.authorization || "");
      req.token = match?.[1];
      const firebaseConfigured = Boolean(
        env.FIREBASE_SERVICE_ACCOUNT_JSON ||
        env.FIREBASE_USE_APPLICATION_DEFAULT === "true" ||
        env.GOOGLE_APPLICATION_CREDENTIALS,
      );
      if (firebaseConfigured && req.token?.split(".").length === 3) {
        const firebase = await authenticateFirebase(req.token, { env, db });
        req.user = firebase.profile;
        // Existing Postgres RLS remains authoritative through a short-lived
        // Supabase JWT whose subject is the explicitly linked customer UUID.
        req.token = firebase.supabaseToken;
        req.firebaseUid = firebase.firebaseUid;
        if (firebase.authTime) {
          notificationService.create({ customerId: firebase.profile.id, category: "security", eventType: "successful_login", translationKey: "notifications.login.success", params: (() => { const ua = String(req.get("user-agent") || "").slice(0, 512); const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Macintosh/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "Unknown OS"; const browser = /Edg/i.test(ua) ? "Edge" : /OPR|Opera/i.test(ua) ? "Opera" : /Firefox|FxiOS/i.test(ua) ? "Firefox" : /Chrome|CriOS/i.test(ua) ? "Chrome" : /Safari/i.test(ua) ? "Safari" : "Unknown browser"; return { os, browser, device: /iPad|Tablet/i.test(ua) ? "Tablet" : /Mobile|Android|iPhone/i.test(ua) ? "Mobile device" : "Desktop or unknown device", login_time: Number.isFinite(Number(firebase.authTime)) && Number(firebase.authTime)>0 && Number(firebase.authTime)<1e12 ? new Date(Number(firebase.authTime)*1000).toISOString() : new Date().toISOString() }; })(), dedupeKey: `firebase-login:${firebase.firebaseUid}:${firebase.authTime}` })
            .catch(error => console.warn("Login notification could not be persisted:", apiErrorCode(error?.status || 503)));
        }
      } else {
        req.user = await db.authenticate(req.token);
      }
      next();
    } catch (e) {
      next(e);
    }
  };
  const role = (wanted) => (req, res, next) =>
    (req.user.role === wanted || (wanted === 'customer' && req.user.role === 'admin'))
      ? next()
      : next(new ApiError(403, "Access denied."));
  const identityBucket = "famipay-identity-documents";
  const identityProviderReady = (() => {
    try {
      return new URL(env.FAMIPAY_IDENTITY_PROVIDER_URL).protocol === "https:"
        && typeof env.FAMIPAY_IDENTITY_PROVIDER_TOKEN === "string"
        && env.FAMIPAY_IDENTITY_PROVIDER_TOKEN.length > 0
        && typeof env.SUPABASE_SERVICE_ROLE_KEY === "string"
        && env.SUPABASE_SERVICE_ROLE_KEY.length > 0;
    } catch {
      return false;
    }
  })();
  async function identitySignedUrl(path, expiresIn = 300) {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    const result = await db.call(
      `/storage/v1/object/sign/${identityBucket}/${encodedPath}`,
      { method: "POST", body: { expiresIn }, service: true },
    );
    if (typeof result?.signedURL !== "string")
      throw new ApiError(503, "Private document access is unavailable.");
    const signed = new URL(result.signedURL.startsWith("/object/") ? "/storage/v1" + result.signedURL : result.signedURL, db.url);
    if (signed.origin !== new URL(db.url).origin) throw new ApiError(503, "Invalid private document URL.");
    return signed.toString();
  }
  async function runIdentityProvider(verification) {
    if (!identityProviderReady)
      throw new ApiError(503, "Identity verification provider is not configured.");
    let providerUrl;
    try {
      providerUrl = new URL(env.FAMIPAY_IDENTITY_PROVIDER_URL);
    } catch {
      throw new ApiError(503, "Identity verification provider is misconfigured.");
    }
    if (providerUrl.protocol !== "https:")
      throw new ApiError(503, "Identity verification provider must use HTTPS.");

    const [front, back, face, blink, left, right] = await Promise.all([
      verification.document_front_path,
      verification.document_back_path,
      ...verification.liveness_paths,
    ].map(path => identitySignedUrl(path, 600)));
    let response;
    try {
      response = await fetchImplementation(providerUrl, {
        method: "POST",
        redirect: "error",
        headers: {
          Authorization: `Bearer ${env.FAMIPAY_IDENTITY_PROVIDER_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reference: verification.id,
          country: "TD",
          document_type: verification.document_type,
          document_last_four: verification.document_last_four,
          documents: { front, back },
          liveness: {
            challenges: ["blink", "turn_left", "turn_right"],
            frames: { face, blink, turn_left: left, turn_right: right },
          },
        }),
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new ApiError(503, "Identity verification provider is unavailable.");
    }
    if (!response.ok)
      throw new ApiError(503, "Identity verification provider is unavailable.");
    let result;
    try {
      result = await response.json();
    } catch {
      throw new ApiError(503, "Identity verification provider returned an invalid response.");
    }
    if (
      typeof result?.reference !== "string" ||
      !result.reference.trim() ||
      result.reference.length > 200 ||
      typeof result.document_passed !== "boolean" ||
      typeof result.liveness_passed !== "boolean" ||
      typeof result.face_match_passed !== "boolean" ||
      typeof result.face_match_score !== "number" ||
      !Number.isFinite(result.face_match_score) ||
      result.face_match_score < 0 ||
      result.face_match_score > 1
    )
      throw new ApiError(503, "Identity verification provider returned an invalid response.");

    return db.rpc(
      "identity_record_provider_result",
      {
        p_verification_id: verification.id,
        p_reference: result.reference.trim(),
        p_document_passed: result.document_passed,
        p_liveness_passed: result.liveness_passed,
        p_face_match_passed: result.face_match_passed,
        p_face_match_score: result.face_match_score,
      },
      null,
      true,
    );
  }
  app.get("/", (req, res) =>
    res.json({ service: "FAMIPAY API", health: "/health" }),
  );
  app.get("/health", (req, res) => {
    const firebaseAdminConfigured = Boolean(
      env.FIREBASE_SERVICE_ACCOUNT_JSON ||
      env.FIREBASE_USE_APPLICATION_DEFAULT === "true" ||
      env.GOOGLE_APPLICATION_CREDENTIALS
    );
    const supabaseJwtConfigured = typeof env.SUPABASE_JWT_SECRET === "string" && env.SUPABASE_JWT_SECRET.length >= 32;
    const serviceRoleConfigured = typeof env.SUPABASE_SERVICE_ROLE_KEY === "string" && env.SUPABASE_SERVICE_ROLE_KEY.length > 0;
    res.json({
      status: "ok",
      databaseConfigured: db.configured,
      firebaseAdminConfigured,
      supabaseJwtConfigured,
      firebaseCustomerProvisioningReady: firebaseAdminConfigured && supabaseJwtConfigured && serviceRoleConfigured,
      paymentPinConfigured: typeof env.FAMINA_PIN_PEPPER === "string" && env.FAMINA_PIN_PEPPER.length >= 32,
      sandboxPaymentsEnabled,
      sandboxWalletTransfersEnabled,
      paymentsLive: false,
      profileDetails: true,
    });
  });
  app.get("/api/config", (req, res) =>
    res.json({
      supabaseUrl: db.url || "",
      supabaseAnonKey: db.key || "",
      configured: db.configured,
      payments: [
        { id: "cash_on_delivery", enabled: true },
        { id: "airtel_money", enabled: sandboxPaymentsEnabled, sandbox: true },
        { id: "moov_money", enabled: sandboxPaymentsEnabled, sandbox: true },
      ],
      paymentQuotesEnabled,
      sandboxWalletTransfersEnabled,
    }),
  );
  app.get(
    "/api/restaurants",
    run(async (req, res) =>
      res.json(
        await db.rows(
          "restaurants",
          "approved=eq.true&select=*&order=name",
          null,
        ),
      ),
    ),
  );
  app.get(
    "/api/menu",
    run(async (req, res) =>
      res.json(
        await db.rows(
          "menu_items",
          "verified=eq.true&select=*,restaurants!inner(approved,available)&restaurants.approved=eq.true&order=name",
          null,
        ),
      ),
    ),
  );
  app.post("/api/auth/link-firebase", run(async (req, res) => {
    const firebaseToken = /^Bearer (\S+)$/.exec(req.headers.authorization || "")?.[1];
    const legacyToken = req.headers["x-legacy-supabase-token"];
    if (!firebaseToken || typeof legacyToken !== "string" || legacyToken.length > 10000)
      throw new ApiError(401, "Both account sessions are required to link accounts.");
    const decoded = await verifyFirebaseToken(firebaseToken, env);
    const legacyUser = await db.authenticate(legacyToken);
    if (!legacyUser?.id || (!decoded.email_verified && !decoded.phone_number))
      throw new ApiError(403, "Verify both accounts before linking them.");
    const current = await db.rows("firebase_identities", `firebase_uid=eq.${encodeURIComponent(decoded.uid)}&select=customer_id`, null, true);
    if (current?.[0] && current[0].customer_id !== legacyUser.id)
      throw new ApiError(409, "This Firebase account is already linked to another customer.");
    const customer = await db.rows("firebase_identities", `customer_id=eq.${encodeURIComponent(legacyUser.id)}&select=firebase_uid`, null, true);
    if (customer?.[0] && customer[0].firebase_uid !== decoded.uid)
      throw new ApiError(409, "This customer already has a different Firebase account linked.");
    if (!current?.[0] && !customer?.[0]) await db.call("/rest/v1/firebase_identities", {
      method: "POST", service: true, body: { firebase_uid: decoded.uid, customer_id: legacyUser.id },
      extraHeaders: { Prefer: "return=minimal" },
    });
    res.json({ ok: true, customer_id: legacyUser.id });
  }));
  // Launcher metadata is intentionally public: it contains only a safe,
  // non-secret asset path and lets Android refresh while signed out.
  app.get("/api/app-icon/current", run(async (req, res) => {
    const rows = await db.rpc("famipay_seasonal_icon_current", {});
    const current = Array.isArray(rows) ? rows[0] : rows;
    if (!current?.icon_key) throw new ApiError(503, "Seasonal icon service is unavailable.");
    res.set("Cache-Control", "no-store").json({ ...current, timezone: "Africa/Ndjamena" });
  }));
  app.use("/api", authenticate);
  // Receive Money endpoints. Requests are records only; they never credit a wallet.
  app.get("/api/receiving/account", run(async (req, res) => {
    const phone = chadPhone(req.user.phone || req.user.phone_number || "");
    if (!phone) throw new ApiError(409, "Add a verified Chad mobile number to your profile first.");
    res.set("Cache-Control", "no-store").json({
      account_number: phone.replace(/^\+?235/, ""), account_holder_name: req.user.full_name || req.user.name || "", phone: "+" + phone.replace(/^\+/, ""), currency: "XAF", sandbox: true,
    });
  }));
  async function requireVerifiedIdentity(userId) {
    const status = await db.rpc("famipay_identity_status", { p_user: userId }, null, true);
    if (status !== "verified")
      throw new ApiError(403, "Approved identity verification is required.");
  }
  async function receivingAccount(accountNumber, requesterId) {
    if (typeof accountNumber !== "string" || !/^\d{8}$/.test(accountNumber))
      throw new ApiError(400, "Enter a valid eight-digit FAMIPAY account number.");
    const recipient = await db.rpc("famipay_sandbox_lookup_recipient", {
      p_account_number: accountNumber,
    }, null, true);
    if (!recipient?.user_id || recipient.user_id === requesterId)
      throw new ApiError(404, "Another active FAMIPAY customer was not found.");
    await requireVerifiedIdentity(recipient.user_id);
    return recipient;
  }
  app.get("/api/receiving/qr", role("customer"), run(async (req, res) => {
    const phone = chadPhone(req.user.phone || req.user.phone_number || "");
    if (!phone) throw new ApiError(409, "Add a verified Chad mobile number to your profile first.");
    const accountNumber = phone.replace(/^235/, "");
    const payload = `famipay://transfer?account=${accountNumber}`;
    const image = await QRCode.toDataURL(payload, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 320,
      color: { dark: "#173B2D", light: "#FFFFFF" },
    });
    res.set("Cache-Control", "no-store").json({
      payload,
      image_data_url: image,
      account_number: accountNumber,
      sandbox: true,
    });
  }));
  app.get("/api/receiving/lookup", role("customer"), run(async (req, res) => {
    const recipient = await receivingAccount(req.query.account_number, req.user.id);
    res.set("Cache-Control", "no-store").json({
      account_number: recipient.account_number,
      account_holder_name: recipient.account_holder_name,
      currency: "XAF",
      sandbox: true,
    });
  }));
  app.post("/api/transfers/quote", role("customer"), run(async (req, res) => {
    await requireVerifiedIdentity(req.user.id);
    if (!sandboxWalletTransfersEnabled)
      throw new ApiError(503, "Sandbox wallet transfers are not enabled.");
    if (!req.user.onboarding_complete)
      throw new ApiError(403, "Complete account setup before sending money.");
    const amount = integer(req.body.amount, 50, Number.MAX_SAFE_INTEGER);
    const recipient = await receivingAccount(req.body.recipient_account_number, req.user.id);
    const wallet = await db.rpc("famipay_sandbox_wallet_balance", {
      p_user: req.user.id,
    }, null, true);
    res.set("Cache-Control", "no-store").json({
      amount,
      fee: 0,
      total_debit: amount,
      currency: "XAF",
      available: Number(wallet?.available) || 0,
      sufficient_balance: Number(wallet?.available) >= amount,
      recipient: {
        account_number: recipient.account_number,
        account_holder_name: recipient.account_holder_name,
      },
      sandbox: true,
    });
  }));
  app.post("/api/transfers", role("customer"), run(async (req, res) => {
    await requireVerifiedIdentity(req.user.id);
    if (!sandboxWalletTransfersEnabled)
      throw new ApiError(503, "Sandbox wallet transfers are not enabled.");
    if (!req.user.onboarding_complete)
      throw new ApiError(403, "Complete account setup before sending money.");
    const amount = integer(req.body.amount, 50, Number.MAX_SAFE_INTEGER);
    const recipient = await receivingAccount(req.body.recipient_account_number, req.user.id);
    const idempotencyKey = req.get("Idempotency-Key");
    if (typeof idempotencyKey !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idempotencyKey))
      throw new ApiError(400, "A unique transfer key is required.");
    const pinHash = await verifyPaymentPin(req.user.id, req.body.payment_pin);
    let result;
    try {
      result = await db.rpc("famipay_sandbox_internal_transfer", {
        p_sender: req.user.id,
        p_recipient: recipient.user_id,
        p_recipient_account_number: recipient.account_number,
        p_amount: amount,
        p_idempotency_key: idempotencyKey,
        p_expected_pin_hash: pinHash,
      }, null, true);
    } catch (error) {
      if (error?.code === "P0001" && /insufficient sandbox balance/i.test(error.message || ""))
        throw new ApiError(409, "Your sandbox wallet does not have enough money.");
      if (error?.code === "23505")
        throw new ApiError(409, "This transfer key was already used for different details.");
      throw error;
    }
    if (!result?.payment?.id || result.payment.status !== "successful")
      throw new ApiError(503, "The transfer has not been confirmed by the sandbox ledger.");
    const receipt = await db.rpc("famipay_sandbox_transfer_receipt", {
      p_user: req.user.id, p_payment_id: result.payment.id,
    }, null, true);
    // The ledger RPC already inserts both notification rows atomically.
    // Only the initial execution returns sender_name; replay must not resend.
    if (result.sender_name && result.payment.client_reference) {
      try {
        const ref = result.payment.client_reference;
        const notices = await db.rows("notifications","select=id,user_id,event_type,params,related_reference&related_reference=eq."+encodeURIComponent(ref)+"&event_type=in.(transfer_sent,transfer_received)",null,true);
        await Promise.allSettled((notices||[]).filter(n=>[req.user.id,recipient.user_id].includes(n.user_id)).map(n=>pushCommitted(n.user_id,n)));
      } catch(error){ console.warn("Transfer push delivery failed",{status:Number(error?.status)||500}); }
    }
    const wallet = await db.rpc("famipay_sandbox_wallet_balance", {
      p_user: req.user.id,
    }, null, true);
    res.status(201).set("Cache-Control", "no-store").json({
      transfer: paymentView(result.payment),
      receipt,
      wallet,
      sandbox: true,
    });
  }));
  app.get("/api/transfers/:id", role("customer"), run(async (req, res) => {
    const receipt = await db.rpc("famipay_sandbox_transfer_receipt", {
      p_user: req.user.id, p_payment_id: uuid(req.params.id),
    }, null, true);
    if (!receipt?.payment?.id)
      throw new ApiError(404, "Transfer receipt was not found.");
    res.set("Cache-Control", "no-store").json({ receipt, sandbox: true });
  }));
  app.get("/api/receiving/history", role("customer"), run(async (req, res) => {
    const rows = await db.rpc("famipay_sandbox_transfer_history", {
      p_user: req.user.id,
    }, null, true);
    res.set("Cache-Control", "no-store").json({
      items: (Array.isArray(rows) ? rows : []).filter(row => row.direction === "received"),
      sandbox: true,
    });
  }));
  app.post("/api/receiving/requests", role("customer"), run(async (req, res) => {
    const amount = integer(req.body.amount, 1, 100000000);
    const note = typeof req.body.note === "string" ? req.body.note.trim().slice(0, 140) : "";
    const request = await db.rpc("famipay_receive_request_create", {
      p_user: req.user.id, p_amount: amount, p_note: note || null,
    }, req.token);
    const created=Array.isArray(request)?request[0]:request;
    if(created?.id) await accountNotice(req.user.id,"payment_request_created",{amount,currency:"XAF"},"receive-request:"+created.id);
    res.status(201).set("Cache-Control", "no-store").json(created);
  }));
  app.get("/api/receiving/requests", role("customer"), run(async (req, res) => {
    const rows = await db.rows("famipay_receive_requests",
      "select=id,amount,currency,note,status,created_at&user_id=eq." +
      encodeURIComponent(req.user.id) + "&order=created_at.desc&limit=100", req.token);
    res.set("Cache-Control", "no-store").json({ items: rows, sandbox: true });
  }));

  app.get("/api/receiving/requests/:id", role("customer"), run(async (req, res) => {
    const id = uuid(req.params.id);
    const rows = await db.rows("famipay_receive_requests", "select=id,amount,currency,note,status,created_at&id=eq." + id + "&user_id=eq." + encodeURIComponent(req.user.id), req.token);
    if (!rows?.length) throw new ApiError(404, "Payment request not found.");
    res.set("Cache-Control", "no-store").json(rows[0]);
  }));
  app.post("/api/receiving/requests/:id/cancel", role("customer"), run(async (req, res) => {
    const id = uuid(req.params.id);
    const rows = await db.call("/rest/v1/famipay_receive_requests?id=eq." + id + "&user_id=eq." + encodeURIComponent(req.user.id) + "&status=eq.open", {
      method: "PATCH", service: true, body: { status: "cancelled" }, extraHeaders: { Prefer: "return=representation" },
    });
    if (!rows?.length) throw new ApiError(409, "Open payment request not found.");
    await accountNotice(req.user.id,"payment_request_cancelled",{},"receive-cancel:"+id);
    res.set("Cache-Control", "no-store").json(rows[0]);
  }));

  // No airtime/data provider contract is configured yet. Keep the endpoint authenticated
  // and fail closed rather than returning demo bundles or accepting a client-supplied price.
  app.get("/api/mobile-data/catalog", run(async (req, res) => {
    const operator = typeof req.query.operator === "string" ? req.query.operator : "";
    const category = typeof req.query.category === "string" ? req.query.category : "Popular";
    if (!["airtel", "moov"].includes(operator))
      throw new ApiError(400, "Unsupported Chad mobile network.");
    if (!["Popular", "Daily", "Weekly", "Monthly", "Night"].includes(category))
      throw new ApiError(400, "Unsupported data bundle category.");
    res.set("Cache-Control", "no-store");
    throw new ApiError(503, "Mobile data bundle provider is not configured.");
  }));
  app.get("/api/identity/status", run(async (req,res) => {
    if (!req.user.onboarding_complete) throw new ApiError(403,"Complete account setup first.");
    const status = await db.rpc("famipay_identity_status", {p_user:req.user.id}, null, true);
    if (!["unverified","pending","verified","rejected"].includes(status)) throw new ApiError(503,"Identity status unavailable.");
    // Only return profile attributes already associated with the authenticated user.
    // Do not expose identity documents or biometric artifacts to the browser.
    const profile = status === 'verified' ? {
      first_name: req.user.first_name || null,
      last_name: req.user.last_name || null,
      email: req.user.email || null,
      phone: req.user.phone || null
    } : null;
    res.set('Cache-Control','no-store').json({status,profile});
  }));
  app.get("/api/notifications", run(async (req, res) => {
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
    const offset = Math.max(0, Math.min(100000, Number.parseInt(req.query.offset, 10) || 0));
    const allowed = new Set(["security","account","transaction","support","system"]);
    const category = typeof req.query.category === "string" && allowed.has(req.query.category) ? req.query.category : null;
    const read = req.query.read === "true" ? "not.is.null" : req.query.read === "false" ? "is.null" : null;
    let query = "select=id,user_id,order_id,message,category,event_type,translation_key,params,related_reference,created_at,read_at&user_id=eq." + encodeURIComponent(req.user.id) + "&order=created_at.desc,id.desc&limit=" + limit + "&offset=" + offset;
    if (category) query += "&category=eq." + encodeURIComponent(category);
    if (read) query += "&read_at=" + read;
    const rows = await db.rows("notifications", query, req.token);
    const unreadCount = await db.rpc("famipay_notification_unread_count", {}, req.token);
    res.set("Cache-Control", "no-store").json({ notifications: rows, unread_count: Number(unreadCount) || 0, limit, offset });
  }));
  app.get("/api/notifications/unread-count", run(async (req, res) => {
    const count = await db.rpc("famipay_notification_unread_count", {}, req.token);
    res.set("Cache-Control", "no-store").json({ unread_count: Number(count) || 0 });
  }));
  app.patch("/api/notifications/:id/read", run(async (req, res) => {
    const id = uuid(req.params.id);
    const rows = await db.call("/rest/v1/notifications?id=eq." + id + "&user_id=eq." + encodeURIComponent(req.user.id), {
      method: "PATCH", token: req.token, body: { read_at: new Date().toISOString() },
      extraHeaders: { Prefer: "return=representation" },
    });
    if (!Array.isArray(rows) || !rows.length) throw new ApiError(404, "Notification not found.");
    res.json({ notification: rows[0] });
  }));
  app.delete("/api/notifications/:id", run(async (req, res) => {
    const id = uuid(req.params.id);
    const rows = await db.call("/rest/v1/notifications?id=eq." + id + "&user_id=eq." + encodeURIComponent(req.user.id), {
      method: "DELETE", token: req.token,
      extraHeaders: { Prefer: "return=representation" },
    });
    if (!Array.isArray(rows) || !rows.length) throw new ApiError(404, "Notification not found.");
    res.json({ ok: true, deleted: 1 });
  }));
  app.delete("/api/notifications", run(async (req, res) => {
    const rows = await db.call("/rest/v1/notifications?user_id=eq." + encodeURIComponent(req.user.id), {
      method: "DELETE", token: req.token,
      extraHeaders: { Prefer: "return=representation" },
    });
    res.json({ ok: true, deleted: Array.isArray(rows) ? rows.length : 0 });
  }));
  app.post("/api/notifications/read-all", run(async (req, res) => {
    await db.call("/rest/v1/notifications?user_id=eq." + encodeURIComponent(req.user.id) + "&read_at=is.null", {
      method: "PATCH", token: req.token, body: { read_at: new Date().toISOString() },
      extraHeaders: { Prefer: "return=minimal" },
    });
    const count = await db.rpc("famipay_notification_unread_count", {}, req.token);
    res.json({ ok: true, unread_count: Number(count) || 0 });
  }));
  app.post("/api/notifications/devices", run(async (req, res) => {
    const token = req.body?.token;
    const platform = req.body?.platform;
    const localeInput = typeof req.body?.locale === "string" ? req.body.locale.toLowerCase().split("-")[0] : "en";
    const locale = ["en","fr","ar"].includes(localeInput) ? localeInput : "en";
    if (typeof token !== "string" || token.length < 40 || token.length > 4096 || !["android","web"].includes(platform))
      throw new ApiError(400, "Invalid push device registration.");
    await db.call("/rest/v1/notification_devices?on_conflict=fcm_token", {
      method: "POST", service: true,
      body: { customer_id: req.user.id, fcm_token: token, platform, locale, updated_at: new Date().toISOString(), last_seen_at: new Date().toISOString() },
      extraHeaders: { Prefer: "resolution=merge-duplicates,return=minimal" },
    });
    res.status(201).json({ ok: true });
  }));
  app.delete("/api/notifications/devices", run(async (req, res) => {
    const token = req.body?.token;
    if (typeof token !== "string" || token.length < 40 || token.length > 4096) throw new ApiError(400, "Invalid push device registration.");
    await db.call("/rest/v1/notification_devices?customer_id=eq." + encodeURIComponent(req.user.id) + "&fcm_token=eq." + encodeURIComponent(token), {
      method: "DELETE", service: true,
    });
    res.json({ ok: true });
  }));
  app.post("/api/auth/logout", run(async (req, res) => {
    try {
      await notificationService.create({
        customerId: req.user.id, category: "security", eventType: "successful_logout",
        translationKey: "notifications.logout.success",
        dedupeKey: "logout:" + req.user.id + ":" + (typeof req.body?.event_id === "string" && /^[0-9a-f-]{36}$/i.test(req.body.event_id) ? req.body.event_id : crypto.randomUUID()),
      });
    } catch (error) {
      console.warn("Logout notification could not be persisted:", apiErrorCode(error?.status || 503));
    }
    // Firebase sign-out is completed by the native/web client after this audit write.
    // The short-lived Supabase RLS JWT is not a Supabase Auth session token.
    res.json({ ok: true });
  }));
  app.get("/api/auth/session", (req, res) => {
    res.set("Cache-Control", "no-store").json({ access_token: req.token, expires_in: 240 });
  });
  app.get("/api/auth/me", run(async (req, res) => {
    const settings = await db.rows(
      "famipay_user_settings",
      `user_id=eq.${encodeURIComponent(req.user.id)}&select=profile_metadata`,
      req.token,
    );
    const metadata = settings?.[0]?.profile_metadata;
    res.json({ user: { ...req.user, user_metadata: metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata : {} } });
  }));
  app.patch("/api/profile/metadata", run(async (req, res) => {
    const input = req.body?.metadata;
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new ApiError(400, "Profile metadata is invalid.");
    const allowed = new Set(["nickname", "gender", "date_of_birth", "address_address", "address_area", "address_department", "address_landmark", "address_province", "address", "avatar_url", "famipay_card_appearance", "famipay_card_appearances"]);
    const patch = {};
    for (const [key, value] of Object.entries(input)) {
      if (!allowed.has(key)) throw new ApiError(400, "This profile field cannot be changed.", key);
      if (key === "famipay_card_appearance") {
        if (!value || typeof value !== "object" || Array.isArray(value) || value.version !== 1 ||
            !/^(ennedi|ounianga|golden-waters|tibesti|zakouma|ndjamena|emerald|black|mint|midnight|gold|silver|purple|rose|carbon|ocean|ruby|aurora|copper|sapphire|forest|cosmic|titanium|sunset|onyx|holo|custom)$/.test(value.design || "") ||
            typeof value.color !== "string" || !/^#[0-9a-f]{6}$/i.test(value.color))
          throw new ApiError(400, "Invalid card appearance.", key);
        patch[key] = { version: 1, design: value.design, color: value.color.toLowerCase() };
        continue;
      }
      if (key === "famipay_card_appearances") {
        const cardIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        const designPattern = /^(ennedi|ounianga|golden-waters|tibesti|zakouma|ndjamena|emerald|black|mint|midnight|gold|silver|purple|rose|carbon|ocean|ruby|aurora|copper|sapphire|forest|cosmic|titanium|sunset|onyx|holo|custom)$/;
        if (!value || typeof value !== "object" || Array.isArray(value) || value.version !== 1 ||
            !value.cards || typeof value.cards !== "object" || Array.isArray(value.cards) ||
            Object.keys(value.cards).length > 25)
          throw new ApiError(400, "Invalid card appearances.", key);
        const cards = {};
        for (const [cardId, appearance] of Object.entries(value.cards)) {
          if (!cardIdPattern.test(cardId) || !appearance || typeof appearance !== "object" || Array.isArray(appearance) ||
              appearance.version !== 1 || !designPattern.test(appearance.design || "") ||
              typeof appearance.color !== "string" || !/^#[0-9a-f]{6}$/i.test(appearance.color))
            throw new ApiError(400, "Invalid card appearance.", key);
          cards[cardId] = { version: 1, design: appearance.design, color: appearance.color.toLowerCase() };
        }
        patch[key] = { version: 1, cards };
        continue;
      }
      if (typeof value !== "string" || value.length > (key === "address" ? 500 : key === "avatar_url" ? 2048 : 250))
        throw new ApiError(400, "Invalid profile value.", key);
      const clean = value.trim();
      if (key === "gender" && !["Male", "Female", "Prefer not to say"].includes(clean))
        throw new ApiError(400, "Choose a valid gender.", key);
      if (key === "date_of_birth" && clean) {
        const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(clean)
          ? new Date(`${clean}T00:00:00.000Z`)
          : null;
        if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== clean || clean > new Date().toISOString().slice(0, 10))
          throw new ApiError(400, "Enter a valid date of birth.", key);
      }
      if (key === "avatar_url" && clean) {
        let avatar;
        try { avatar = new URL(clean); } catch { throw new ApiError(400, "Invalid profile photo URL.", key); }
        if (avatar.protocol !== "https:" || !db.url || avatar.origin !== new URL(db.url).origin || !avatar.pathname.startsWith("/storage/v1/object/public/avatars/"))
          throw new ApiError(400, "Profile photo must use FAMIPAY avatar storage.", key);
      }
      patch[key] = clean;
    }
    if (!Object.keys(patch).length) throw new ApiError(400, "No profile changes were supplied.");
    const existing = await db.rows("famipay_user_settings", `user_id=eq.${encodeURIComponent(req.user.id)}&select=profile_metadata`, req.token);
    const previous = existing?.[0]?.profile_metadata;
    const metadata = { ...(previous && typeof previous === "object" && !Array.isArray(previous) ? previous : {}), ...patch };
    await db.call("/rest/v1/famipay_user_settings?on_conflict=user_id", {
      method: "POST",
      token: req.token,
      body: { user_id: req.user.id, profile_metadata: metadata, updated_at: new Date().toISOString() },
      extraHeaders: { Prefer: "resolution=merge-duplicates,return=minimal" },
    });
    notificationService.create({ customerId: req.user.id, category: "account", eventType: "profile_updated", translationKey: "notifications.profile.updated", params:{changed_fields:Object.keys(patch).filter(k=>patch[k]!==previous?.[k]).join(", ").slice(0,120)}, dedupeKey: "profile-metadata:" + req.user.id + ":" + crypto.randomUUID() }).catch(() => {});
    res.set("Cache-Control", "no-store").json({ user_metadata: metadata });
  }));
  app.get("/api/identity-verifications/config", (req, res) =>
    res.json({
      providerConfigured: identityProviderReady,
      supportedDocuments: ["td_national_id", "td_passport"],
      maximumImageBytes: 10485760,
    }),
  );
  app.get(
    "/api/identity-verifications",
    run(async (req, res) =>
      res.json(
        await db.rows(
          "identity_verifications",
          `user_id=eq.${uuid(req.user.id)}&select=id,document_type,status,provider_status,document_check_passed,liveness_check_passed,face_match_passed,face_match_score,submitted_at,reviewed_at,review_note,requested_fields,correction_note,created_at&order=created_at.desc&limit=100`,
          req.token,
        ),
      ),
    ),
  );
  app.post(
    "/api/identity-verifications/drafts",
    run(async (req, res) => {
      const documentType = req.body.documentType;
      if (!["td_national_id", "td_passport"].includes(documentType))
        throw new ApiError(400, "Choose a supported Chad identity document.", "documentType");
      const draft = await db.rpc(
        "identity_create_draft",
        { p_document_type: documentType },
        req.token,
      );
      res.status(201).json(draft);
    }),
  );
  app.post(
    "/api/identity-verifications/:id/submit",
    run(async (req, res) => {
      const id = uuid(req.params.id);
      const documentType = req.body.documentType;
      const prefix = req.user.id + "/" + id + "/";
      if (!["td_national_id","td_passport"].includes(documentType)) throw new ApiError(400,"Unsupported document.");
      const result = await db.rpc("identity_submit", {
        p_verification_id:id, p_document_type:documentType, p_document_last_four:null,
        p_front_path:prefix+"front.jpg", p_back_path:documentType==="td_national_id"?prefix+"back.jpg":null,
        p_liveness_paths:[prefix+"face.jpg"]
      },req.token);
      await accountNotice(req.user.id,"identity_document_submitted",{document_type:documentType},"identity-submitted:"+id);
      res.status(202).json(result);
    }),
  );
  app.post(
    "/api/identity-verifications/:id/retry",
    run(async (req, res) => {
      if (!identityProviderReady)
        throw new ApiError(503, "Identity verification provider is not configured.");
      const id = uuid(req.params.id);
      const rows = await db.rows(
        "identity_verifications",
        `id=eq.${id}&select=id,user_id,document_type,document_last_four,document_front_path,document_back_path,liveness_paths,status,provider_status`,
        req.token,
      );
      const verification = rows[0];
      if (!verification || verification.user_id !== req.user.id)
        throw new ApiError(404, "Verification submission not found.");
      if (verification.status !== "submitted" || verification.provider_status === "passed")
        throw new ApiError(409, "This verification cannot be retried.");
      const result = await runIdentityProvider(verification);
      res.json({ id, status: verification.status, ...result });
    }),
  );
  app.put(
    "/api/profile",
    run(async (req, res) => {
      if (
        req.body.firstName !== undefined ||
        req.body.lastName !== undefined ||
        req.body.phone !== undefined
      ) {
        const firstName = profileText(req.body.firstName, "firstName", "First name", 80);
        const lastName = profileText(req.body.lastName, "lastName", "Last name", 80);
        // Normalize harmless formatting before enforcing the canonical E.164 value.
        const enteredPhone = profileText(req.body.phone, "phone", "Phone number", 32);
        const phone = enteredPhone.replace(/[\s().-]/g, "");
        if (!/^\+[1-9]\d{7,14}$/.test(phone))
          throw new ApiError(
            400,
            "Enter a valid phone number with country code (for Chad: +235 followed by 8 digits).",
            "phone",
          );
        const updated = await db.rpc(
          "update_personal_details",
          { p_first_name: firstName, p_last_name: lastName, p_phone: phone },
          req.token,
        );
        notificationService.create({ customerId: req.user.id, category: "account", eventType: "profile_updated", translationKey: "notifications.profile.updated", dedupeKey: "profile-update:" + req.user.id + ":" + crypto.randomUUID() }).catch(() => {});
        res.json(updated);
        return;
      }
      res.json(
        await db.rpc(
          "update_profile",
          { p_name: text(req.body.name, 100) },
          req.token,
        ),
      );
    }),
  );
  app.get(
    "/api/addresses",
    run(async (req, res) =>
      res.json(await db.rows("addresses", "select=*&order=label", req.token)),
    ),
  );
  app.post(
    "/api/addresses",
    role("customer"),
    run(async (req, res) => {
      const b = req.body;
      if (!validPoint(b) || !/^\+235\d{8}$/.test(b.phone))
        throw new ApiError(
          400,
          "Valid coordinates and a +235 phone number are required.",
        );
      await db.call("/rest/v1/addresses", {
        method: "POST",
        token: req.token,
        body: {
          customer_id: req.user.id,
          label: text(b.label, 80),
          address: text(b.address),
          phone: b.phone,
          instructions:
            typeof b.instructions === "string"
              ? b.instructions.slice(0, 1000)
              : "",
          latitude: b.latitude,
          longitude: b.longitude,
        },
      });
      res.status(201).json({ ok: true });
    }),
  );
  app.post(
    "/api/auth/pin",
    run(async (req, res) => {
      if (!req.user.email_verified && !req.user.phone_verified)
        throw new ApiError(403, "Verify your email address or phone number first.");
      if (req.user.onboarding_complete) {
        res.json({ onboarding_complete: true });
        return;
      }
      if (typeof req.body.pin !== "string" || !/^\d{6}$/.test(req.body.pin))
        throw new ApiError(400, "PIN must contain exactly six digits.");
      if (typeof env.FAMINA_PIN_PEPPER !== "string" || Buffer.byteLength(env.FAMINA_PIN_PEPPER) < 32)
        throw new ApiError(503, "Secure PIN setup is not configured.");

      const salt = crypto.randomBytes(16);
      const pepperedPin = crypto
        .createHmac("sha256", env.FAMINA_PIN_PEPPER)
        .update(req.body.pin)
        .digest();
      const hash = await scrypt(pepperedPin, salt, 64, {
        N: 32768,
        r: 8,
        p: 1,
        maxmem: 64 * 1024 * 1024,
      });
      const result = await db.rpc(
        "set_secure_pin",
        {
          p_user: req.user.id,
          p_pin_hash: hash.toString("hex"),
          p_pin_salt: salt.toString("hex"),
        },
        null,
        true,
      );
      await accountNotice(req.user.id,"account_setup_completed",{},"account-setup:"+req.user.id);
      res.json(result);
    }),
  );
  // Verify the existing secure PIN for returning authenticated customers.
  app.post("/api/security/app-unlock", run(async (req, res) => {
    if (!req.user.onboarding_complete) throw new ApiError(403, "Complete account setup first.");
    if (typeof req.body.pin !== "string" || !/^\d{6}$/.test(req.body.pin))
      throw new ApiError(400, "PIN must contain exactly six digits.");
    if (typeof env.FAMINA_PIN_PEPPER !== "string" || Buffer.byteLength(env.FAMINA_PIN_PEPPER) < 32)
      throw new ApiError(503, "Secure PIN verification is not configured.");
    const record = await db.rpc("famipay_pin_attempt", { p_user: req.user.id }, null, true);
    if (!record || record.allowed !== true) throw new ApiError(429, "PIN verification unavailable. Try again later.");
    if (!/^[a-f0-9]{128}$/.test(record.pin_hash || "") || !/^[a-f0-9]{32}$/.test(record.pin_salt || ""))
      throw new ApiError(409, "Secure PIN is unavailable.");
    const hash = await scrypt(crypto.createHmac("sha256", env.FAMINA_PIN_PEPPER).update(req.body.pin).digest(), Buffer.from(record.pin_salt, "hex"), 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    if (!crypto.timingSafeEqual(hash, Buffer.from(record.pin_hash, "hex")))
      throw new ApiError(403, "Incorrect secure PIN.");
    res.set("Cache-Control", "no-store").json({ ok: true });
  }));
  // Payment PIN changes use the existing hash format and an atomic server-only RPC.
  app.post("/api/security/payment-pin/change", run(async (req, res) => {
    const { current_pin, new_pin } = req.body;
    if (![current_pin, new_pin].every(v => typeof v === "string" && /^\d{6}$/.test(v)))
      throw new ApiError(400, "Both PINs must contain six digits.");
    if (current_pin === new_pin) throw new ApiError(400, "Choose a different PIN.");
    if (typeof env.FAMINA_PIN_PEPPER !== "string" || Buffer.byteLength(env.FAMINA_PIN_PEPPER) < 32)
      throw new ApiError(503, "Payment security is not configured.");
    const rpc = (name, args) => db.rpc(name, args, null, true);
    const record = await rpc("famipay_pin_attempt", { p_user: req.user.id });
    if (!record || record.allowed !== true) throw new ApiError(429, "PIN verification unavailable. Try again later.");
    const derive = (pin, salt) => scrypt(crypto.createHmac("sha256", env.FAMINA_PIN_PEPPER).update(pin).digest(), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    if (!/^[a-f0-9]{128}$/.test(record.pin_hash || "") || !/^[a-f0-9]{32}$/.test(record.pin_salt || ""))
      throw new ApiError(409, "Payment PIN is unavailable.");
    const old = await derive(current_pin, Buffer.from(record.pin_salt, "hex"));
    if (!crypto.timingSafeEqual(old, Buffer.from(record.pin_hash, "hex")))
      throw new ApiError(403, "Incorrect payment PIN.");
    const salt = crypto.randomBytes(16);
    const hash = await derive(new_pin, salt);
    const result = await rpc("famipay_pin_replace", { p_user: req.user.id, p_expected_hash: record.pin_hash, p_hash: hash.toString("hex"), p_salt: salt.toString("hex") });
    if (result?.changed !== true) throw new ApiError(409, "PIN changed concurrently. Please retry.");
    await accountNotice(req.user.id,"payment_pin_changed");
    res.json({ ok: true, changed: true });
  }));
  app.delete(
    "/api/addresses/:id",
    run(async (req, res) => {
      await db.call("/rest/v1/addresses?id=eq." + uuid(req.params.id), {
        method: "DELETE",
        token: req.token,
      });
      res.json({ ok: true });
    }),
  );
  app.get(
    "/api/cart",
    run(async (req, res) => {
      const rows = await db.rows(
        "cart_items",
        "select=item_id,quantity,menu_items(*,restaurants(available))",
        req.token,
      );
      res.json(
        rows
          .map((row) => ({
            ...row.menu_items,
            id: row.item_id,
            name: row.menu_items?.name || "Unavailable item",
            price: row.menu_items?.price ?? null,
            available: Boolean(
              row.menu_items?.available &&
              row.menu_items?.restaurants?.available,
            ),
            quantity: row.quantity,
          }))
          .filter((row) => row.id),
      );
    }),
  );
  app.post(
    "/api/cart/merge",
    role("customer"),
    run(async (req, res) => {
      if (
        !Array.isArray(req.body.items) ||
        req.body.items.length < 1 ||
        req.body.items.length > 20
      )
        throw new ApiError(400, "Invalid guest cart");
      const items = req.body.items.map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item))
          throw new ApiError(400, "Invalid guest cart");
        return {
          itemId: uuid(item.itemId),
          quantity: integer(item.quantity, 1, 50),
        };
      });
      await db.rpc(
        "merge_guest_cart",
        { p_key: uuid(req.body.importKey), p_items: items },
        req.token,
      );
      res.json({ ok: true });
    }),
  );
  for (const [method, path, add] of [
    ["post", "/api/cart", true],
    ["put", "/api/cart/:id", false],
    ["delete", "/api/cart/:id", false],
  ])
    app[method](
      path,
      role("customer"),
      run(async (req, res) => {
        await db.rpc(
          "set_cart_item",
          {
            p_item: uuid(req.params.id || req.body.itemId),
            p_quantity:
              method === "delete" ? 0 : integer(req.body.quantity, 0, 50),
            p_add: add,
          },
          req.token,
        );
        res.json({ ok: true });
      }),
    );
  app.post(
    "/api/quotes",
    role("customer"),
    run(async (req, res) => {
      const addressId = uuid(req.body.addressId);
      const addresses = await db.rows(
        "addresses",
        `id=eq.${addressId}&select=*`,
        req.token,
      );
      const address = addresses[0];
      if (!address) throw new ApiError(404, "Address not found.");
      const cart = await db.rows(
        "cart_items",
        "select=quantity,menu_items(restaurant_id)",
        req.token,
      );
      const ids = [
        ...new Set(cart.map((row) => row.menu_items?.restaurant_id)),
      ];
      if (ids.length !== 1 || !ids[0])
        throw new ApiError(409, "Choose items from one restaurant.");
      const restaurants = await db.rows(
        "restaurants",
        `id=eq.${uuid(ids[0])}&approved=eq.true&available=eq.true&select=*`,
        req.token,
      );
      if (!restaurants[0]) throw new ApiError(409, "Restaurant unavailable.");
      const road = await route(restaurants[0], address);
      const quote = await db.rpc(
        "create_quote",
        {
          p_customer: req.user.id,
          p_address: addressId,
          p_distance: road.distance,
          p_duration: road.duration,
          p_route: road.geometry,
          p_context: {
            restaurantId: restaurants[0].id,
            origin: {
              latitude: restaurants[0].latitude,
              longitude: restaurants[0].longitude,
            },
            destination: {
              latitude: address.latitude,
              longitude: address.longitude,
            },
          },
        },
        null,
        true,
      );
      res.status(201).json(Array.isArray(quote) ? quote[0] : quote);
    }),
  );
  app.post(
    "/api/orders",
    role("customer"),
    run(async (req, res) => {
      if (req.body.paymentMethod !== "cash_on_delivery")
        throw new ApiError(409, "Mobile money is not activated.");
      const order = await db.rpc(
        "checkout",
        {
          p_quote: uuid(req.body.quoteId),
          p_key: uuid(req.headers["idempotency-key"]),
          p_method: req.body.paymentMethod,
        },
        req.token,
      );
      res.status(201).json(Array.isArray(order) ? order[0] : order);
    }),
  );
  app.get(
    "/api/orders",
    run(async (req, res) =>
      res.json(
        await db.rows(
          "orders",
          "select=*,order_items(*)&order=created_at.desc&limit=200",
          req.token,
        ),
      ),
    ),
  );
  app.get(
    "/api/orders/:id",
    run(async (req, res) => {
      const id = uuid(req.params.id);
      const rows = await db.rows(
        "orders",
        `id=eq.${id}&select=*,order_items(*),payments(*),order_events(*),restaurants(name,latitude,longitude)`,
        req.token,
      );
      if (!rows[0]) throw new ApiError(404, "Order not found.");
      const locations = await db.rows(
        "rider_locations",
        `order_id=eq.${id}&select=*`,
        req.token,
      );
      res.json({
        ...rows[0],
        location: locations[0] || null,
        delivery_code: await db.rpc(
          "delivery_code",
          { p_order: id },
          req.token,
        ),
      });
    }),
  );
  app.post(
    "/api/orders/:id/status",
    run(async (req, res) => {
      const result = await db.rpc(
        "transition_order",
        {
          p_order: uuid(req.params.id),
          p_status: text(req.body.status, 30),
          p_reason: req.body.reason || "",
          p_code: req.body.code || "",
          p_cash_confirmed: req.body.cashCollected === true,
        },
        req.token,
      );
      if (result.error) throw new ApiError(409, result.error);
      res.json(result);
    }),
  );
  app.post(
    "/api/orders/:id/refund",
    role("customer"),
    run(async (req, res) =>
      res.json(
        await db.rpc(
          "request_refund",
          { p_order: uuid(req.params.id), p_reason: text(req.body.reason) },
          req.token,
        ),
      ),
    ),
  );
  app.post(
    "/api/orders/:id/location",
    role("rider"),
    run(async (req, res) => {
      if (!validPoint(req.body) || !Number.isFinite(req.body.accuracy))
        throw new ApiError(400, "Invalid GPS location.");
      await db.rpc(
        "share_location",
        {
          p_order: uuid(req.params.id),
          p_lat: req.body.latitude,
          p_lng: req.body.longitude,
          p_accuracy: req.body.accuracy,
        },
        req.token,
      );
      res.json({ ok: true });
    }),
  );
  app.delete(
    "/api/orders/:id/location",
    role("rider"),
    run(async (req, res) => {
      await db.rpc(
        "stop_location",
        { p_order: uuid(req.params.id) },
        req.token,
      );
      res.json({ ok: true });
    }),
  );
  app.get(
    "/api/restaurant-owner/restaurants",
    role("restaurant_owner"),
    run(async (req, res) =>
      res.json(
        await db.rows(
          "restaurants",
          "owner_id=eq." + req.user.id + "&select=*",
          req.token,
        ),
      ),
    ),
  );
  app.get(
    "/api/restaurant-owner/menu",
    role("restaurant_owner"),
    run(async (req, res) =>
      res.json(
        await db.rows(
          "menu_items",
          "select=*,restaurants!inner(owner_id)&restaurants.owner_id=eq." +
            req.user.id +
            "&order=name",
          req.token,
        ),
      ),
    ),
  );
  app.put(
    "/api/restaurant-owner/availability",
    role("restaurant_owner"),
    run(async (req, res) => {
      if (typeof req.body.available !== "boolean")
        throw new ApiError(400, "Availability is required.");
      await db.rpc(
        "set_restaurant_availability",
        {
          p_restaurant: uuid(req.body.restaurantId),
          p_available: req.body.available,
        },
        req.token,
      );
      res.json({ ok: true });
    }),
  );
  app.post(
    "/api/restaurant-owner/menu",
    role("restaurant_owner"),
    run(async (req, res) => {
      const b = req.body;
      res.json(
        await db.rpc(
          "save_menu",
          {
            p_id: b.id ? uuid(b.id) : null,
            p_restaurant: uuid(b.restaurantId),
            p_name: text(b.name, 100),
            p_category: text(b.category, 80),
            p_description: b.description || "",
            p_image: text(b.image, 2000),
            p_price: integer(b.price, 1, 10000000),
            p_available: b.available === true,
          },
          req.token,
        ),
      );
    }),
  );
  app.get("/api/notifications", run(async (req, res) => {
    const [orderNotifications, paymentNotifications] = await Promise.all([
      db.rows("notifications", "select=*&order=created_at.desc&limit=50", req.token),
      db.rows("famipay_transaction_notifications",
        "select=id,payment_id,event_type,created_at&user_id=eq." + uuid(req.user.id) + "&order=created_at.desc&limit=50",
        null, true),
    ]);
    const paymentMessages = {
      deposit_initiated: "Sandbox deposit initiated",
      withdrawal_initiated: "Sandbox withdrawal initiated",
      payment_pending: "Sandbox payment pending",
      deposit_successful: "Sandbox deposit successful",
      deposit_failed: "Sandbox deposit failed",
      deposit_expired: "Sandbox deposit expired",
      withdrawal_successful: "Sandbox withdrawal successful",
      withdrawal_failed: "Sandbox withdrawal failed",
      withdrawal_expired: "Sandbox withdrawal expired",
      requires_otp: "Payment authorization required",
    };
    const merged = [
      ...orderNotifications,
      ...paymentNotifications.map(item => ({
        ...item,
        message: paymentMessages[item.event_type] || "Sandbox payment update",
        sandbox: true,
        is_read: false,
      })),
    ];
    res.set("Cache-Control", "no-store");
    res.json(merged.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 50));
  }));
  app.get("/api/wallet", role("customer"), run(async (req, res) => {
    const wallet = await db.rpc("famipay_sandbox_wallet_balance", {
      p_user: req.user.id,
    }, null, true);
    res.set("Cache-Control", "no-store").json(wallet || {
      available: 0, reserved: 0, currency: "XAF", sandbox: true,
    });
  }));
  app.get("/api/transactions", role("customer"), run(async (req, res) => {
    let [rows, transfers] = await Promise.all([
      db.rows("famipay_payment_intents",
        "select=id,user_id,direction,service,operator,recipient,amount,fee,famipay_fee,provider_fee,balance_before,balance_after,currency,status,provider_reference,provider_operation_id,client_reference,environment,created_at&user_id=eq." +
        uuid(req.user.id) + "&direction=in.(deposit,withdrawal)&order=created_at.desc&limit=50", null, true),
      db.rpc("famipay_sandbox_transfer_history", {
        p_user: req.user.id,
      }, null, true),
    ]);
    // Refresh provider-backed pending rows before returning transaction history.
    // This prevents a completed/declined payout from remaining stale in the UI.
    rows = await Promise.all(rows.map(async row => {
      if (!sandboxPaymentsEnabled || !row.provider_operation_id ||
          !["pending", "processing", "requires_otp", "reconciliation_required"].includes(row.status)) return row;
      try {
        return await refreshProviderPayment({ ...row, user_id: req.user.id });
      } catch (error) {
        console.warn("Mobile money history status refresh failed", {
          paymentId: /^[0-9a-f-]{36}$/i.test(row.id || "") ? row.id : undefined,
          status: Number(error?.status) || 500,
        });
        return row;
      }
    }));
    const payments = rows.map(row => ({
      ...row,
      fee: row.famipay_fee ?? row.fee,
      famipay_fee: row.famipay_fee ?? row.fee,
      recipient: String(row.recipient || "").length > 4 ? "••••" + String(row.recipient).slice(-4) : "••••",
      total_debit: row.direction === "withdrawal" ? row.amount + row.fee : row.amount,
      sandbox: row.environment === "test",
    }));
    const items = [...payments, ...(Array.isArray(transfers) ? transfers : [])]
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .slice(0, 50);
    res.set("Cache-Control", "no-store");
    res.json(items);
  }));

  async function ownedPayment(userId, paymentId) {
    const result = await db.rpc("famipay_sandbox_owned_payment", {
      p_user: userId, p_payment_id: paymentId,
    }, null, true);
    if (!result?.payment) throw new ApiError(404, "Payment was not found.");
    return result.payment;
  }
  async function notifyPayment(payment) {
    if (!payment?.id || !payment.user_id) return;
    const status = payment.status;
    if (!['pending','processing','requires_otp','succeeded','successful','failed','expired','cancelled','rejected','reconciliation_required'].includes(status)) return;
    try {
      await notificationService.create({customerId:payment.user_id,category:'transaction',
        eventType:'mobile_money_'+status,translationKey:'notifications.mobile_money.'+status,
        params:{amount:Number(payment.amount),currency:'XAF',direction:payment.direction,operator:payment.operator},
        relatedReference:payment.id,dedupeKey:'mobile-money:'+payment.id+':'+status});
    } catch(error) { console.warn('Mobile money notification failed',{status:Number(error?.status)||500}); }
  }
  async function settleProviderOperation(operation) {
    return db.rpc("famipay_sandbox_settle_provider_operation", {
      p_provider_id: operation.id,
      p_status: operation.status,
      p_amount: operation.amount,
      p_fee: operation.fee,
      p_currency: operation.currency,
      p_operator: operation.operator,
      p_country: operation.country,
      p_client_reference: operation.clientReference,
      p_recipient: operation.phone,
      p_livemode: operation.livemode,
      p_event_id: null,
    }, null, true);
  }
  async function refreshProviderPayment(payment) {
    if (!payment.provider_operation_id ||
      !["pending", "processing", "requires_otp", "reconciliation_required"].includes(payment.status))
      return payment;
    const operation = payment.direction === "deposit"
      ? await monerails.getCollection(payment.provider_operation_id)
      : await monerails.getPayout(payment.provider_operation_id);
    await settleProviderOperation(operation);
    return ownedPayment(payment.user_id, payment.id);
  }
  async function verifyPaymentPin(userId, pin) {
    if (typeof pin !== "string" || !/^\d{6}$/.test(pin))
      throw new ApiError(400, "Payment PIN must contain six digits.");
    if (typeof env.FAMINA_PIN_PEPPER !== "string" || Buffer.byteLength(env.FAMINA_PIN_PEPPER) < 32)
      throw new ApiError(503, "Payment PIN authorization is not configured.");
    const record = await db.rpc("famipay_pin_attempt", { p_user: userId }, null, true);
    if (!record || record.allowed !== true) throw new ApiError(429, "Payment PIN is locked. Try again later.");
    if (!/^[a-f0-9]{128}$/.test(record.pin_hash || "") ||
      !/^[a-f0-9]{32}$/.test(record.pin_salt || ""))
      throw new ApiError(409, "Payment PIN is unavailable.");
    const hash = await scrypt(
      crypto.createHmac("sha256", env.FAMINA_PIN_PEPPER).update(pin).digest(),
      Buffer.from(record.pin_salt, "hex"), 64,
      { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
    );
    if (!crypto.timingSafeEqual(hash, Buffer.from(record.pin_hash, "hex")))
      throw new ApiError(403, "Incorrect payment PIN.");
    return record.pin_hash;
  }
  app.post("/api/payments/:provider", role("customer"), run(async (req, res) => {
    await requireVerifiedIdentity(req.user.id);
    if (!["moov_money","airtel_money"].includes(req.params.provider))
      throw new ApiError(404, "This payment provider is not available.");
    if (!paymentQuotesEnabled && !sandboxPaymentsEnabled)
      throw new ApiError(503, "Moov Money sandbox payments are not configured.");
    const direction = req.body.direction;
    if (!["deposit", "withdrawal"].includes(direction))
      throw new ApiError(400, "Choose deposit or withdrawal.");
    if (direction === "deposit" && !paymentQuotesEnabled)
      throw new ApiError(503, "Payment quotes are unavailable until the server fee schedule and settlement database are configured.");
    if (direction !== "deposit" && !sandboxPaymentsEnabled)
      throw new ApiError(503, "Moov Money sandbox payments are not configured.");
    const amount = direction === 'deposit' ? integer(req.body.amount, 50, Number.MAX_SAFE_INTEGER) : integer(req.body.amount, 100, 1000000);
    const operator = req.params.provider === "airtel_money" ? "AIRTEL" : "MOOV";
    const fee = paymentFee(direction, amount);
    if (fee === null || (direction === "deposit" && amount <= fee))
      throw new ApiError(400, "The payment amount is not supported.");
    const phone = chadPhone(req.body.phone);
    if (!phone) throw new ApiError(400, "Enter a valid Chad mobile number.");
    if (sandboxPaymentsEnabled) await monerails.assertOperatorSupported(operator);
    const customerName = displayName(req.user);
    const recipientName = direction === "withdrawal"
      ? text(req.body.recipient_name, 80)
      : customerName;
    if (recipientName.length < 2)
      throw new ApiError(409, "Complete your account name before making a payment.");
    const idempotencyKey = req.get("Idempotency-Key");
    if (typeof idempotencyKey !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idempotencyKey))
      throw new ApiError(400, "A unique transaction key is required.");
    const payment = await db.rpc("famipay_sandbox_create_intent", {
      p_user: req.user.id,
      p_direction: direction,
      p_amount: amount,
      p_fee: fee,
      p_recipient: phone,
      p_idempotency_key: idempotencyKey,
      p_operator: operator,
    }, null, true);
    const totalDebit = direction === "withdrawal" ? amount + fee : amount;
    res.status(201).set("Cache-Control", "no-store").json({
      payment: paymentView(payment),
      quote: {
        amount, fee, famipay_fee: fee, provider_fee: payment.provider_fee ?? null, provider_fee_estimate: providerFeeEstimate(env, operator, direction, amount), currency: "XAF", total_debit: totalDebit,
        wallet_credit: direction === "deposit" ? amount - fee : null,
      },
      provider_enabled: sandboxPaymentsEnabled,
      sandbox: true,
    });
  }));
  app.post("/api/payments/:paymentId/authorize", role("customer"), run(async (req, res) => {
    await requireVerifiedIdentity(req.user.id);
    if (!sandboxPaymentsEnabled)
      throw new ApiError(503, "Moov Money sandbox payments are not configured.");
    const paymentId = uuid(req.params.paymentId);
    const current = await ownedPayment(req.user.id, paymentId);
    if (current.status !== "initiated") {
      res.set("Cache-Control", "no-store").json({ payment: paymentView(current), sandbox: true });
      return;
    }
    const recipientName = current.direction === "withdrawal"
      ? text(req.body.recipient_name, 80)
      : displayName(req.user);
    if (recipientName.length < 2)
      throw new ApiError(409, "Complete your account name before making a payment.");
    const pinHash = await verifyPaymentPin(req.user.id, req.body.payment_pin);
    await db.rpc("famipay_sandbox_authorize_payment", {
      p_user: req.user.id, p_payment_id: paymentId, p_expected_pin_hash: pinHash,
    }, null, true);
    const claimed = await db.rpc("famipay_sandbox_claim_payment", {
      p_user: req.user.id, p_payment_id: paymentId,
    }, null, true);
    if (!claimed?.claimed) {
      res.status(409).set("Cache-Control", "no-store").json({
        payment: paymentView(claimed?.payment), sandbox: true,
      });
      return;
    }
    const payment = claimed.payment;
    const fee = payment.fee;
    let stage = "provider_submission";
    try {
      const providerOperation = payment.direction === "deposit"
        ? await monerails.createCollection({
          operator: payment.operator, amount: payment.amount, phone: payment.recipient, customerName: recipientName,
          clientReference: payment.client_reference,
          idempotencyKey: payment.idempotency_key,
          metadata: { famipay_payment_id: payment.id, sandbox: true },
        })
        : await monerails.createPayout({
          operator: payment.operator, amount: payment.amount, phone: payment.recipient,
          recipientName,
          clientReference: payment.client_reference,
          idempotencyKey: payment.idempotency_key,
          metadata: { famipay_payment_id: payment.id, sandbox: true },
        });
      stage = "provider_registration";
      const registered = await db.rpc("famipay_sandbox_register_provider_operation", {
        p_payment_id: payment.id,
        p_provider_id: providerOperation.id,
        p_status: providerOperation.status,
        p_amount: providerOperation.amount,
        p_fee: providerOperation.fee,
        p_currency: providerOperation.currency,
        p_operator: providerOperation.operator,
        p_country: providerOperation.country,
        p_client_reference: providerOperation.clientReference,
        p_recipient: providerOperation.phone,
        p_livemode: providerOperation.livemode,
      }, null, true);
      if (registered?.registered === false) {
        res.status(202).set("Cache-Control", "no-store").json({
          payment: paymentView(await ownedPayment(req.user.id, payment.id)),
          sandbox: true, reconciliation_required: true,
        });
        return;
      }
      stage = "event_reconciliation";
      const events = await db.rows("famipay_monerails_sandbox_events",
        "select=event_id&provider_id=eq." + providerOperation.id +
        "&processing_status=in.(received,unmatched,retry)&limit=20", null, true);
      for (const event of events)
        await db.rpc("famipay_sandbox_reconcile_event", { p_event_id: event.event_id }, null, true);
      if (["succeeded", "failed", "expired"].includes(providerOperation.status)) {
        stage = "provider_verification";
        const verified = payment.direction === "deposit"
          ? await monerails.getCollection(providerOperation.id)
          : await monerails.getPayout(providerOperation.id);
        await settleProviderOperation(verified);
      }
      const updated = await ownedPayment(req.user.id, payment.id);
      await notifyPayment(updated);
      res.status(202).set("Cache-Control", "no-store").json({
        payment: paymentView(updated), sandbox: true,
      });
    } catch (error) {
      console.warn("Moov sandbox authorization failed", { stage, status: Number(error?.status) || 500 });
      const definitiveProviderRejections = new Set([
        "operator_unsupported", "country_unsupported", "currency_unsupported", "phone_invalid",
        "test_phone_required", "permission_denied", "rate_limited", "balance_insufficient",
        "recipient_invalid", "provider_insufficient_funds", "provider_unavailable", "resource_missing",
      ]);
      // Only a definitive rejection during submission can release the reservation.
      // Errors during registration or verification may follow an accepted payout.
      const declined = Number(error?.status) === 402 && error?.code === "provider_declined";
      if (stage === "provider_submission" && (error?.submissionNotSent === true || declined || definitiveProviderRejections.has(error?.code))) {
        try {
          const rejected = await db.rpc("famipay_sandbox_reject_submission", {
            p_payment_id: payment.id,
            p_error_code: /^[a-z][a-z0-9_]{0,63}$/.test(error?.code || "")
              ? error.code
              : "operator_validation_unavailable",
          }, null, true);
          if (rejected?.rejected === true && rejected.payment) {
            await notifyPayment(rejected.payment);
            res.status(200).set("Cache-Control", "no-store").json({
              payment: paymentView(rejected.payment),
              sandbox: true,
              message: error.message || "The provider rejected the payment request. No provider transaction was created.",
            });
            return;
          }
        } catch (rejectionError) {
          console.warn("Rejected sandbox payment could not be released", {
            status: Number(rejectionError?.status) || 500,
          });
        }
      }
      await db.rpc("famipay_sandbox_mark_uncertain", {
        p_payment_id: payment.id, p_error_code: "provider_request_failed",
      }, null, true);
      await notifyPayment({...payment,status:"reconciliation_required"});
      const held = await ownedPayment(req.user.id, payment.id);
      res.status(202).set("Cache-Control", "no-store").json({
        payment: paymentView(held), sandbox: true, reconciliation_required: true,
        message: "The provider outcome is uncertain. This payment is held for reconciliation; do not retry it.",
      });
    }
  }));
  app.get("/api/payments/:paymentId", role("customer"), run(async (req, res) => {
    const payment = await ownedPayment(req.user.id, uuid(req.params.paymentId));
    let updated = payment;
    if (sandboxPaymentsEnabled && (payment.provider_operation_id ||
      (payment.direction === "deposit" && payment.status === "reconciliation_required"))) {
      try {
        if (!updated.provider_operation_id) {
          const operation = await monerails.findCollection({
            clientReference: updated.client_reference, amount: updated.amount, phone: updated.recipient,
          });
          if (operation) {
            await db.rpc("famipay_sandbox_register_provider_operation", {
              p_payment_id: updated.id, p_provider_id: operation.id, p_status: operation.status,
              p_amount: operation.amount, p_fee: operation.fee,
              p_currency: operation.currency, p_operator: operation.operator, p_country: operation.country,
              p_client_reference: operation.clientReference, p_recipient: operation.phone, p_livemode: operation.livemode,
            }, null, true);
            updated = await ownedPayment(req.user.id, updated.id);
          }
        }
        updated = await refreshProviderPayment(updated);
      } catch {
        throw new ApiError(503, "Payment status is temporarily unavailable; no new payment was created.");
      }
    }
    await notifyPayment(updated);
    res.set("Cache-Control", "no-store").json({
      payment: paymentView(updated), sandbox: true,
    });
  }));
  app.get(
    "/api/admin/identity-verifications",
    role("admin"),
    run(async (req, res) =>
      res.json(
        await db.rows(
          "identity_verifications",
          "status=in.(submitted,approved,rejected,changes_requested)&select=id,user_id,document_type,status,provider_status,document_check_passed,liveness_check_passed,face_match_passed,face_match_score,manual_review,manual_document_verified,manual_liveness_verified,manual_face_match_verified,manual_review_note,manual_reviewed_by,manual_reviewed_at,submitted_at,review_note,reviewed_at,requested_fields,correction_note,created_at&order=created_at.desc&limit=500",
          req.token,
        ),
      ),
    ),
  );
  app.get(
    "/api/admin/identity-verifications/:id/documents",
    role("admin"),
    run(async (req, res) => {
      const id = uuid(req.params.id);
      const rows = await db.rows(
        "identity_verifications",
        `id=eq.${id}&select=id,user_id,document_type,document_front_path,document_back_path,liveness_paths,status,submitted_at,reviewed_at,review_note,provider_status,requested_fields,correction_note,manual_review,manual_document_verified,manual_liveness_verified,manual_face_match_verified,manual_review_note`,
        req.token,
      );
      const verification = rows[0];
      if (!verification || !["submitted", "approved", "rejected", "changes_requested"].includes(verification.status))
        throw new ApiError(404, "Verification documents not found.");
      const prefix = `${verification.user_id}/${verification.id}/`;
      const paths = [verification.document_front_path, verification.document_back_path, ...(verification.liveness_paths || [])].filter(Boolean);
      if (paths.length < 2 || paths.some(path => typeof path !== "string" || !path.startsWith(prefix))) throw new ApiError(503,"Verification documents are unavailable.");
      const urls = await Promise.all(paths.map(path => identitySignedUrl(path,300)));
      const docs = Object.fromEntries(paths.map((path,i)=>[path.slice(prefix.length),urls[i]]));
      res.set("Cache-Control","no-store").json({front:docs["front.jpg"],back:docs["back.jpg"],liveness:{face:docs["face.jpg"],blink:docs["blink.jpg"],turn_left:docs["turn-left.jpg"],turn_right:docs["turn-right.jpg"]}});
    }),
  );
  app.get("/api/admin/identity-verifications/:id/details", role("admin"), run(async (req, res) => {
    const id = uuid(req.params.id);
    const rows = await db.rows("identity_verifications", `id=eq.${id}&select=id,user_id,document_type,status,provider_status,document_check_passed,liveness_check_passed,face_match_passed,face_match_score,manual_review,manual_document_verified,manual_liveness_verified,manual_face_match_verified,manual_review_note,manual_reviewed_by,manual_reviewed_at,submitted_at,reviewed_at,review_note,requested_fields,correction_note,created_at,updated_at`, null, true);
    const verification = rows[0];
    if (!verification) throw new ApiError(404, "Verification record not found.");
    const [audit, revisions] = await Promise.all([
      db.rows("identity_verification_audit", `verification_id=eq.${id}&select=id,actor_id,event,detail,created_at&order=created_at.asc&limit=200`, null, true),
      db.rows("famipay_kyc_profile_revisions", `verification_id=eq.${id}&customer_id=eq.${encodeURIComponent(verification.user_id)}&select=encrypted_profile,nonce,auth_tag,verification_id&limit=1`, null, true),
    ]);
    let personalInformation = null;
    if (revisions?.[0]) personalInformation = require("./kyc-cardholder-profile").decryptProfile({ ...revisions[0], identity_verification_id: revisions[0].verification_id }, env);
    res.set("Cache-Control", "no-store").json({ verification, personal_information: personalInformation, history: audit || [] });
  }));
  app.post(
    "/api/admin/identity-verifications/:id/review",
    role("admin"),
    run(async (req, res) => {
      const decision = req.body.decision;
      const note = req.body.note;
      const manualEvidence = req.body.manual_evidence && typeof req.body.manual_evidence === "object" && !Array.isArray(req.body.manual_evidence) ? req.body.manual_evidence : {};
      if (
        !["approved", "rejected", "changes_requested"].includes(decision) ||
        (["rejected", "changes_requested"].includes(decision) && (typeof note !== "string" || !note.trim())) ||
        (note !== undefined && (typeof note !== "string" || note.length > 1000)) ||
        (decision === "changes_requested" && (!Array.isArray(req.body.requested_fields) || !req.body.requested_fields.length || req.body.requested_fields.length > 30 || req.body.requested_fields.some(field => typeof field !== "string" || !/^[a-z][a-z0-9_]{0,63}$/.test(field))))
      )
        throw new ApiError(400, "Choose a decision and provide a reason when rejecting.");
      const verificationId = uuid(req.params.id);
      const record = (await db.rows("identity_verifications", `id=eq.${verificationId}&select=id,user_id,status,provider_status,document_check_passed,liveness_check_passed,face_match_passed,document_front_path,document_back_path,document_type,liveness_paths&limit=1`, null, true))[0];
      if (!record) throw new ApiError(404, "Verification record not found.");
      if (record.status === "approved" && decision === "approved") {
        res.set("Cache-Control", "no-store").json({id: verificationId, status: "approved", manual_review: record.provider_status !== "passed" || record.document_check_passed !== true || record.liveness_check_passed !== true || record.face_match_passed !== true, already_reviewed: true});
        return;
      }
      if (record.status !== "submitted") throw new ApiError(409, "This verification is no longer awaiting review. Refresh the review queue to see its current status.");
      const completeEvidence = Boolean(record.document_front_path && (record.document_type !== "td_national_id" || record.document_back_path) && record.liveness_paths?.length);
      if (decision === "approved" && !completeEvidence) throw new ApiError(409, "Complete identity document and liveness evidence is required before approval.");
      const automatedChecksPassed = record.provider_status === "passed" && record.document_check_passed === true && record.liveness_check_passed === true && record.face_match_passed === true;
      const manualReview = decision === "approved" && !automatedChecksPassed;
      if (manualReview && (
        manualEvidence.document_verified !== true ||
        manualEvidence.liveness_verified !== true ||
        manualEvidence.face_match_verified !== true ||
        typeof note !== "string" || !note.trim()
      )) throw new ApiError(400, "Manual approval requires all three administrator checks and a review note.");
      const result = await db.rpc("identity_review", {
        p_reviewer_id: req.user.id,
        p_verification_id: verificationId, p_decision: decision, p_note: note?.trim() || null,
        p_requested_fields: decision === "changes_requested" ? req.body.requested_fields : [],
        p_manual_review: manualReview,
        p_manual_document_verified: manualReview && manualEvidence.document_verified === true,
        p_manual_liveness_verified: manualReview && manualEvidence.liveness_verified === true,
        p_manual_face_match_verified: manualReview && manualEvidence.face_match_verified === true,
      }, null, true);
      if (decision === "changes_requested") {
        try {
          await notificationService.create({
            customerId: result.user_id || (await db.rows("identity_verifications", `id=eq.${verificationId}&select=user_id&limit=1`, null, true))[0]?.user_id,
            category: "account",
            eventType: "identity_update_requested",
            translationKey: "notifications.identity.update_requested",
            params: { correction_message: note.trim(), requested_fields: req.body.requested_fields.join(", "), action: "edit_kyc" },
            relatedReference: verificationId,
            dedupeKey: "identity-update:" + verificationId + ":" + crypto.randomUUID(),
          });
        } catch (error) { console.warn("KYC correction notification delivery failed", { status: Number(error?.status) || 500 }); }
      }
      res.set("Cache-Control", "no-store").json(result);
    }),
  );
  app.get("/api/admin/seasonal-icons", role("admin"), run(async (req, res) => {
    const [icons, currentRows] = await Promise.all([
      db.rows("famipay_seasonal_icon", "select=icon_key,asset_path,asset_url,active,starts_at,ends_at,updated_at&order=icon_key.asc", req.token),
      db.rpc("famipay_seasonal_icon_current", {}, req.token),
    ]);
    res.set("Cache-Control", "no-store").json({
      icons, current: Array.isArray(currentRows) ? currentRows[0] : currentRows,
      timezone: "Africa/Ndjamena",
    });
  }));
  app.post("/api/admin/seasonal-icons/:key/activate", role("admin"), run(async (req, res) => {
    const key = seasonalIconKey(req.params.key);
    const result = await db.rpc("famipay_seasonal_icon_activate", { p_icon_key: key }, req.token);
    res.set("Cache-Control", "no-store").json({ icon: Array.isArray(result) ? result[0] : result });
  }));
  app.post("/api/admin/seasonal-icons/:key/schedule", role("admin"), run(async (req, res) => {
    const key = seasonalIconKey(req.params.key);
    const startsAt = seasonalTimestamp(req.body?.starts_at, "starts_at");
    const endsAt = seasonalTimestamp(req.body?.ends_at, "ends_at");
    if (new Date(startsAt) >= new Date(endsAt)) throw new ApiError(400, "Start date must be before end date.");
    const result = await db.rpc("famipay_seasonal_icon_schedule", {
      p_icon_key: key, p_starts_at: startsAt, p_ends_at: endsAt,
    }, req.token);
    res.set("Cache-Control", "no-store").json({ icon: Array.isArray(result) ? result[0] : result, timezone: "Africa/Ndjamena" });
  }));
  app.post("/api/admin/seasonal-icons/:key/reset", role("admin"), run(async (req, res) => {
    const key = seasonalIconKey(req.params.key);
    const result = await db.rpc("famipay_seasonal_icon_reset", { p_icon_key: key }, req.token);
    res.set("Cache-Control", "no-store").json({ icon: Array.isArray(result) ? result[0] : result });
  }));
  const adminTables = new Set([
    "admin_audit",
    "profiles",
    "restaurants",
    "menu_items",
    "orders",
    "payments",
    "refunds",
    "delivery_zones",
  ]);
  app.get(
    "/api/admin/:table",
    role("admin"),
    run(async (req, res) => {
      if (!adminTables.has(req.params.table))
        throw new ApiError(404, "Resource not found.");
      res.json(
        await db.rows(req.params.table, "select=*&limit=500", req.token),
      );
    }),
  );
  app.post(
    "/api/admin/actions",
    role("admin"),
    run(async (req, res) =>
      res.json(
        await db.rpc(
          "admin_action",
          {
            p_action: text(req.body.action, 40),
            p_id: req.body.id ? uuid(req.body.id) : null,
            p_data: req.body.data || {},
          },
          req.token,
        ),
      ),
    ),
  );
  app.use((req, res) =>
    res.status(404).json({ code: "not_found", message: "Endpoint not found." }),
  );
  app.use((error, req, res, next) => {
    const status = error.status || 500;
    const code = error.type === "entity.parse.failed"
      ? "invalid_json"
      : error.type === "entity.too.large"
        ? "payload_too_large"
        : error.code && /^[a-z][a-z0-9_]{1,39}$/.test(error.code)
          ? error.code
          : apiErrorCode(status, error.field);
    res.status(status).json({
      code,
      message:
        status === 500
          ? "Request could not be completed."
          : error.type === "entity.parse.failed"
            ? "Invalid JSON request."
            : error.message,
      ...(error.field ? { field: error.field } : {}),
    });
  });
  return app;
}
module.exports = { createApp };
