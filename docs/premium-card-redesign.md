# FAMIPAY onboarding and card appearance

The four existing welcome slides retain their copy, backgrounds, links, navigation and 6,500 ms automatic progression. New transparent WebP illustrations and a white-wordmark variant of the existing official SVG replace only the illustration and header branding. The visible Pause control has been removed; floating motion and automatic cycling stop when `prefers-reduced-motion` is enabled.

## Assets

Production images live in `assets/illustrations/onboarding/{wallet,money,card,phone}.webp`. Each is 720 × 720 with alpha, under 250 KB. They were made with the built-in image generation tool, visually reviewed, then optimized with `scripts/optimize-onboarding.cjs`. Generated originals remain in the tool's original output directory; the application only uses committed WebP files. These are illustrative renders, not currency authentication references or issued-card screenshots.

Prompt set: premium photorealistic 3D product renders, isolated on transparent backgrounds, centered complete objects with soft studio lighting and emerald reflections:

- Emerald pebbled leather wallet with metallic champagne-gold details, stitching and debossed FAMIPAY wordmark.
- Central African CFA franc banknotes and bimetallic coins with realistic paper grain and raised coin relief; no readable serial numbers.
- Emerald metallic FAMIPAY virtual card floating above a leather wallet, gold chip, engraved curves, fully masked number, XAF and VIRTUAL; no active credentials or card-network marks.
- Smartphone showing a green-and-white FAMIPAY financial dashboard, masked balance and financial service icons, with a dimensional verification checkmark.

The card and phone renders received a precise follow-up edit to remove an invented F-shaped symbol while retaining FAMIPAY text. Application headers and live cards use the actual repository SVG logo, never an AI-generated replacement.

## Reusable live card

`assets/js/famipay-card.js` and `assets/css/famipay-card.css` render the Cards page and customization preview. The card keeps the 85.60:53.98 aspect ratio and uses layered metallic reflections, engraved curves, a decorative chip, the official logo, the authenticated account holder, a fully masked number, unset expiry, XAF and virtual/physical identification. Existing provider and issuance restrictions still apply. Appearance never creates, activates or authorizes a card.

All eight presets and arbitrary six-digit hex colors are normalized before use. Black or white text is chosen by relative luminance. Account names are inserted with `textContent` and excluded from translation. English, French and Arabic labels use the shared catalog. The customization interface supports dark mode, RTL, keyboard focus and an accessible save status.

## Account persistence and security

Confirmation calls the existing Supabase client's `auth.getUser`, checks the expected authenticated user ID, and calls `auth.updateUser({data:{famipay_card_appearance:{version:1,design,color}}})`. A second `getUser` must confirm the same account and exact stored preference before the UI reports success. Failure keeps the editor open. Cancellation performs no write. Reloaded authenticated metadata supplies the saved appearance. Nothing is saved to unscoped local storage.

This user-editable metadata is cosmetic only and is never read for authorization, card issuance or payment permissions. No service-role key, schema migration, PIN, PAN or CVV is introduced.

## Verification

- `npm run sync --prefix mobile` packages these same assets into the existing Capacitor app.
- `npm test --prefix mobile` verifies account isolation, failed/unconfirmed saves, contrast, input normalization, original package identity and byte-identical packaged assets.
- `node mobile/tests/premium-browser.cjs` runs against `mobile/www`, or set `FAMIPAY_BROWSER_ROOT` to test the website source. It checks the original four slides and transitions, motion preference, navigation, card proportions, eight styles, custom colors, confirmation/cancel/failure/reload, account isolation, issuing restrictions, three languages, light/dark and three screen widths.
- `node mobile/tests/languages.cjs` audits all existing private routes in three languages.
- Authentication and payment-security regression tests remain unchanged.

Supabase browser persistence tests use a contract mock; they do not write to a real customer's account. A live authenticated account round-trip requires a user session and is not claimed by these automated checks. Android CI additionally compiles the original app, verifies its signing identity and icons, and installs it over the original preview APK in an emulator.
