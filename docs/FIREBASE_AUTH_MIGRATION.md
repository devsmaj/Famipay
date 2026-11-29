# Firebase Authentication migration status

## Implemented in this repository

- Firebase Web Auth is loaded by the GitHub Pages frontend and Android web bundle.
- Email/password registration and login, email verification/resend, password recovery, and Chad (+235) phone OTP are implemented without Google sign-in.
- Firebase ID tokens are verified server-side by Firebase Admin with revocation checks when Render credentials are configured.
- A unique `firebase_uid` to existing Supabase customer UUID bridge is added by `202611290002_firebase_identity_mapping.sql`.
- Render mints a five-minute Supabase JWT for the explicitly mapped customer UUID, preserving existing Supabase RLS and all wallet, transaction, PIN, identity, and storage ownership rules.
- Firebase tokens are not copied to localStorage. Native storage rejects unsupported keys and has no insecure legacy fallback.
- Existing Supabase users, tables, storage buckets, balances, transactions, PINs, and identity records are not deleted or migrated.

## Safety boundaries

A Firebase identity is never attached to a customer solely because an email address or phone number matches. Existing-customer migration requires an explicit authenticated link flow with proof of control of both identities. The database mapping has unique constraints for both Firebase UID and customer UUID, and protected tables remain denied to anonymous/authenticated direct access.

## Required external configuration

Render must receive `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_PROJECT_ID`, and `SUPABASE_JWT_SECRET` as secure environment variables in addition to the existing Supabase settings. Run the additive Supabase migration before enabling Firebase traffic. Enable only Email/Password and Phone providers in Firebase Console, keep Google disabled, configure authorized domains/action URLs, and register fictional phone numbers for simulated SMS tests.

Android requires the actual Firebase Console-generated `google-services.json` for the observed application IDs (`com.famipay.app` release and `com.famipay.app.preview` debug). The repository does not invent or contain signing fingerprints, release keys, or that generated file.

## Verification status

Backend automated tests: 113/113 passed. Android build and tests: 21/21 passed. Live Firebase flows, real SMS delivery, Render secret provisioning, Supabase migration execution against production, release signing, and GitHub Pages deployment were not run in this sandbox and must not be represented as complete until performed with the external configuration.
