const {createApp}=require('./platform/app');
const {initFirebaseAdmin}=require('./platform/firebase-auth');
const app=createApp();
app.listen(process.env.PORT||3001,'0.0.0.0',()=>{
  let firebaseAdminReady=false;
  try { firebaseAdminReady=Boolean(initFirebaseAdmin(process.env)); }
  catch(error) { console.error('Firebase Admin initialization failed:', error.message); }
  console.log('FA-MINNA Express API started. Live payments disabled.');
  console.log('Secure service readiness:', {
    database: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
    firebaseAdmin: firebaseAdminReady,
    supabaseJwt: typeof process.env.SUPABASE_JWT_SECRET === 'string' && process.env.SUPABASE_JWT_SECRET.length >= 32,
    supabaseServiceRole: typeof process.env.SUPABASE_SERVICE_ROLE_KEY === 'string' && process.env.SUPABASE_SERVICE_ROLE_KEY.length > 0,
    paymentPin: typeof process.env.FAMINA_PIN_PEPPER === 'string' && process.env.FAMINA_PIN_PEPPER.length >= 32,
  });
});
