# Moov Money Chad — Monerails sandbox integration

## Provider and scope

FAMIPAY's server-side provider adapter uses Monerails for the Moov Money rail in Chad. Monerails' published coverage lists Chad (country `TD`), XAF and Moov Money for both collections and payouts. The integration uses `operator: "MOOV"` and explicitly sends `country: "TD"` so XAF is not routed to Cameroon.

The adapter supports:

- Collections: `POST /v1/collections`, `GET /v1/collections/{id}`.
- Payouts: `POST /v1/payouts`, `GET /v1/payouts/{id}`.
- Idempotency keys for every money-moving POST.
- Signed webhook verification over the exact raw body with HMAC-SHA256, a five-minute timestamp window, event-ID matching and `livemode: false` enforcement.
- Strict checks for XAF, Chad, MOOV, amount, phone, client reference and sandbox mode.

The provider client is a sandbox adapter, not yet a customer-facing checkout or wallet-settlement release. The live application registry remains disabled. The application must persist the provider operation before responding, process webhook event IDs under a unique database constraint, and atomically reconcile collections/payouts against FAMIPAY's wallet ledger before enabling any customer money flow.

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
- `MONERAILS_API_KEY=mr_test_...`
- `MONERAILS_WEBHOOK_SECRET=whsec_...`

The adapter is disabled unless the mode is exactly `test` and the API key begins `mr_test_`. It does not accept live keys. Do not put credentials in Git, browser JavaScript, Android resources, support tickets or chat.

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

Run `npm test` from the repository root. The adapter tests use mocked HTTP responses and test-only credentials; they do not contact Monerails or move money.

## Activation sequence

1. Create a Monerails account and complete its business verification steps.
2. Create a test API key (`mr_test_`) and a test webhook endpoint; copy the webhook secret once.
3. Add the three test-only variables to the FAMIPAY Render backend service.
4. Implement the FAMIPAY order/deposit/payout API routes with database idempotency and atomic ledger settlement; keep the current public payment config disabled until this passes review.
5. Test success, pending, failure, timeout, duplicate request, duplicate/replayed webhook, mismatched amount/reference, insufficient provider balance, and payout reversal.
6. Only after signed contract, provider-partner due diligence, KYB approval and fee review, create live credentials and perform a separately approved production rollout.
