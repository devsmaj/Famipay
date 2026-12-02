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

## Integration status / outstanding work

The existing KYC screen's personal-information step still needs the UI additions wired into the review/submit flow, and the card registration screen still needs to call this endpoint to prefill the issuer request. The Monerails card API contract must also be confirmed before changing any provider request. This migration and API foundation alone do not claim automatic issuer registration or successful card issuance.
