const {createApp}=require('./platform/app');
const app=createApp();
app.listen(process.env.PORT||3001,'0.0.0.0',()=>{
  console.log('FA-MINNA Express API started. Live payments disabled.');
  console.log('Secure service readiness:', {
    database: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
    firebaseAdmin: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_USE_APPLICATION_DEFAULT === 'true' || process.env.GOOGLE_APPLICATION_CREDENTIALS),
    supabaseJwt: typeof process.env.SUPABASE_JWT_SECRET === 'string' && process.env.SUPABASE_JWT_SECRET.length >= 32,
    supabaseServiceRole: typeof process.env.SUPABASE_SERVICE_ROLE_KEY === 'string' && process.env.SUPABASE_SERVICE_ROLE_KEY.length > 0,
    paymentPin: typeof process.env.FAMINA_PIN_PEPPER === 'string' && process.env.FAMINA_PIN_PEPPER.length >= 32,
  });
});
