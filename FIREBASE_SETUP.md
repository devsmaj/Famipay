# Firebase Authentication setup

The web and Android-facing auth screens now use Firebase Authentication for email/password, email verification, password recovery, and Chad (+235) phone OTP. Google sign-in is not enabled. Firebase is used only for authentication; Supabase PostgreSQL, Supabase Storage, Render authorization, wallet balances, transactions, payment PINs, and identity records remain unchanged.

## Required Render environment variables

Configure these values in Render only; never commit them:

- `FIREBASE_SERVICE_ACCOUNT_JSON`: the Firebase Admin service-account JSON for project `project-7ad92958-9f96-47a3-8f5`.
- `FIREBASE_PROJECT_ID=project-7ad92958-9f96-47a3-8f5`.
- `SUPABASE_JWT_SECRET`: the Supabase project JWT secret, used only to mint five-minute RLS-compatible tokens after Firebase verification.
- Existing `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` remain required.

Run the additive migration `supabase/migrations/202611290002_firebase_identity_mapping.sql` before enabling Firebase traffic. It creates a unique Firebase UID-to-customer mapping and does not delete or migrate existing Supabase users or financial records.

The Render backend verifies Firebase ID tokens with revocation checks, resolves only an explicit UID mapping, and uses a short-lived Supabase JWT whose subject is the mapped customer UUID. It never links an account using email or phone matching alone. New Firebase users are provisioned as customer profiles; existing customers require an explicit authenticated linking flow before their legacy customer UUID can be used.

## Firebase Console

Enable Email/Password and Phone providers, keep Google disabled, configure the GitHub Pages verification/reset action URLs, add Firebase fictional phone numbers for test-only SMS flows, and configure the authorized domains used by GitHub Pages and local development. Fictional phone numbers simulate verification and do not send real SMS.

## Android

The application IDs are `com.famipay.app` for release and `com.famipay.app.preview` for debug. The repository deliberately contains no `google-services.json`, release keystore, or signing fingerprints. Obtain debug SHA-1/SHA-256 with `mobile/android/gradlew signingReport` in an Android SDK environment, obtain release fingerprints from the actual CI keystore, register the matching Firebase Android apps, then place the downloaded `google-services.json` at `mobile/android/app/google-services.json`. Do not hand-author it or commit private signing keys/service-account credentials.

## Checks run

`npm test` passes 113/113 backend tests. `npm --prefix mobile run build` and `npm --prefix mobile test` pass 21/21 mobile tests. Live Firebase registration, verification, password reset, fictional SMS, Render deployment, Supabase migration execution, and GitHub Pages deployment still require the external console/deployment configuration above and were not claimed as live-tested here.
