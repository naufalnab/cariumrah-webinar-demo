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
