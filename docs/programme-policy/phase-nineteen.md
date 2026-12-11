# Phase 19A–19C: local isolation, restore and performance evidence

Follow-up: [message/state profiling and tuning](phase-nineteen-tuning.md) preserves this original evidence and records new 25/50-user measurements. Writes and response bandwidth improved; state latency remains unresolved.

Authorized on 11 December 2026: "Start Phase 19A–19C together using disposable local fixtures and separate evidence. Preserve existing policies, assignments, progress, deadlines and history. Keep external-service checks blocked and D05 pending."

Local execution is complete within this scope. Isolation and restore checks passed. Performance measurements found a 50-user message-write latency issue and stopped before 100 users. This is not production capacity or recovery acceptance. External-service checks remain **BLOCKED** and D05 remains **PENDING**.

The [combined evidence index](../../artifacts/phase-nineteen/summary.json) records the build ID, local HEAD and an application-source fingerprint. Existing uncommitted work was retained; HEAD alone is not the tested build identity. The production build passed (`tmp/phase-nineteen-build.log`). No application business logic or live configuration was changed for this phase.

## 19A: tenant isolation

Results: **48 regression tests passed, 0 failed, 0 skipped**, plus **118 authenticated HTTP checks passed** across two synthetic colleges and their three core roles.

Coverage includes deliberately repeated IDs across college databases, concurrent tenant contexts, transaction rollback isolation, scoped private files, college sessions/routing, origin checks, Quest private queues and public results, group discussion/lecturer grant scope and revocation, team messaging and access-restricted files. Lecturer service checks and the three-core-role HTTP checks are distinct coverage, not a claim that every lecturer case was exercised through a browser.

Evidence:

- [Isolation regression TAP](../../artifacts/phase-nineteen/19a-isolation.tap).
- [HTTP verification output](../../artifacts/phase-nineteen/19a-http.log).

The existing HTTP rehearsal creates, changes and deletes only its own disposable college fixtures. It does not use the live registry or alter real college lifecycle state. Local API/driver tests do not certify CDN behaviour, deployed tenant domains or human UAT.

## 19B: backup and restore

The [disposable-only restore launcher](../../scripts/check-phase-nineteen-restore.mjs) owns a fresh local replica set and creates its source and restore databases there. It reuses the application's BSON backup/restore functions, not the general `backup-verify.mjs` CLI against `.env.local`.

**Nine verification cases passed**. The final rehearsal covered:

| Synthetic database | Collections | Documents | Backup + restore time |
| --- | ---: | ---: | ---: |
| Registry | 3 | 4 | 350 ms |
| Tenant A | 112 | 42 | 4,878 ms |
| Tenant B | 112 | 42 | 5,411 ms |

Saved BSON was restored into separate empty databases. Document hashes, collection options and indexes matched. Checks verified unique-index enforcement, registry mappings, stored session references, credential-hash verification, baseline/Quest records, application-level Quest/discussion reads and private-report byte hashes. All source inventories were unchanged after the rehearsal.

The wrapper validates every backup file, checksum, BSON document count and collection name before calling restore. Corrupt, truncated and missing files were each rejected while the target still contained zero collections. This preflight is scoped to the local rehearsal; the existing general-purpose backup CLI was not silently changed.

Retention coverage verifies restored TTL definitions and the exact expiry boundary using future-dated fixture records. It does not certify the TTL monitor's scheduling, actual provider deletion or a production cleanup job.

[Restore evidence](../../artifacts/phase-nineteen/19b-restore.json) records the checks and local backup directory. Retained backup files contain synthetic data only under ignored `.data/phase-nineteen-backups/`. All owned replica-set processes/connections were stopped after execution.

Limits: writers were stopped during backup. These timings are local rehearsal measurements, not RTO/RPO guarantees. Registry mapping data was verified unchanged, while restored application reads used explicit isolated contexts; no live mappings were redirected. No Atlas snapshot/PITR recovery, real Blob/S3 objects, secrets/key recovery, restored login UI, encrypted integration token recovery or institutional backup-access policy was certified.

## 19C: authenticated local performance

The [load launcher](../../scripts/check-phase-nineteen-load.mjs) starts a fresh production server and an exactly sized synthetic fixture for each level. It measures 25 users/five groups, then 50 users/ten groups. Each user authenticates over loopback HTTP. Three read waves cover state, private Quest and group messages; concurrent writes exercise group messages and private help submissions. Successful requests are retried to verify idempotency, followed by an authorized HTTP reread after a simulated four-second poll interval.

The six-second p95 limit is a diagnostic stop rule for this experiment, not an approved application SLA. Other stop rules are unexpected HTTP errors and server RSS above 1,536 MiB. No other build, restore or test batch ran concurrently with the final load measurement.

| Measurement | 25 users | 50 users |
| --- | ---: | ---: |
| Workload requests, excluding login setup | 279 | 554 |
| Unexpected HTTP responses | 0 | 0 |
| Overall p50 | 295 ms | 900 ms |
| Overall p95 | 1,889 ms | 8,396 ms |
| State-read p95 | 2,019 ms | 3,997 ms |
| Quest-read p95 | 848 ms | 1,355 ms |
| Message-read p95 | 262 ms | 748 ms |
| Message-write p95 | 1,669 ms | 10,738 ms |
| Quest-write p95 | 148 ms | 1,046 ms |
| Observed peak server RSS | 337 MiB | 414 MiB |
| Mongoose operations | 11,029 | 25,522 |
| Server CPU time during stage | 9,594 ms | 31,422 ms |

At 50 users, overall p95 exceeded the diagnostic limit. **The 100-user stage was not executed.** Highest measured write latency was in messaging. Profile its shared cohort serialization in `sendTeamMessage` before changing it: these timings do not establish the sole bottleneck. State responses were approximately 249 KB, another candidate for measured payload reduction. No locking, idempotency or scope protection was removed to improve a benchmark.

The simulated poll observed a successful submission after approximately 4.0 seconds. This is an authenticated HTTP reread, not a fresh browser/device, cross-device delivery or production latency guarantee. Phase 16's earlier browser evidence is separate.

Instrumentation records Mongoose operation counts, child-server CPU, sampled RSS/heap and event-loop delay without request contents or credentials. It has overhead. RSS/heap exclude the parent load generator, MongoDB and browser/WebContainer processes; event-loop and peak-memory figures include the instrumented server's lifetime. Mongoose operation categories are not an independent MongoDB network/profiler trace.

Preservation checks compared programme and team documents plus baseline content/version/deadlines/results/history before and after workload writes. The sole excluded field is the documented `DayOneRecord.questAccessRevision` write-lock counter, which successful Quest/discussion operations intentionally increment. Its counts are recorded separately. Protected data matched at both completed levels.

Evidence:

- [Performance measurements](../../artifacts/phase-nineteen/19c-performance.json).
- [Per-request timing/status/byte samples](../../artifacts/phase-nineteen/19c-http-samples.json).
- [Performance and fixture-safety regressions](../../artifacts/phase-nineteen/19c-regressions.tap): **10 passed, 0 failed, 0 skipped**.

Initial harness diagnostics are retained separately: a Windows preload URL issue, a preliminary fixture that preloaded 100 accounts, and an overly broad preservation hash that included the legitimate lock counter. The final run uses matching fixture sizes, canonical data comparison and the documented lock-counter exclusion. Preliminary measurements are not substituted for the final evidence.

## Reproduction and preservation

The helper creates its own MongoDB replica and refuses remote URIs, different local servers and non-fixture namespaces. Child environment construction does not inherit provider credentials or live database settings. Runtime database variables are set explicitly before fixture creation; no test launcher loads `.env.local`. Next may read its normal environment files, but explicit disposable database/auth/provider overrides take precedence in the child server.

Run the production build first. Run benchmarks sequentially after other heavy work has finished:

```text
npm run build
node scripts/check-day-one.mjs --all --test-file=college-tenancy.test.mjs --test-file=college-routing.test.mjs --test-file=request-origin.test.mjs --test-file=question-quest.test.mjs --test-file=question-quest-results.test.mjs --test-file=group-discussion.test.mjs --test-file=team-messages-database.test.mjs --test-file=alumni-file-access.test.mjs --test-file=academy-studio-file-access.test.mjs
node scripts/check-college-http.mjs
node scripts/check-phase-nineteen-restore.mjs
node scripts/check-phase-nineteen-load.mjs
node scripts/check-day-one.mjs --all --test-file=phase-nineteen-safety.test.mjs --test-file=snapshot-performance.test.mjs --test-file=flight-write-performance.test.mjs --test-file=workspace-performance.test.mjs --test-file=reconcile-performance.test.mjs
```

Retain each command's output in its separate evidence file before running `node scripts/summarize-phase-nineteen.mjs`. The summary distinguishes a completed benchmark execution from a passing capacity claim.

No live policy, assignment, roster, progress, deadline, result or history was modified. No real email, webhook, invitation, media operation, scheduler run, provider cleanup, database adoption or deployment was performed. The original runbook and Phase 18 tracking copy were not edited. D05 remains pending and the existing fixture marks are neither reconciled nor rescaled.

## Remaining work

1. Profile message-write contention and state payload/query cost. Any later tuning must preserve authorization, transaction safety, idempotency, assignments and history. Rerun the same 25/50-user workload before attempting 100 users.
2. Continue Phase 17 service setup and Phase 18 current-build hosted/human UAT. Their statuses remain open/Blocked.
3. Verify representative deployed classroom load, actual function/database region, target devices, network behaviour and provider-backed recovery/retention when access and approved criteria are available.

Phase 19 production/staging acceptance is not complete. Phase 20 is not implied to have passed. External-service acceptance remains Blocked and D05 remains Pending.
