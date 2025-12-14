# Implementation TODO (Prioritized)

**Status:** 7/10 — production-ready with critical gaps

## P1 — Deploy & Validate (DO NOW)
- [ ] Deploy Firestore rules + indexes to staging
  - `firebase deploy --only firestore:rules,firestore:indexes --project <staging-id>`
  - Owner: DevOps | Est: 30m | Rollback: `firebase deploy --only firestore:rules --project <staging-id>` (revert)
- [ ] Run staging smoke tests (use `scripts/smoke-test.sh`)
  - Validates /api/review, /api/health endpoints
  - Owner: Backend | Est: 15m | Rollback: N/A (read-only)
- [ ] Wire frontend to staging API (set `VITE_API_BASE` in `.env.staging`)
  - Owner: Frontend | Est: 20m | Rollback: unset env var

## P2 — Auth Consolidation (NEXT)
- [ ] Audit all auth usage — ensure `lib/auth/clerk.ts` is single source
  - Remove archived duplicates from active imports
  - Owner: Backend | Est: 1h | Rollback: git revert
- [ ] Add unit tests for JWKS verifier (RS256 only)
  - Test invalid tokens, expired tokens, missing kid
  - Owner: Backend | Est: 30m | Rollback: delete test file

## P3 — CI Enforcement
- [ ] Require integration workflow on PRs (GitHub branch protection)
  - Settings → Branches → Add rule → Require status checks: `integration-tests`
  - Owner: DevOps | Est: 5m | Rollback: remove rule
- [x] Upload emulator logs on CI failure
  - ✅ Artifact upload added to `.github/workflows/integration-tests.yml`
  - Owner: DevOps | Est: 15m | Rollback: remove step

## P4 — Cost Controls
- [ ] Implement OpenAI usage cap enforcement in `workers/handlers/ai-proxy.ts`
  - Per-user monthly cap check before forwarding to OpenAI
  - Log usage to Firestore `user_api_usage` collection
  - Owner: Backend | Est: 2h | Rollback: feature flag `DISABLE_USAGE_CAP=true`
- [ ] Add unit tests for cap logic
  - Owner: Backend | Est: 30m | Rollback: delete test file

## P5 — Observability
- [ ] Add Sentry error tracking to workers + API routes
  - Install `@sentry/node`, configure DSN in env
  - Owner: DevOps | Est: 1h | Rollback: remove Sentry.init()
- [ ] Structured logging (JSON) for functions
  - Replace `console.log` with structured logger
  - Owner: Backend | Est: 1h | Rollback: revert commit

## P6 — Deferred / Nice-to-Have
- [ ] Implement real `/api/sync` persistence (currently stubbed)
  - Owner: Backend | Est: 3h | Status: behind feature flag
- [ ] Add realtime subscriptions for live updates
  - Owner: Frontend | Est: 2h | Status: progressive enhancement
- [ ] Performance monitoring (Firebase Performance)
  - Owner: DevOps | Est: 1h | Status: optional

## Acceptance Criteria (SLOs)
- ✅ CI: Integration tests pass on every PR within 10 minutes
- ✅ Staging: `/api/review` returns 200 with valid token in <300ms
- ✅ Idempotency: Duplicate review request does NOT double-count points
- ✅ Auth: Invalid token → 401 in <100ms
- ✅ Observability: 500 errors surface to Sentry within 5 minutes

## Quick Wins (Execute Today)
1. Run `npm run test:integration` locally (verify green)
2. Set staging envs: `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY`
3. Deploy rules: `firebase deploy --only firestore:rules,firestore:indexes`
4. Run smoke tests: `bash scripts/smoke-test.sh`
5. Enable branch protection

---

**Next review:** After P1-P3 complete (target: 2h)
