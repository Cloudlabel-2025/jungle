# CMS loading

The college portal uses a dedicated CMS client runtime. The player arena, avatar studio, flight map, celebration effects and player polling are loaded only for the original player/staff workspace. CMS navigation does not prefetch every administrative tool in the sidebar.

Attendance, calendar, college member management and project reviews fetch their own scoped API data immediately. They no longer wait for, or poll, the full game snapshot. The dashboard and other tools that use that snapshot refresh roughly every 30 seconds while visible, on returning to the tab when needed, and after a change. Opening a snapshot-dependent tool again refreshes its data. The CMS clock updates every 15 seconds rather than repainting the whole workspace every second.

Concurrent snapshot reads are coalesced. A forced refresh replaces an older request; leaving a college or a standalone tool aborts the old read. Late responses cannot update the previous college's view. Failed requests remain retryable.

The college selector uses a small response containing IDs, names and statuses instead of full profiles and directory totals. Concurrent cohort-option reads from the selector and CMS page share a pending request, with independent consumer cancellation. The response is discarded once settled; it is not a persistent account or permission cache.

Server components share their authenticated college context only within the current React render. Every new HTTP request rechecks the central account, session, college status and cohort. An existing valid CC membership is read without being rewritten on every request; stale membership fields and permissions are still repaired before use.

Verification commands:

```powershell
node --test tests/cms-loading.test.mjs tests/login-hydration.test.mjs tests/workspace-navigation.test.mjs
node scripts/check-day-one.mjs --test-concurrency=1 --test-file=global-cc.test.mjs --test-file=college-management.test.mjs
$env:CODEWILD_BUILD_CHECK='1'
npm run build
node scripts/check-global-cc-http.mjs --timings=.data/cms-speed-after.json
```

The HTTP check uses disposable databases and the isolated production build. Its timings measure that local test environment, not Vercel production. No production database or permission migration is needed for these loading changes.
