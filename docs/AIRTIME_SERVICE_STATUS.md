# FAMIPAY Airtime service — implementation status

## Delivered on main

- Reworked the authenticated customer Airtime route into a focused, responsive recharge screen using FAMIPAY green `#00865F`, white surfaces, compact spacing and rounded controls.
- Added Airtel Chad and Moov Africa operator selection, Chad `+235` phone input, Android Contacts Picker support when available, recharge-my-number, one custom amount field, six quick amounts (100, 200, 500, 1,000, 2,000 and 5,000 XAF), and FAMIPAY Wallet selection.
- Added distinct route IDs for Airtime review, PIN, processing, success, failure, receipt and history. The screens do not manufacture transaction success. They remain gated/unavailable where a real server/provider operation is not implemented.
- Added English, French (Chad) and Arabic (Chad) strings to the existing locale catalogs. The app's existing i18n runtime sets Arabic RTL at document level.
- Scoped all new UI and styling to Airtime; existing service routes and other FAMIPAY services were not intentionally changed.

## Provider branding

The operator choices load Airtel Africa's logo and a Moov Africa logo asset hosted by Wikimedia Commons. These are brand-identification assets, not a claim of formal partnership or permission to use trademarks commercially. Obtain approved operator media-kit assets before production release.

## Integration blockers — do not enable real money

The current repository has a Moov Money sandbox adapter via Monerails for wallet collection/payout. That is not an airtime-vend API and does not establish Moov airtime fulfilment. No Airtel Chad airtime API adapter, provider product catalog, production credentials, signed airtime webhook contract, or provider approval was found in the repository.

The payment engine's README lists quote/initiate/authorize/execute as proposed endpoints, not deployed endpoints. Consequently this frontend deliberately does not call them, request a PIN, reserve wallet funds, estimate fees, execute a recharge, send a success notification, or show a successful receipt. No real provider transaction has been run.

Before activation, obtain:
1. Airtel Chad and Moov Africa Chad airtime API specifications and written commercial/technical approval (or an approved aggregator contract covering both operators).
2. Server-only sandbox/live credentials, callback signing rules, idempotency and reconciliation specifications.
3. Approved server-side fee rules, wallet debit/credit ledger RPCs, PIN authorization, refunds for failed/uncertain vends, and notification templates.
4. Provider sandbox end-to-end tests and production acceptance evidence.

## Verification status

- Locale JSON catalogs were parsed and rewritten as valid JSON during the update.
- GitHub API accepted the source, stylesheet, app entrypoint and locale updates on `main`.
- Automated browser, unit, Android-device and live-provider tests have not been executed in this environment.
- Production Airtel/Moov airtime API integration and secure wallet settlement are **not complete**.
