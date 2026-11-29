# Firebase setup status

The application currently uses Supabase Auth for browser sessions and its backend/RLS authorization. Firebase Authentication is **not yet enabled**. See [the migration readiness and cutover requirements](docs/FIREBASE_AUTH_MIGRATION.md) before changing authentication: the backend and PostgreSQL policies currently depend on Supabase Auth identities, so a client-only switch would break protected access and could compromise account isolation.

The registered public Firebase Web configuration is defined in `assets/js/firebase-config.js`. Never put Firebase Admin service-account keys or other administrative credentials in frontend files or Git.

Android app IDs, known limitations, the required `google-services.json`, and the procedure for obtaining actual signing fingerprints are documented in `docs/FIREBASE_AUTH_MIGRATION.md`. No Android package IDs or signing fingerprints should be guessed.
