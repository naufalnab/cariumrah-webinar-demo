# CU-MK-004 V003

Campaign content, partner branding (Cari Umrah featuring Umroh Provider), countdown,
registration states, and a route build for `https://cariumrah.com/webinar/hijrah`.
Registration stays closed; nothing here activates it.

```
npm ci && npm test
node scripts/staging-server.js            # local staging, synthetic data only
npm run build:route                       # production route variant
python3 tests/browser/journeys.py         # browser journeys on local staging
TEST_DATABASE_URL=postgresql://... node scripts/postgres-check.js   # local database only
```

Release notes and operational records are kept privately by the project owner.


## UP-P02 staging acceptance (no production activation)

Use a fresh checkout and synthetic fixtures only. The HTTP integration check builds
the canonical route and exercises the loopback-only server with an embedded DB,
an in-memory Sheets adapter and a test destination, not an actual WhatsApp group.

```sh
npm ci
npm test
npm run check
npm run build
node scripts/staging-route-check.js
WEBINAR_ROUTE_STAGING=1 EVIDENCE_DIR=qa-evidence/route python3 tests/browser/journeys.py
```

The browser suite exits nonzero on any failed journey. The live canonical URL
is deliberately not part of staging acceptance; enable LIVE_CANONICAL_CHECK=1
only for an explicitly approved live read check. A successful loopback test does
not establish live Google Sheets access, group membership, or a deployed route.

For a real PostgreSQL check, supply TEST_DATABASE_URL for a fresh loopback-only
throwaway database. Do not point this at shared or production storage.

Keyless authentication in preview requires an authorized test service account
and configured workload identity. Never use production credentials or real leads
in preview. Deploy backend compatibility before enabling the canonical landing.
A protected, isolated preview must be verified against its test database, test CRM
and test invite before enabling a real staging integration test. Keep registration
disabled on production (including during production WIF configuration) until the owner approves the complete release checklist.
