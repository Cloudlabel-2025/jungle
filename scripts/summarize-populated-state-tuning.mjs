import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { localBuildIdentity } from './local-build-identity.mjs';
const root='artifacts/populated-state-tuning', read=async path=>JSON.parse(await readFile(path,'utf8'));
const result=await read(`${root}/repeats/summary.json`), baseline=await read('artifacts/local-readiness/summary.json');
assert.equal(result.completed,true);assert.equal(result.queuedSessionRevocation.passed,true);
assert.deepEqual(result.stages.filter(stage=>stage.size!==100).map(stage=>stage.size),[25,25,50,50]);
assert.deepEqual(await localBuildIdentity(),result.build);
const verification={};
for(const file of ['read-regressions.log','settlement-regressions.log','flow-regressions.log']){
 const log=await readFile(`${root}/${file}`,'utf8'),count=key=>Number(log.match(new RegExp(`# ${key} (\\d+)`))?.[1]);
 const value=verification[file]={tests:count('tests'),passed:count('pass'),failed:count('fail'),skipped:count('skipped')};
 assert.ok(value.tests>0);assert.equal(value.failed,0);assert.equal(value.skipped,0);
}
const http=JSON.parse((await readFile(`${root}/http.log`,'utf8')).split(/\r?\n/).find(line=>line.startsWith('{"checks"'))), browser=await read(`${root}/browser-result.json`);
assert.equal(http.passed,true);assert.equal(browser.passed,true);
const measurements=[];
for(const stage of result.stages){
 const raw=await read(`${stage.path}/19c-performance.json`);assert.equal(raw.completed,true);assert.equal(raw.errorFree,true);assert.equal(raw.protectedFixtureStateUnchanged,true);
 const value=raw.stages[0],before=baseline.measurements.find(row=>row.users===stage.size&&row.repeat===stage.repeat);
 measurements.push({users:stage.size,repeat:stage.repeat,stateP95ms:stage.stateP95ms,mixedP95ms:stage.mixedP95ms,
  baselineStateP95ms:before?.stateP95ms,baselineMixedP95ms:before?.mixedP95ms,
  errors:stage.errors,historyUnchanged:stage.protectedHistoryUnchanged,stable:stage.stable,runtime:stage.runtime,
  stateRouteProfile:value.routeProfile['GET /api/state'],fixtureProfile:stage.fixtureProfile,stateFieldBytes:stage.stateFieldBytes});
}
const gate=await read(`${root}/repeats/scaling-gate.json`);
const summary={...result,currentD05:d05Status,measurements,verification,verificationCountsOverlap:true,http,browser,scalingGate:gate,
  cpuProfile:{before:await read(`${root}/cpu-before/summary.json`),batched:await read(`${root}/cpu-batched/summary.json`),settlement:await read(`${root}/cpu-settlement/summary.json`)},
  limitations:'Instrumented, single-worker local HTTP with directly seeded legacy project/scheduled Quest history. Not every programme branch, distributed/hosted capacity, physical-device or external-service acceptance.',
  recordedAt:new Date().toISOString()};
await writeFile(`${root}/summary.json`,JSON.stringify(summary,null,2));
const rows=measurements.map(row=>`| ${row.users} | ${row.repeat} | ${row.baselineStateP95ms?.toLocaleString('en-US')||'Not run'} | ${row.stateP95ms.toLocaleString('en-US')} | ${row.mixedP95ms.toLocaleString('en-US')} | ${row.errors} |`).join('\n');
const document=`# Populated project, support and history state tuning

Current D05 decision: **${d05Status}**; see the [authoritative replacement approval](d05-approval.md). Run-time decision metadata below is historical.

Authorized on 11 December 2026: profile/tune project, support and history state reads, repeat realistic 25/50-user checks, try 100 only if stable, and preserve policies, assignments, progress, deadlines and history. External checks remain **BLOCKED**. D05 status at this run: **${result.d05}**. No deployment, cohort migration or live configuration/data change occurred.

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
${rows}

Status: **${result.status}**. Protected fixture records remained unchanged in all completed stages. The original 16-collection comparison excludes only expected access/version lock counters and compares seeded messages/questions separately from intended new submissions. Policies, pinned definitions, assignments, progress, deadlines and stored history were retained.

## 100-user gate

${gate.allow100?'Both repeats at 25 and 50 users met all diagnostic limits, so one 100-user stage was permitted and is recorded above.':'100 users were not attempted: not all four smaller runs met the stability limits.'} The gate and individual results are retained. Even a local pass does not certify deployed capacity, multi-worker behavior or an institutional SLA.

## Verification and remaining acceptance

The production build passed. Read regressions: ${verification['read-regressions.log'].passed} passed; settlement regressions: ${verification['settlement-regressions.log'].passed} passed; flow regressions: ${verification['flow-regressions.log'].passed} passed. Counts overlap. Tests cover read equivalence/order/limits, hidden fields, fresh updates, empty initial collections, large history, parallel colleges with identical IDs, deadline settlement, recovery, private state and protected scheduled flow. The realistic fixture smoke check passed.

Final-build authenticated tenant HTTP checks passed **${http.checks} checks**; emulated browser/privacy/offline checks passed **${browser.checks} checks**. Queued account-version revocation and deactivation returned private-safe JSON 401s while healthy queued users retained their identities. No physical-device sign-off is claimed.

The [combined evidence](../../artifacts/populated-state-tuning/summary.json) records current build identity, application-source fingerprint, source profiles, per-run query/transaction profiles, fixture counts and the scaling gate. Git HEAD alone does not identify this working build. Prior local changes and earlier measurement evidence were retained.

${result.stages.every(stage=>stage.stable)?'Next is repeatable hosted/multi-worker acceptance once access/configuration is available; this local result does not complete Phase 17–19 production acceptance.':'The remaining local performance finding must be addressed before larger-load or production acceptance; the table records its practical extent.'} External-service checks, hosted/human UAT, physical devices and provider recovery remain pending. D05's current disposition is in the [decision register](policy-specification.md#decision-register); this run's historical status does not reopen that decision. Assessment formulas were not changed by tuning.
`;
await writeFile('docs/programme-policy/populated-state-tuning.md',document);
console.log(JSON.stringify({status:result.status,measurements:measurements.map(({users,repeat,stateP95ms,mixedP95ms,stable})=>({users,repeat,stateP95ms,mixedP95ms,stable})),allow100:gate.allow100}));
