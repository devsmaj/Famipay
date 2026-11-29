const crypto = require("node:crypto");
const { getApps, initializeApp, cert, applicationDefault } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { ApiError } = require("./supabase");

function initFirebaseAdmin(env = process.env) {
  if (getApps().length) return getAuth();
  let credential;
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    let serviceAccount;
    try { serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON); }
    catch { throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must be valid JSON."); }
    credential = cert(serviceAccount);
  } else if (env.GOOGLE_APPLICATION_CREDENTIALS || env.FIREBASE_USE_APPLICATION_DEFAULT === "true") {
    credential = applicationDefault();
  } else {
    return null;
  }
  initializeApp({ credential, projectId: env.FIREBASE_PROJECT_ID || undefined });
  return getAuth();
}

function mintSupabaseToken(customerId, env = process.env) {
  const secret = env.SUPABASE_JWT_SECRET;
  if (typeof secret !== "string" || secret.length < 32)
    throw new ApiError(503, "Firebase account authorization is not configured.");
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    aud: "authenticated", role: "authenticated", sub: customerId,
    iat: now, exp: now + 300,
  })).toString("base64url");
  const input = `${header}.${payload}`;
  const signature = crypto.createHmac("sha256", secret).update(input).digest("base64url");
  return `${input}.${signature}`;
}

function firebaseError(error) {
  if (error?.code === "auth/id-token-expired" || error?.code === "auth/id-token-revoked")
    return new ApiError(401, "Your session has expired. Please sign in again.");
  return new ApiError(401, "Please sign in again.");
}

async function authenticateFirebase(token, { env, db }) {
  if (!token || token.length > 10000) throw new ApiError(401, "Please sign in.");
  const decoded = await verifyFirebaseToken(token, env);
  const uid = decoded.uid;
  const existing = await db.rows("firebase_identities", `firebase_uid=eq.${encodeURIComponent(uid)}&select=customer_id`, null, true);
  let customerId = existing?.[0]?.customer_id;
  if (!customerId) {
    if (!decoded.email_verified && !decoded.phone_number) throw new ApiError(403, "Verify your email address or phone number first.");
    const profile = await db.call("/rest/v1/profiles", {
      method: "POST", service: true,
      body: { name: String(decoded.name || "").trim().slice(0, 100), phone: decoded.phone_number || null, role: "customer", active: true },
      extraHeaders: { Prefer: "return=representation" },
    });
    customerId = profile?.[0]?.id;
    if (!customerId) throw new ApiError(503, "Could not create your customer account.");
    try {
      await db.call("/rest/v1/firebase_identities", {
        method: "POST", service: true,
        body: { firebase_uid: uid, customer_id: customerId },
        extraHeaders: { Prefer: "return=minimal" },
      });
    } catch (error) {
      // A concurrent request may have provisioned the identity. Resolve it without
      // ever attaching a wallet or profile by email/phone.
      const raced = await db.rows("firebase_identities", `firebase_uid=eq.${encodeURIComponent(uid)}&select=customer_id`, null, true);
      if (!raced?.[0]?.customer_id) throw error;
      customerId = raced[0].customer_id;
    }
  }
  const profiles = await db.rows("profiles", `id=eq.${encodeURIComponent(customerId)}&select=*`, null, true);
  const profile = profiles?.[0];
  if (!profile?.active) throw new ApiError(403, "Account access is disabled.");
  return {
    profile: { ...profile, email: decoded.email || null, email_verified: Boolean(decoded.email_verified), phone_verified: Boolean(decoded.phone_number) },
    supabaseToken: mintSupabaseToken(customerId, env),
    firebaseUid: uid,
  };
}

async function verifyFirebaseToken(token, env = process.env) {
  if (!token || token.length > 10000) throw new ApiError(401, "Please sign in.");
  const auth = initFirebaseAdmin(env);
  if (!auth) throw new ApiError(503, "Firebase authentication is not configured.");
  try { return await auth.verifyIdToken(token, true); }
  catch (error) { throw firebaseError(error); }
}

module.exports = { authenticateFirebase, initFirebaseAdmin, mintSupabaseToken, verifyFirebaseToken };
