# Virtual cards: financial settlement foundation

This feature is sandbox-only and intentionally fails closed unless all flags, recent rate metadata, fee schedules, the applied migration and existing service credentials are present. It does not enable live operations.

## Migration

Review and run `supabase/migrations/202612020002_card_financial_settlement.sql` after `202612020001_virtual_cards.sql` in the Supabase SQL Editor or authorized CLI. It adds server-only FX quote creation, operation reservation, settlement and journal RPCs. The card-funding reserve/deduct uses only `famipay_wallet_accounts.sandbox_available` and `sandbox_reserved`, never live balances.

## Render variables

Preserve existing Supabase/Firebase/PIN settings. Keep `MONERAILS_MODE=test` and `FAMIPAY_SANDBOX_CARDS=false` until provider contract checks and test verification are complete. To make quotes available after provider sign-off, set:

- `FAMIPAY_CARD_RATE_XAF_NUMERATOR`: operator-verified XAF amount in the quoted USD rate numerator.
- `FAMIPAY_CARD_RATE_USD_DENOMINATOR`: corresponding positive USD denominator.
- `FAMIPAY_CARD_RATE_SOURCE`: reference/URL for the rate source.
- `FAMIPAY_CARD_RATE_VERIFIED_AT`: ISO timestamp, refreshed at least every 15 minutes.
- `FAMIPAY_CARD_FX_FEE_BPS`: disclosed FAMIPAY fee in basis points.
- `FAMIPAY_CARD_PROVIDER_FUND_FEE_CENTS` and `FAMIPAY_CARD_PROVIDER_WITHDRAW_FEE_CENTS`: provider fee values confirmed by Monerails.

These rates and fees are required, not assumed defaults. Never enable the card flag without an isolated sandbox wallet, applied migration, and verified Monerails contract. No live wallet is touched by these RPCs.

## Current limitations

Provider card API responses do not establish the operation-specific settlement/webhook schema from this code context. Card webhook events are signed and stored with sensitive PAN/CVV keys removed, but are not treated as proof of funding/withdrawal settlement. Wallet credits require a provider-confirmed withdrawal balance check. Do not credit/charge on webhook receipt alone. XAF withdrawal settlement remains blocked until provider withdrawal confirmation can be verified against a documented operation reference/status.
