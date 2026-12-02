const { createApp } = require('./platform/app');
const { initFirebaseAdmin } = require('./platform/firebase-auth');
const { createSupabase } = require('./platform/supabase');
const { mountVirtualCardRoutes } = require('./platform/virtual-card-routes');
const { mountKycCardholderProfileRoutes } = require('./platform/kyc-cardholder-profile');

const env = process.env;
const db = createSupabase(env);
const app = createApp({ env, db });

// Keep this private KYC endpoint before the API catch-all and card routes.
mountKycCardholderProfileRoutes(app, { env, db });
mountVirtualCardRoutes(app, { env, db });

app.listen(env.PORT || 3001, '0.0.0.0', () => {
  let firebaseAdminReady = false;
  try {
    firebaseAdminReady = Boolean(initFirebaseAdmin(env));
  } catch (error) {
    console.error('Firebase Admin initialization failed:', error.message);
  }
  console.log('FA-MINNA Express API started. Live payments disabled.', {
    firebaseAdminReady,
    cardSandboxEnabled: env.MONERAILS_MODE === 'test' && env.FAMIPAY_SANDBOX_CARDS === 'true',
  });
});
