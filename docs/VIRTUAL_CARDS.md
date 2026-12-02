# Virtual cards (sandbox foundation)

The repository contains a guarded card sandbox foundation. It is not a production or end-to-end card integration. Keep `MONERAILS_MODE=disabled` or `FAMIPAY_SANDBOX_CARDS=false` until Monerails confirms the current API payloads, cardholder document upload method, transaction webhook signature and fee schedule for this account.

## Render configuration

The existing backend needs its normal `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, Firebase Admin credentials, `SUPABASE_JWT_SECRET`, and `FAMINA_PIN_PEPPER`. Preserve the existing Mobile Money configuration. For cards, set `MONERAILS_MODE=test`, `MONERAILS_API_URL=https://api.monerails.com/v1`, the existing sandbox `MONERAILS_API_KEY`, and `FAMIPAY_SANDBOX_CARDS=false` initially. Do not put keys in frontend code or repository files. Do not turn the card flag on until the provider API contract and database migration are verified.

The Render service start command remains `cd backend && npm start` (or the configured equivalent). Verify `GET /health` after deploying. This repository does not have permission to set Render secrets or start a deployment.

## Supabase migration

Apply `supabase/migrations/202612020001_virtual_cards.sql` using the project's authorized Supabase migration workflow. It adds service-role-only card metadata/operations tables with customer ownership foreign keys and idempotency keys. Do not apply it from an unverified production console without a backup/review. This repository cannot apply or verify a remote migration.

## Explicit known gaps

- Verify cardholder identity-document upload requirements with Monerails. Current application route deliberately rejects an unspecified upload payload rather than sending private documents incorrectly.
- Card funding/withdrawal support currently calls provider endpoints with USD cents only. There is no XAF wallet reservation, conversion quote, atomic debit/refund or withdrawal-credit reconciliation. Funding is not a FAMIPAY wallet transaction; withdrawals explicitly do not credit the wallet.
- Issuance fees, provider liquidity, current API request/response shapes, PCI card-detail retrieval, webhook signatures/events, reconciliation and fee quote APIs have not been independently confirmed. No live operations are enabled.
- The UI displays provider-confirmed masked card state only; it does not display full PAN or CVV.
- No production readiness or real sandbox end-to-end test is claimed.
