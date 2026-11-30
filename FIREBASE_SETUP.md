# Firebase Authentication setup

The web and Android-facing auth screens now use Firebase Authentication for email/password, email verification, password recovery, and Chad (+235) phone OTP. Android uses the native Firebase Authentication SDK through Capacitor and Firebase Cloud Messaging through the native FCM SDK; native Firebase Auth persistence remains enabled and the existing encrypted Android session bridge remains fail-closed. Google sign-in is not enabled. Firebase is used only for authentication and push transport; Supabase PostgreSQL, Supabase Storage, Render authorization, wallet balances, transactions, payment PINs, and identity records remain unchanged.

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

The application IDs are `com.famipay.app` for release and `com.famipay.app.preview` for debug. The Firebase Android config must be the Firebase Console-generated file at `mobile/android/app/google-services.json` (one file may contain both Android clients). It is not present in this checkout, so Android runtime/release validation remains blocked until the supplied file is restored. Do not hand-author it or commit private signing keys/service-account credentials.

The existing preview signing keystore was retrieved from the `famipay-preview` GitHub release and verified. Register these actual fingerprints for `com.famipay.app.preview` in the Firebase Console:

- SHA-1: `A0:CD:86:5E:08:1A:39:FA:2C:44:20:1B:4D:80:E9:4A:66:C8:70:FA`
- SHA-256: `28:BC:65:E7:A0:27:87:F8:E5:8F:C0:F4:41:0A:E2:D7:2B:C7:CE:65:CE:37:90:94:F4:1B:5C:A6:5E:40:09:16`

The production `com.famipay.app` release keystore is not available in this sandbox or in the checked-in workflow, so its fingerprints must be obtained from the production CI keystore and registered separately. Do not reuse the preview certificate for production.

## Checks run

`npm test` passes 113/113 backend tests. `npm --prefix mobile run build` and `npm --prefix mobile test` pass 22/22 mobile tests. Capacitor sync includes native Firebase Auth and FCM plugins. A local Android Gradle build could not run because this sandbox has no Android SDK; CI builds also require the generated `google-services.json` and the relevant signing keystore. Live Firebase registration, verification, password reset, fictional SMS, FCM delivery, Render deployment, Supabase migration execution, and GitHub Pages deployment still require the external console/deployment configuration above and were not claimed as live-tested here.
