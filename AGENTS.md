# FAMIPAY mandatory engineering rules

Applies to every human and AI agent, all directories and every change.

1. Use a feature branch and pull request. Never push directly to main or bypass required checks. Main must require successful Android APK and backend test workflows, including for administrators. Repository owners must configure branch protection; this document alone does not enforce it.
2. Before requesting merge, run existing Android build, native security, authentication, localization, frontend and backend tests. Preserve all existing checks; never skip, weaken or mask failures. Run independent checks in parallel and cache dependencies using lockfile-aware keys.
3. Build and verify the original Android APK on every proposed change. Validate package identity, signing configuration, supported Android versions, startup, saved-session restoration, fingerprint and PIN authorization, and logout. Test actual devices before claiming device compatibility. Do not claim 100% reliability.
4. On transient dependency HTTP 429/5xx errors, retry with bounded backoff; use trusted repositories and Gradle dependency caching. Do not change dependency versions or disable verification merely to hide network errors.
5. Android releases must have a strictly increasing versionCode relative to the last published release; versionName follows release policy. Do not increase versionCode for unrelated commits unless producing a release. Verify upgrade and clean-install behavior.
6. Preserve English, French and Arabic, RTL, accessibility, existing payment behavior, and server-side authorization. Never bypass PIN, biometric or transaction validation. Never expose secrets or weaken security to pass CI.
7. Any failing required check blocks merge and release. Diagnose logs, fix the root cause, rerun checks. Do not release an APK from a failed or incomplete workflow. Production deployments must use a verified revision.
8. Report exact commit SHA, CI status, APK artifact and test scope; disclose pending checks, failures and untested device behavior. A successful commit is not a successful build.
9. Keep changes scoped and reversible. Existing failures are blockers, not permission to delete tests. If enforcement is unavailable, stop before merging application changes and report the missing protection.
