# FAMIPAY Mobile Data — implementation and release status

## Frontend committed on main

- Dedicated Mobile Data screen based on the supplied reference: pale mint header, Airtel Chad/Moov Africa recipient selector reusing the Airtime logo assets, fixed +235 prefix, editable eight-digit Chad number, saved/recent numbers and native/browser contact-picker paths.
- Compact bundle grid with three columns, smaller MB/GB unit typography, validity and FCFA price; responsive narrow-screen rules and list mode.
- Popular, Daily, Weekly, Monthly and Night filters; switching network or category refreshes the catalog request.
- Dedicated review and data-history routes. History filters the authenticated transaction list to the existing `airtime_data` service type.
- English, French (Chad) and Arabic (Chad) locale catalog entries. Arabic inherits the app's existing document-level RTL handling.
- No sample bundle offers are embedded in the UI.

## Backend and payment safety

- Added authenticated `GET /api/mobile-data/catalog?operator=airtel|moov&category=Popular|Daily|Weekly|Monthly|Night`.
- The route validates the operator/category, sets `Cache-Control: no-store`, and returns HTTP 503 until an approved airtime/data-vend provider adapter is configured.
- The UI displays that unavailable state instead of invented bundles.
- Review shows the selected bundle details but does not invent fees or totals. Continue-to-payment is disabled. No PIN is requested, wallet is not debited, and production payments remain disabled.

## Integration blockers — no live data-vend API is configured

The repository's existing Moov/Monerails integration is for mobile-money collection and payout, not data-bundle vending. The repository does not contain approved Airtel Chad or Moov Africa Chad data-vend API specifications, credentials, provider product catalog endpoints, signed fulfilment callbacks, or an approved fee schedule. A generic URL/key cannot safely substitute for the providers' actual contract.

To complete real end-to-end vending, FAMIPAY must obtain the approved provider/aggregator integration specification for both operators, sandbox credentials, callback signing and reconciliation rules, server-side fee schedule, wallet ledger debit/refund RPCs and notification authorization. Implement and test the adapters against the provider sandbox before enabling any payment route.

## Verification

The commit adds regression tests for the authenticated fail-closed catalog API, UI route, responsive three-column card layout, localization inclusion and disabled payment state. GitHub Actions backend, Pages and Android workflows are the source of truth for CI/deployment results; this document does not claim a provider transaction or real-device payment test.
