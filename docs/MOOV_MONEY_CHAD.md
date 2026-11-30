# Moov Money Chad — ChadPay sandbox integration

## Current scope

FAMIPAY now contains a server-side ChadPay adapter for the documented Moov Money collection (pay-in) API:

1. Create a canonical XAF quote with `POST /v1/quotes`.
2. Initiate a `MOBILE_MONEY` payment with a required `Idempotency-Key` and `payerMsisdn`.
3. Query `GET /v1/payments/{id}` and reconcile uncertain outcomes with `POST /v1/payments/{id}/sync`.
4. Verify ChadPay webhook HMAC-SHA256 signatures, timestamps, event IDs and event types.

The adapter is **sandbox-only**. It activates only when `CHADPAY_MODE=sandbox`, the server-only API key starts with `cp_test_`, and a valid HTTPS API base URL is configured. It deliberately rejects `cp_live_` keys and cannot activate production payments. The default exported provider registry remains disabled. No FAMIPAY checkout route, order settlement, or webhook-to-ledger settlement is enabled yet; those require provisioned sandbox credentials, confirmation of the exact provider API host and a reviewed database event/settlement migration.

## Required Render environment variables (server only)

- `CHADPAY_MODE=sandbox`
- `CHADPAY_API_BASE_URL`: exact HTTPS API origin supplied by ChadPay during sandbox onboarding (do not guess it).
- `CHADPAY_API_KEY`: sandbox secret beginning `cp_test_`.
- `CHADPAY_WEBHOOK_SECRET`: dedicated webhook signing secret beginning `whsec_` or as issued by ChadPay.
- `CHADPAY_WEBHOOK_SIGNATURE_FORMAT=timestamp.eventId.rawBody` unless ChadPay confirms the alternate `timestamp.rawBody` scheme for this merchant.

Never put these secrets in Git, browser JavaScript, mobile app resources, issue comments or chat. Set them directly in the Render service's Environment page. Do not set a live key in this sandbox adapter.

## Provider limitations to resolve before full activation

The public ChadPay API reference documents customer collections through `POST /v1/payments`, status retrieval/synchronization, and signed payment webhooks. It does **not** publish a complete Moov Money payout/disbursement endpoint, recipient validation contract, payout status contract, or refund endpoint. Accordingly, `payout()` and `refund()` fail closed. Do not invent endpoint paths or mark FAMIPAY withdrawals/refunds successful.

The published sandbox test-number list documents Moov refusal and timeout cases, but does not document a Moov success test number. Obtain the Moov success scenario from ChadPay support before claiming a successful Moov end-to-end sandbox test.

The adapter's HMAC verifier validates authenticity/integrity and a five-minute timestamp window. A production webhook handler must additionally persist each provider event ID with a unique constraint, fetch/verify the provider payment, compare payment ID, merchant reference, amount, currency and rail to the FAMIPAY order, then settle atomically. Signature verification alone must never mark an order paid.

## Access and production approval

ChadPay's public merchant onboarding page currently says new access is limited to Sandbox and that live service access requires a separate compliance and operational approval. Its published LIVE onboarding checklist asks for company registration (RCCM), tax ID (NIF), and the legal representative's identity document, followed by technical validation and controlled activation.

No public merchant fee schedule was found in the reviewed documentation. Obtain a written quote covering collection fees, payout fees, refund/reversal fees, settlement timing, minimums/limits, taxes, chargeback/dispute handling and any monthly or account fees before production approval. Do not assume the integration is free.

## Next steps

1. FAMIPAY owner requests B2B Sandbox access at https://www.chadpay.td/contact and asks for the exact API base URL, `cp_test_` key, `whsec_` secret, Moov success test number, payout/disbursement API specification, refund specification and sandbox fee/limit details.
2. Configure the sandbox secrets directly in Render (never in Git or chat).
3. Add the order-bound checkout endpoint and durable webhook event/settlement migration only after the sandbox account contract is supplied and the live Supabase schema is reviewed.
4. Test Moov success, customer refusal, insufficient funds, timeout/uncertain status, duplicate idempotency key, duplicate/replayed webhook, mismatched amount/reference, and settlement/reconciliation on a non-production database.
5. Add payout and refund flows only after their official contracts are supplied and separately tested.
6. Keep production disabled until ChadPay completes KYB, technical certification, confirms the merchant fee schedule and explicitly issues live credentials.

## Test

Run `npm test` from the repository root. The `backend/moov-money-chad.test.js` tests use a mocked HTTP transport and test-only credentials; they do not contact ChadPay or move money.
