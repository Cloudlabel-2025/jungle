# Phase 19 follow-up: message writes and state responses

Later follow-up: [state-read profiling and tuning](state-read-tuning.md) records the subsequent changes and successful corrected 25/50-user retest. Measurements below are retained as historical evidence.

Authorized on 11 December 2026: profile and tune message writes/state responses, rerun 25/50-user tests, preserve policies, assignments, progress, deadlines and history. External-service acceptance remains **BLOCKED** and D05 remains **PENDING**. Changes are local; nothing was deployed or migrated.

## Message writes

Profiling identified repeated transaction attempts contending on the cohort access lock. Standalone message sends now wait their turn per database connection/cohort in each worker before starting their transaction. The database lock, fresh account/group/grant checks, baseline restrictions, rate limits, dispatch records and idempotency checks remain inside the transaction. Calls already inside a transaction retain their original behaviour. A bounded queue rejects excess requests with a keep-draft/retry message; it is not durable delivery or an external queue.

At 50 users, message transactions required **51 attempts instead of 662**, including the idempotent retry. Final message-write p95 was **2,390 ms**, compared with **3,805 ms** in the fresh pre-change control. At 25 users it was **671 ms**, compared with **1,414 ms**. Other workers continue to coordinate through the database lock; multi-instance deployed throughput is unverified.

## State responses

The profile found approximately 205 KB of project definitions in an approximately 249 KB state response. Arena now negotiates unchanged definitions using a content hash scoped to the college, account, role, cohort and auth version. A compact response omits only `projectLevels`; the browser reconstructs it from a separate in-memory copy. Definitions are resent after changes, a missing cache triggers a full reread, and session changes clear the cache. Legacy clients continue receiving the full response. No private snapshot is cached on the server or persisted offline; `private, no-store` remains in force.

The server assembles fresh authorized state before negotiation, avoiding a second serialization of omitted definitions. Source-controlled built-in definitions are constructed once and deeply frozen; published tenant overrides are still queried on every call and pinned attempt definitions are preserved. Empty support-ticket/comparison ID sets skip queries that could return no rows. Existing non-empty support histories remain available.

Across three state waves, transferred state bytes fell **55.8% at 25 users** and **55.3% at 50 users**. This is response-body size measured before any hosted compression, not network egress billing or an end-to-end browser latency guarantee.

## Performance evidence and remaining finding

The original [Phase 19 evidence](phase-nineteen.md) is retained. A fresh instrumented pre-change control, an intermediate tuned run, the final compact-response run and a same-build full-response diagnostic are saved separately under [tuning evidence](../../artifacts/phase-nineteen-tuning/). No build, browser test or other verification batch ran alongside each performance run. Each stage owned a fresh local replica set/database fixture and production server, with 25 or 50 authenticated users.

| Measurement | Control 25 | Final 25 | Control 50 | Final 50 |
| --- | ---: | ---: | ---: | ---: |
| Message-write p95, ms | 1,414 | 671 | 3,805 | 2,390 |
| State-read p95, ms | 1,681 | 2,849 | 3,409 | 6,780 |
| Mixed-workload p95, ms | 1,565 | 2,409 | 3,350 | 6,511 |
| State response bytes across three waves | 18,708,885 | 8,267,053 | 37,419,090 | 16,739,818 |
| Message transaction callback attempts | 220 | 26 | 662 | 51 |
| Unexpected HTTP responses | 0 | 0 | 0 | 0 |

**State latency and overall performance remain unresolved.** The final 50-user run exceeded the six-second diagnostic p95 threshold. The earlier tuned run also recorded higher state latency than the control, despite lower bandwidth and fewer queries. These results do not establish an overall speed improvement. The harness stopped further scaling; 100 users were not tested. Timing varies materially between local runs, so neither an SLA nor production capacity is claimed.

The [comparison](../../artifacts/phase-nineteen-tuning/comparison.json) records final build identity/source fingerprint, runtime profiles, control/final measurements and verification. The intermediate run is retained in `after/`; the final compact run is in `after-final/`; the same-build full-response diagnostic is in `after-legacy/`. Transaction profiles count attempts as well as successful operations, without recording request bodies or query arguments.

The same-build full-response diagnostic also had zero unexpected HTTP responses and preserved protected fixture data. State-read p95 was 6,316 ms at 25 users and 6,819 ms at 50 users (mixed p95 5,759/6,657 ms). Thus state latency remained high with either transport. Separate runs do not isolate causality or establish that the compact transport caused or cured the slowdown.

## Verification and preservation

- Message/state/related regressions: 19 passed. Separate isolation/support checks: 12 passed. Final catalogue/publication/full-stack/map/pinned-attempt/state checks: 16 passed. Counts overlap and must not be added as unique tests. The additional state-only rerun passed six tests.
- Final production build passed. Two-college authenticated HTTP checks: **118 passed**. Emulated browser/device/privacy/offline-draft checks: **39 passed**; no physical-device sign-off is claimed.
- Both final load stages had zero unexpected HTTP responses, idempotent retries created no duplicate records, and protected programme/team/Day One fixture documents were unchanged. The intentionally incremented Quest access-lock counter is recorded separately. Fixture submissions/messages were expected writes; real records and provider configuration were untouched.
- Publication/pinned-definition regressions cover changed definitions applying to future work while existing assignments retain their snapshots. Queue tests cover revocation while waiting, failed-request recovery and rollback of externally supplied transactions.

Next: investigate state-read query/CPU/event-loop costs under repeatable conditions before further scaling or declaring performance acceptance. Provider/staging configuration, named human UAT reviewers, physical devices and deployed backup/service acceptance remain outstanding. D05 still requires the original 33/34-mark rubric; no marks, thresholds or completion/academy policies were changed.
