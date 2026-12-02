# FAMIPAY Render and Supabase virtual card configuration
# Copy only variable names and safe defaults to Render. Enter credentials in Render's secret UI.
FAMIPAY_SANDBOX_CARDS=false
MONERAILS_CARD_CURRENCY=USD
MONERAILS_MODE=test
MONERAILS_API_URL=https://api.monerails.com/v1

# Required existing server-only environment variables (do not commit values):
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_JWT_SECRET=
FIREBASE_SERVICE_ACCOUNT_JSON=
FAMINA_PIN_PEPPER=
MONERAILS_API_KEY=
MONERAILS_WEBHOOK_SECRET=

# After the migration has been reviewed and applied, check Render health endpoint:
# https://faminaexpress.onrender.com/health
# Keep FAMIPAY_SANDBOX_CARDS=false until provider contracts and sandbox handling are verified.
