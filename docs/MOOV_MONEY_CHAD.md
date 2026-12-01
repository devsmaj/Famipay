# Moov Money Chad — Monerails sandbox integration

## Provider and scope

FAMIPAY's server-side provider adapter uses Monerails for the Moov Money rail in Chad. Monerails' published coverage lists Chad (country `TD`), XAF and Moov Money for both collections and payouts. The integration uses `operator: "MOOV"` and explicitly sends `country: "TD"` so XAF is not routed to Cameroon.

The adapter supports:

- Collections: `POST /v1/collections`, `GET /v1/collections/{id}`.
- Payouts: `POST /v1/payouts`, `GET /v1/payouts/{id}`.
- Idempotency keys for every money-moving POST.
- Signed webhook verification over the exact raw body with HMAC-SHA256, a five-minute timestamp window, event-ID matching and `livemode: false` enforcement.
- Strict checks for XAF, Chad, MOOV, amount, phone, client reference and sandbox mode.

The backend and website contain a sandbox-only payment path backed by isolated wallet columns, immutable journal entries, unique provider-operation/event keys, payment-PIN authorization, and a durable reconciliation queue. Production balances and live provider keys are not supported by this adapter. The feature remains fail-closed until the Supabase migration is applied and verified, valid test credentials and a webhook secret are configured, and the merchant-specific fee rates are set.

## Sandbox test numbers (Chad)

Monerails publishes these test numbers for both collections and payouts:

| Scenario | Test number (international digits) |
|---|---|
| Success | `23500000001` |
| Remains pending | `23500000002` |
| Failure | `23500000003` |

These are sandbox-only numbers; the test network does not reach a real Moov wallet. The provider's test key must return objects with `livemode: false`. Do not use a real customer's phone number with test credentials.

## Render environment variables

Set these only on the FAMIPAY backend Render service:

- `MONERAILS_MODE=test`
- `MONERAILS_API_URL=https://api.monerails.com/v1`
- `MONERAILS_API_KEY=mr_test_...`
- `MONERAILS_WEBHOOK_SECRET=whsec_...`
- `FAMIPAY_SANDBOX_PAYMENTS=true`
- `MONERAILS_DEPOSIT_FEE_BPS` and `MONERAILS_WITHDRAWAL_FEE_BPS`

Set the feature flag to `true` only after applying the migration `202612010001_monerails_sandbox_payment_engine.sql`, configuring the service-role key and webhook secret, and confirming merchant-specific fees. Fee values are integer basis points (for example `500` means 5%); the backend rounds XAF fees up to the next whole FCFA and verifies provider-reported fees before settlement. The adapter is disabled unless the mode is exactly `test` and the API key begins `mr_test_`. It does not accept live keys. Do not put credentials in Git, browser JavaScript, Android resources, support tickets or chat.

Create separate test webhook endpoints and secrets in the provider dashboard. Configure the FAMIPAY webhook URL only after the database event-deduplication and settlement handler has been implemented.

## Published pricing

Monerails' Chad pricing page currently publishes:

- Moov Money collection: **5%** of the amount.
- Moov Money payout: **3.5%** of the amount.
- No subscription or setup fee is listed.
- Test mode is free and moves no real money.

The published price list says fees are shown before confirmation. Confirm the merchant-specific fee schedule, taxes, limits, settlement timings, reversals, reserves and any additional fees in the account/contract before going live. These public prices are not a guarantee of the final negotiated commercial terms.

## Provider due diligence before production

Monerails states that it is a product of Rollo Technologies Inc. and is a technology company, not a bank or payment institution; it says collections and payouts are executed by regulated partner institutions that hold customer funds. Before live activation, obtain the name and regulatory status of the actual partner institution(s) serving Chad, written settlement and safeguarding terms, KYB requirements, dispute/reversal procedures and a signed merchant agreement. Do not treat a marketing coverage page as proof of a specific operator settlement contract.

## Test

Run `npm test` from the repository root. The suite includes PGlite-backed migration/ledger tests and mocked API dispatch tests; these do not contact Monerails or verify real webhook delivery.

## Activation sequence

1. Create a Monerails account and complete its business verification steps.
2. Create a test API key (`mr_test_`) and a test webhook endpoint; copy the webhook secret once.
3. Apply and verify the sandbox payment-engine migration in Supabase.
4. Configure the test-only Monerails variables, service-role key, webhook secret, fee rates, and the explicit `FAMIPAY_SANDBOX_PAYMENTS=true` flag on the backend service.
5. Test the Add Money and Withdraw flows using the documented sandbox numbers. Verify signed delivery, provider-reported fees, wallet journal entries, idempotency, and reconciliation in the isolated sandbox ledger. Keep the public payment config disabled until real sandbox requests and webhook deliveries pass.
6. Only after signed contract, provider-partner due diligence, KYB approval and fee review, create live credentials and perform a separately approved production rollout.
