# Firebase Authentication migration readiness and required cutover

## Current repository behavior

The production browser login and registration pages still load `assets/js/supabase-auth.js`. The backend validates Supabase access tokens in `backend/platform/supabase.js`, and its PostgreSQL policies use `auth.uid()` from Supabase Auth. The profiles primary key is a foreign key to `auth.users(id)` (`supabase/migrations/202611120001_platform.sql`). Replacing only the browser SDK or accepting Firebase tokens at the Express boundary would therefore break authorization: PostgREST would not recognize Firebase tokens, and a Firebase UID is not necessarily a Supabase profile UUID.

For that reason this commit does **not** switch the login pages to Firebase or claim a completed migration. Doing so without migrating the backend/RLS authorization path would risk cross-account access to customer data and financial records. The registered public Firebase Web config is available in `assets/js/firebase-config.js`; it contains no service-account credentials and is not yet loaded by the current login pages.

## Required secure implementation before enabling Firebase login

1. Add and lock the Firebase Admin SDK in `backend`, initialize it from Render environment credentials (prefer workload identity/application default credentials where available; otherwise use a secret JSON value stored only in Render), and verify ID tokens and revocation on every protected API request.
2. Add an additive Supabase migration for a Firebase UID ↔ existing customer UUID mapping with uniqueness constraints and no privileges for `anon`/`authenticated`. Preserve all existing profiles, wallet/transaction/PIN/identity rows and storage objects.
3. Implement an explicit link flow requiring proof of control of **both** identities: a valid Firebase ID token and a still-valid authenticated legacy Supabase session. Never select or transfer a profile based on email or phone matching. Make the database link operation atomic and idempotent; refuse ambiguous or already-linked identities.
4. Move protected database access to a backend authorization model that verifies the Firebase token, resolves only the linked profile, and enforces the same ownership/role rules currently provided by RLS. Do not simply replace user tokens with the Supabase service-role key: service-role requests bypass RLS. Add regression tests for customer isolation, role checks, disabled profiles, wallets, payment PINs, identity documents, and transaction endpoints before rollout.
5. Migrate new-user provisioning and duplicate-account prevention server-side with database uniqueness/transaction guarantees. Configure recovery, localized action URLs, verified-identity requirements, and Firebase fictional phone numbers in Firebase Console before enabling real traffic.
6. Only after backend and end-to-end tests pass, replace the browser auth script; implement secure Capacitor credential/session storage without a plaintext fallback. Preserve the existing biometric app-lock behavior and do not treat it as payment authorization.

No Firestore or financial-data migration is needed or intended. Supabase PostgreSQL and Storage remain the source of truth; Google sign-in must stay disabled.

## Android findings

The actual application ID and namespace in `mobile/android/app/build.gradle` are `com.famipay.app`. The existing debug build adds `.preview`, so its installed application ID is `com.famipay.app.preview`. Capacitor's `mobile/capacitor.config.json` also names `com.famipay.app`. The repository applies the Google Services Gradle plugin only when `mobile/android/app/google-services.json` exists; release signing validation already requires that file.

The repository does not contain a `google-services.json`, a release keystore, or signing fingerprints. Do not invent fingerprints. After obtaining the correct keystore/CI signing setup:

- Register Android app ID `com.famipay.app` in the same Firebase project; register `com.famipay.app.preview` too if the debug preview build must use Firebase.
- Obtain debug SHA-1/SHA-256 from the actual Android SDK environment using `./gradlew signingReport` in `mobile/android` (or `keytool -list -v -keystore <actual-keystore>` for the configured release keystore). Add the observed fingerprints to the corresponding Firebase Android app configuration.
- Download the matching Firebase Console `google-services.json` and place it at `mobile/android/app/google-services.json` (do not hand-author it). Confirm release fingerprints from the release keystore used by CI, not the developer debug key.
- Do not commit release signing private keys or service-account credentials. Review whether the Firebase client configuration file is allowed by the project's secret-scanning policy before adding it; it is client configuration, not an Admin credential.

## Verification status

This change only adds the public web configuration and this readiness/security note. It does not install Firebase SDKs, alter authentication, add backend token verification, create identity mappings, or change Android build configuration. Automated tests/builds and live Firebase/SMS flows were not run in this environment. No claim is made that registration, verification, password recovery, account linking, or protected Firebase API access is implemented.
