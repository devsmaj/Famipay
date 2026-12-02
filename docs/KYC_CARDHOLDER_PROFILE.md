# Secure KYC fields for cardholder registration (sandbox readiness)

## Schema and data protection

Run `supabase/migrations/202612030001_kyc_cardholder_profile_encryption.sql` manually in Supabase SQL Editor after the existing identity-verification migration. It is additive, links each encrypted profile to the customer's existing verification, and does not change existing records. Row-level security is enabled; `anon` and `authenticated` have no table privileges. Only the server service role can read/write the ciphertext.

The Render API encrypts the KYC profile with AES-256-GCM before storing it. Add `FAMIPAY_KYC_ENCRYPTION_KEY` as a server secret containing a base64-encoded random 32-byte key. Generate it locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Keep the same key across restarts and backups. Never commit or share the key. Losing it makes the stored KYC profile undecryptable. Key rotation requires a planned decrypt/re-encrypt migration; do not change it casually.

Keep the normal API variables configured: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, Firebase Admin credentials, `SUPABASE_JWT_SECRET`, and `FAMINA_PIN_PEPPER`. No KYC secret belongs in browser settings. This does not enable Monerails card issuance. Keep `MONERAILS_MODE=disabled` and `FAMIPAY_SANDBOX_CARDS=false` until the issuer's verified API contract and independent sandbox tests are complete.

## Deploy and test

1. Review and apply the SQL migration in Supabase SQL Editor. Confirm it completed and the new table has RLS enabled with no grants to `anon` or `authenticated`.
2. Add the encryption key and required existing backend variables in Render. Do not send secrets to GitHub or chat.
3. Deploy the backend and check `/health`.
4. Exercise a test KYC submission using a non-production account. Check that the added API stores ciphertext only and that authenticated direct REST reads/writes are denied.
5. After the frontend KYC form is integrated and the identity application is approved, verify the API can return the decrypted profile only to the same authenticated customer. Do not use real identity data for sandbox tests unless the provider's data handling and sandbox policy explicitly allow it.

## Implemented in the integration branch

- The customer identity flow captures the cardholder fields (names, dates, sex, nationality/residence/document issuing country, document number/type/expiry, birthplace, address, and contact details), validates the required values, and writes the profile to the encrypted endpoint before uploading/submitting the identity evidence.
- The profile save uses an authenticated `PUT`; plaintext is not written to browser storage or ordinary profile metadata.
- The card application prefill reads the saved profile from the authenticated backend. The cardholder POST sends consent only; the backend decrypts the profile using its server secret and uses the profile linked to the exact approved verification. It does not trust identity values supplied by the browser.
- Regression tests cover profile validation and AES-GCM encryption/tamper detection (`backend/kyc-cardholder-profile.test.js`). Run `npm test` from the repository root before merging/deploying.

## Still required before deployment / issuer use

1. Apply and verify the additive migration using the project's reviewed Supabase deployment process.
2. Configure the server-only encryption key in Render, deploy the backend and confirm `/health` and authenticated profile save/read behavior.
3. Confirm the Monerails account's current cardholder/document API contract, sandbox key/permissions and data retention policy. Perform a sandbox registration using synthetic/test identity data and confirm the issuer response before enabling `FAMIPAY_SANDBOX_CARDS`.
4. Do not enable live issuance or imply that FAMIPAY KYC approval alone is Monerails cardholder verification. Issuer verification remains an independent gate.
