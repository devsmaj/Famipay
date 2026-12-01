# Sandbox wallet deployment

Apply `supabase/migrations/202612010001_monerails_sandbox_payment_engine.sql` before deploying the payment API. The migration was applied successfully to the configured Supabase project on 2026-12-01.

Verify the ten `famipay_sandbox_%` functions exist and grant EXECUTE to service_role only, not anon or authenticated. The wallet RPC returns null for an absent wallet; the API returns zero XAF in that case. Never seed or copy live balances into sandbox balances.

Test with an authenticated onboarded customer: GET /api/wallet, initiate a sandbox deposit, authorize with payment PIN, complete provider sandbox authorization, verify settlement and balance, then test a withdrawal and duplicate webhook delivery. Keep MONERAILS_MODE=test. Provider credentials and fee configuration must remain server-side.

Database function presence and execution grants were verified. Provider end-to-end settlement has not yet been verified.
