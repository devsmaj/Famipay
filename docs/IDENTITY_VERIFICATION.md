# FAMIPAY identity verification

The customer flow is available from Settings → Identity Verification (`#settings-identity-verification`) and the existing `#identity-verification` route; administrators review submissions at `#kyc-review`. Supported document types are the Chad national identity card and Chad passport. The camera flow captures both document sides, then a face image and blink/left-turn/right-turn challenge frames. Camera access is requested only after the user consents and starts capture.

Uploads go directly from the authenticated Supabase session to the private `famipay-identity-documents` bucket. The path is scoped to the user's UUID and an owned draft. The bucket accepts JPEG images up to 10 MiB. No full document number, face template, or biometric embedding is stored in the FAMIPAY database. Only the last four document characters and provider decision metadata are retained there. Admin document URLs are signed by the Render backend and expire after five minutes.

## Provider contract

Real document authenticity, AI blink/head-motion analysis, anti-spoofing and face matching require an actual verification service. The UI does not claim that camera prompts prove liveness. Configure these **Render environment variables** to enable capture and submission:

- `FAMIPAY_IDENTITY_PROVIDER_URL`: HTTPS endpoint implementing the JSON contract below.
- `FAMIPAY_IDENTITY_PROVIDER_TOKEN`: server-only bearer credential; never expose it to the browser.
- `SUPABASE_SERVICE_ROLE_KEY`: required server-side to issue short-lived private document URLs (keep it server-only).
- `FRONTEND_ORIGINS`: include the deployed website origin `https://devsmaj.github.io` and Capacitor Android origin `https://localhost` if this Render service already has an explicit origin list.

The adapter sends `POST FAMIPAY_IDENTITY_PROVIDER_URL` with a 20-second timeout, the bearer token, country `TD`, document type, last four characters, temporary front/back document URLs, and temporary URLs for the face/blink/left/right frames. The service must verify the Chad document, compare the live face to the document portrait, perform anti-spoofing and check the requested blink and head movements. It must return JSON:

```json
{
  "reference": "provider-issued-reference",
  "document_passed": true,
  "liveness_passed": true,
  "face_match_passed": true,
  "face_match_score": 0.97
}
```

All three checks and a finite score from 0 to 1 are required. Provider failure or malformed responses never count as a pass. A positive provider result only moves a submission to the human review queue; it **does not auto-approve**. Approval is enforced by the database and requires all three provider checks to be true. Rejection requires a reviewer reason. Reviewers must have an active `admin` role in `profiles`.

The repository does not contain a contracted provider, provider credentials, or confirmation that a chosen provider supports Chad documents. Until a compatible service is configured, the user-facing flow deliberately does not enable camera capture or upload. Deploy `supabase/migrations/202611290001_identity_verification.sql` before deploying the backend/frontend changes.

Provider-side data residency and retention obligations must be configured with the chosen service. FAMIPAY's private bucket is not public; access is limited to the document owner and short-lived backend-signed URLs for authorized reviewers/provider checks.
