# State-read profiling and tuning

**Later decision update:** [D05 is now approved](d05-approval.md) using the existing 33-mark rubric. Pending/source-required statements below describe this historical run and are superseded by that approval. External checks remain blocked; performance findings are unchanged.

Later evidence: [realistic local readiness checks](local-readiness-checks.md) found state-read p95 above the diagnostic limit in both repeated 25/50-user workloads with populated history. The earlier sparse-fixture measurements below remain historical evidence; 100-user testing is blocked by the newer findings.

Authorized on 11 December 2026: profile and tune state reads, rerun 25/50-user tests, and preserve policies, assignments, progress, deadlines and history. External-service acceptance remains **BLOCKED**; D05 remains **PENDING**. Work is local and uses owned disposable fixtures. No deployment or live-data migration is included.

## Findings and changes

The fresh instrumented control recorded state-read p95 of 4,941 ms at 25 users and 6,348 ms at 50 users. The state route repeatedly reads across many collections through a 20-connection pool. At 25 users, ordinary reads reached approximately 400–540 ms maximum wall time while concurrent requests competed for connections/event-loop time. The CPU profile also identified repeated timezone formatter construction among application costs. These are local observations, not database-provider latency measurements.

- State assembly now allows four active requests per database connection in each worker, with up to 128 waiting. This bounds database fan-out without caching or combining responses. FIFO jobs retain their request context, a second connection has its own limit, disconnected queued requests are removed, and failed reads release their slots. Excess queued work receives a retryable 503. Other workers and non-state endpoints retain their existing execution paths.
- The state handler revalidates the session after admission, including account version, active status, role and password-change requirements. Snapshot scope is still resolved fresh. No authorization result or private response is reused across requests.
- Timezone formatters use a bounded 64-entry cache of Intl formatter machinery. Dates, calendars, policies and computed results are never cached. Existing locales/options, date precision, DST handling and calendar rules are retained.
- Support/effort, attendance and Week 1 protection reuse cohort documents already loaded within the same authorized snapshot. New requests still load current data; transactional callers keep their independent reads. Empty challenge/task-event/effort identifier sets skip queries that cannot return records.
- Scope resolution fetches only the gamer IDs it needs and restricts a player's team lookup in the database. The same cohort, team and staff authority filters remain in force.
- The flight guard skips stage lookup when the existing route policy allows that route for both intro states. Protected routes still resolve stage and enforce the existing guard. State itself still builds the appropriate flight/expedition projection.

The separate project-definition response negotiation from the [earlier tuning follow-up](phase-nineteen-tuning.md) is retained. Pinned assignments, baseline rubrics, results, history, completion/academy policies and deadlines were not changed.

## Evidence

The [evidence directory](../../artifacts/phase-nineteen-state-tuning/) retains the fresh control separately from final measurements, query timing/count profiles, CPU profiles, regression logs and build identity. Query instrumentation records collection/operation and elapsed time, without arguments or request bodies.

The focused source-only CPU experiment ran 25 independent snapshots after warming one request: elapsed time fell from 5,954 to 1,881 ms. This experiment excludes HTTP/session overhead and the HTTP admission queue, and used the source revision before the final flight-guard optimization. It is supporting diagnostic evidence, not HTTP capacity acceptance.

Final HTTP measurements and verification are recorded in the comparison alongside the tested build ID and application-source fingerprint. The working tree contains retained earlier changes; Git HEAD alone does not identify the tested build. Local timings are subject to host variability. No 100-user, physical-device, hosted-provider or production-capacity acceptance is claimed.

## Final 25/50-user retest

Both stages completed with zero unexpected HTTP responses, correct authenticated response identities and unchanged protected fixture documents. The same three-wave state/Quest/message workload, negotiated definition transport, fresh production server and exactly sized synthetic databases were used for control and final runs. No other build or verification batch ran alongside either final load stage.

| Measurement | Control 25 | Final 25 | Control 50 | Final 50 |
| --- | ---: | ---: | ---: | ---: |
| State-read p95, ms | 4,941 | 3,489 | 6,348 | 5,915 |
| Mixed-workload p95, ms | 4,303 | 2,244 | 6,049 | 4,674 |
| Server CPU, ms | 18,687 | 11,843 | 23,188 | 22,062 |
| Database operations across measured workload | 9,318 | 8,349 | 18,520 | 16,235 |
| Unexpected HTTP responses | 0 | 0 | 0 | 0 |

State p95 improved approximately 29% at 25 users and 7% at 50 users in this pair of runs. The final mixed-workload measurements were within the existing six-second diagnostic threshold; state p95 at 50 users remains close to six seconds. This is a modest local improvement at 50 users, not a production-readiness claim or proof of repeatable capacity. Message-write p95 varied from 1,175 to 1,172 ms at 25 users and from 1,686 to 2,202 ms at 50 users; the write implementation was retained, and an overall improvement for every endpoint is not claimed.

The intermediate `after/` run stopped at an identity assertion: the initial scheduler did not preserve each waiting request's async context. This was corrected by binding each job at enqueue time. A regression with three accounts sharing one connection verifies context preservation; the corrected `after-final/` load run verifies every successful state response's authenticated user identity. The stopped evidence remains separate and is not counted as a successful retest.

## Verification and remaining acceptance

- Final production build passed (`build-context-fix.log`); whitespace checks passed.
- Regression batches passed with zero failures/skips: 41 state/calendar/attendance/support/isolation checks; 16 freshness/transport/discussion/protected-UAT checks; seven guard checks; nine post-fix context/isolation/freshness/transport checks; and one expanded preservation check. These counts overlap and are not a unique-test total.
- Final-build authenticated HTTP verification passed **118 checks** across two colleges/three core roles. Emulated browser/privacy/offline checks passed **39 checks**, including logout/back navigation and retained unsent drafts. No physical-device sign-off is claimed.
- The expanded snapshot check compares 18 stored collections before/after fresh reads, including programme policy/releases, baseline records/results, teams, Week 1 learners/levels/attempts/events, sprints/tasks/events, project attempts/events, progress and academy assignments. A fresh request sees a changed cohort configuration; queued account revocation is rejected. No stored protected rows changed during these reads.
- Final load stages retained the original fixture preservation/idempotency checks. Intended fixture message/help submissions and Quest access-lock counters remain distinct from protected records. No real policies, assignments, progress, deadlines, results or history were edited.

The [machine-readable comparison](../../artifacts/phase-nineteen-state-tuning/comparison.json) indexes measured results, runtime profiles, test batches, final build identity and limitations. The diagnostic finding is improved locally; repeatability/capacity beyond this run, physical devices, hosted/human UAT and provider backup/service acceptance remain pending. External-service checks remain **BLOCKED**, and D05 requires the original 33/34-mark rubric. No deployment or live cohort release occurred.
