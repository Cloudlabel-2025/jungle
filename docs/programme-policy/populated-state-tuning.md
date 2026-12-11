# Populated project, support and history state tuning

**Later execution:** [bounded admission tuning and retests](local-completion.md) passed both 25-user and 50-user repetitions; the gated 100-user run retained a latency finding. The measurements below remain the earlier read-batching experiment and do not override the later acceptance boundaries.

**Later decision update:** [D05 is now approved](d05-approval.md) using the existing 33-mark rubric. Pending/source-required statements below describe this historical run and are superseded by that approval. External checks remain blocked; performance findings are unchanged.

Authorized on 11 December 2026: profile/tune project, support and history state reads, repeat realistic 25/50-user checks, try 100 only if stable, and preserve policies, assignments, progress, deadlines and history. External checks remain **BLOCKED** and D05 remains **PENDING**. No deployment, cohort migration or live configuration/data change occurred.

## Profiling and implementation

The populated source profile identified database command/driver work and repeated serialization. Tasks were approximately 97.6 KB and pinned project attempts approximately 40 KB of each full state, in addition to approximately 205 KB of project definitions. History reads also exposed repeated settlement transactions: the prior 50-user control recorded 20 state-route transactions with 50 callback attempts while peers requested settlement of the same team journals.

- Independent project/ledger/history reads now use a scoped union cursor. Each collection retains its original match filters, sort, existing limit and record contents. Records are individually wrapped, rather than collected into one aggregate document; the regression includes over 16 MB of history. Default schema fields marked select:false stay excluded, matching the old find behavior. Tenant selection still comes from the current connection context. No private snapshot cache, joins multiplying records, new truncation or pagination was introduced.
- Support detail reads are likewise batched, and effort reads run alongside them. Existing SLA breach recording, calendar rules, ticket/staff scope, source corrections and private/public projections remain. The bounded timezone-formatter cache now also serves SLA formatting/validation; calendar policies and computed results are not cached.
- Identical settlement scopes wait per database connection and sorted user-ID set before checking pending work. Every turn checks current deadlines/journals afresh; transactions, unique event keys, penalties, recovery and settlement formulas are retained. Overlapping different scopes continue to coordinate through the original database transactions. No authorization or response data is shared between callers. The new test covers a deadline becoming due while a prior turn is waiting, an exactly-once penalty, a preserved assigned deadline and release after failure.
- The HTTP state path lets NextResponse.json perform JSON/date serialization once. Direct service callers retain their JSON-normalized snapshot contract. The existing optional definition transport and full legacy wire response remain compatible. No UI navigation or assessment policy was changed.

The isolated 25-player source experiment took 6,834 ms before changes, 6,285 ms after read batching and 4,314 ms after settlement serialization. It excludes HTTP admission/session overhead; its timings are supporting diagnostics, not a capacity pass.

## Realistic 25/50-user retests

The same workload/fixture profile as the [previous realistic readiness checks](local-readiness-checks.md) was used: two pinned projects/50 tasks/20 project events/50 messages per five-player team, plus five journals, five progress records, two closed tickets/six events and six private Quest help threads per player. The baseline maximum remains 33. These are synthetic, directly seeded legacy project/scheduled Quest records, not institutional production exports or every scheduled-sprint/Academy branch.

Each run owned a new database/replica set and production server on the recorded build. No other build/test batch ran alongside load measurements. Errors, identities, private Quest/project/journal/support scope, idempotency and protected history were checked. Six-second state and mixed p95 limits, zero unexpected responses and the 1,536 MiB server RSS limit were retained. Both requested smaller sizes were collected as bounded diagnostics; latency failures never permit 100 users.

| Users | Repeat | Previous state p95, ms | Tuned state p95, ms | Tuned mixed p95, ms | Unexpected HTTP |
| --- | --- | ---: | ---: | ---: | ---: |
| 25 | 1 | 7,925 | 5,930 | 4,528 | 0 |
| 25 | 2 | 7,960 | 7,008 | 4,402 | 0 |
| 50 | 1 | 12,625 | 11,552 | 8,865 | 0 |
| 50 | 2 | 13,885 | 10,217 | 8,267 | 0 |

Status: **LOCAL_PERFORMANCE_FINDING**. Protected fixture records remained unchanged in all completed stages. The original 16-collection comparison excludes only expected access/version lock counters and compares seeded messages/questions separately from intended new submissions. Policies, pinned definitions, assignments, progress, deadlines and stored history were retained.

## 100-user gate

100 users were not attempted: not all four smaller runs met the stability limits. The gate and individual results are retained. Even a local pass does not certify deployed capacity, multi-worker behavior or an institutional SLA.

## Verification and remaining acceptance

The production build passed. Read regressions: 17 passed; settlement regressions: 5 passed; flow regressions: 20 passed. Counts overlap. Tests cover read equivalence/order/limits, hidden fields, fresh updates, empty initial collections, large history, parallel colleges with identical IDs, deadline settlement, recovery, private state and protected scheduled flow. The realistic fixture smoke check passed.

Final-build authenticated tenant HTTP checks passed **118 checks**; emulated browser/privacy/offline checks passed **39 checks**. Queued account-version revocation and deactivation returned private-safe JSON 401s while healthy queued users retained their identities. No physical-device sign-off is claimed.

The [combined evidence](../../artifacts/populated-state-tuning/summary.json) records current build identity, application-source fingerprint, source profiles, per-run query/transaction profiles, fixture counts and the scaling gate. Git HEAD alone does not identify this working build. Prior local changes and earlier measurement evidence were retained.

The remaining local performance finding must be addressed before larger-load or production acceptance; the table records its practical extent. External-service checks, hosted/human UAT, physical devices and provider recovery remain pending. D05 still requires the original 33/34-mark rubric or an approved authoritative replacement; assessment formulas were not changed.
