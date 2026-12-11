import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { localBuildIdentity } from './local-build-identity.mjs';
const root='artifacts/local-readiness', json=async path=>JSON.parse(await readFile(path,'utf8'));
const result=await json(`${root}/repeats/summary.json`), gate=await json(`${root}/repeats/scaling-gate.json`);
assert.equal(result.completed,true);assert.equal(result.queuedSessionRevocation.passed,true);
assert.deepEqual(result.stages.filter(stage=>stage.size!==100).map(stage=>stage.size),[25,25,50,50]);
const identity=await localBuildIdentity();assert.deepEqual(identity,result.build);
const regressionLog=await readFile(`${root}/regressions.log`,'utf8');
const count=key=>Number(regressionLog.match(new RegExp(`# ${key} (\\d+)`))?.[1]);
const regressions={tests:count('tests'),passed:count('pass'),failed:count('fail'),skipped:count('skipped')};
assert.ok(regressions.tests>0);assert.equal(regressions.failed,0);assert.equal(regressions.skipped,0);
const http=JSON.parse((await readFile(`${root}/http.log`,'utf8')).split(/\r?\n/).find(line=>line.startsWith('{"checks"')));assert.equal(http.passed,true);
const measurements=[];
for(const stage of result.stages){
 const raw=await json(`${stage.path}/19c-performance.json`);
 assert.equal(raw.completed,true);assert.equal(raw.errorFree,true);assert.equal(raw.protectedFixtureStateUnchanged,true);
 const record=raw.stages[0];
 measurements.push({users:stage.size,repeat:stage.repeat,stateP95ms:stage.stateP95ms,mixedP95ms:stage.mixedP95ms,
  messageP95ms:record.endpoints['message-write'].p95ms,unexpectedResponses:stage.errors,
  protectedHistoryUnchanged:stage.protectedHistoryUnchanged,peakServerRssMiB:stage.runtime.peakServerRssMiB,
  stateResponseBytes:record.endpoints['state-read'].totalBytes,initialFieldBytes:record.stateFieldBytes,fixtureProfile:stage.fixtureProfile});
}
const summary={...result,currentD05:d05Status,scalingGate:gate,regressions,http,measurements,recordedAt:new Date().toISOString(),
 limitations:'Synthetic pinned-project/scheduled-Quest workload, direct seeding, local single-worker HTTP only. Not full institution data, every programme branch, physical devices, distributed capacity or hosted/provider acceptance.'};
await writeFile(`${root}/summary.json`,JSON.stringify(summary,null,2));
const row=measurements.map(v=>`| ${v.users} | ${v.repeat} | ${v.stateP95ms.toLocaleString('en-US')} | ${v.mixedP95ms.toLocaleString('en-US')} | ${v.unexpectedResponses} | ${v.peakServerRssMiB} |`).join('\n');
const document=`# Realistic local readiness checks

Current D05 decision: **${d05Status}**; see the [authoritative replacement approval](d05-approval.md). Run-time decision metadata below is historical.

Authorized on 11 December 2026: repeat 25/50-user tests with realistic fixtures, test queued-session revocation, and try 100 users only if stable. Preserve existing records/policies; external checks remain **BLOCKED**. D05 status at this run: **${result.d05}**. No deployment or live configuration/data migration occurred.

## Realistic fixture and preservation checks

Every load run owned a fresh local MongoDB replica set/database and production server. The fixture guard verifies the exact owned loopback server and a disposable namespace; no dotenv, real cohort adoption or provider credentials are used by the fixture launcher.

Each five-player team had two pinned projects (one cleared and one active), 50 assigned tasks with frozen deadlines and submission/contribution history, 20 project events, and 50 historical messages (20 project-team and 30 Quest-room messages). Each player had five completed-module records, five journals, two closed help tickets/six support events, and six private Quest help threads with staff replies. Baseline fixtures retained the existing maximum of 33; no D05 rubric was resolved or rescaled. This profile populates legacy project history and scheduled Quest; it does not populate every scheduled-sprint or Academy branch. Load/revocation probes use single-database routing; two-college behaviour is checked separately by the authenticated HTTP smoke checks.

The richer records were seeded directly for controlled payload/record counts; this is not a complete programme lifecycle rehearsal or a claim that every record was created through the UI. The fixture smoke check verifies pinned definitions, own-player journals/support/Quest privacy, task/team scope, room history and unchanged protected rows.

Across all completed load runs, identities, private Quest isolation and scoped project/journal/support projections passed. Protected records in 16 collections remained unchanged. Only expected new synthetic messages/help questions and normal session activity were created. The cohort access lock, Quest-week version lock and baseline Quest-access revision counters are excluded from content preservation comparisons; their increments are expected concurrency controls. Seeded message/question history is compared separately from newly submitted records. Retry checks created no duplicate messages/questions.

## Queued-session revocation

The probe held all four actual state-read slots in a disposable server using a test-only preload, then confirmed a valid target request was queued after its initial authentication. Revocation occurred before releasing the holders. Both account-version revocation and account deactivation returned structured **401** responses with no private state. Healthy queued neighbours retained their own identities, stale sessions were denied and fresh authorized sessions worked. Protected policies/assignment/history records were unchanged.

The probe found an asynchronous response-handling defect: the state handler returned the queued promise without awaiting it inside its error-handler block. Authorization rejected the revoked session, but Next emitted a server error instead of the expected JSON 401. The application fix adds the await, retaining the existing authorization decision and error format. The pre-fix failed evidence is retained separately. The final probe passes both cases; no production-only testing endpoint or auth bypass was added.

## Repeated 25/50-user measurements

Each size was run twice using fresh fixtures, the same measured three-wave state/Quest/message workload and the same verified production build. No other build or verification batch ran concurrently with these measurements. The state and mixed-workload p95 limits were both set to 6,000 ms before testing. Unexpected responses, identity/history failures, unavailable metrics or RSS above 1,536 MiB stop the diagnostic batch.

| Users | Repeat | State-read p95, ms | Mixed p95, ms | Unexpected HTTP | Peak server RSS, MiB |
| --- | --- | ---: | ---: | ---: | ---: |
${row}

The 25-user runs exceeded the state-read latency limit. The initial runner stopped there; that evidence is retained. Because both runs had clean identity/preservation/resource checks, the explicitly requested 50-user runs were collected as bounded diagnostics, not as a stability pass or permission to try 100 users. Thresholds were not relaxed. These richer-fixture measurements are not a direct before/after comparison with the earlier sparse-fixture timings.

## 100-user gate and remaining work

Gate result: **${gate.allow100?'eligible after both repeats at both smaller sizes passed':'BLOCKED — the smaller runs did not all pass'}**. ${result.unrunActorCounts.includes(100)?'No 100-user fixture or load test was started.':'The eligible 100-user measurement is included above; local measurement is not deployed-capacity acceptance.'}

The remaining local finding is state-response latency with populated assignments/support/history. Next is profiling those populated sections and evaluating scoped/paginated history reads while preserving full stored history and frozen assignments. Hosted configuration, human CC/MC UAT, physical-device checks, provider backup/restore and deployed capacity acceptance remain pending. D05's current disposition is recorded in the [decision register](policy-specification.md#decision-register); historical Pending metadata is not a new source blocker.

## Verification and evidence

The fresh production build passed; ${regressions.passed} focused regressions and ${http.checks} authenticated HTTP checks across two synthetic colleges passed. The fixture smoke check and both actual queued-revocation cases passed. No new physical-device/browser sign-off is claimed for this check batch.

The [combined evidence](../../artifacts/local-readiness/summary.json) records the build ID, current application-source fingerprint, fixture counts, raw measurement locations, revocation proof and scaling decision. Git HEAD alone does not identify this working build; pre-existing workspace changes were retained. [Queued request events](../../artifacts/local-readiness/queued-session-events.json) contain test markers/phases, not cookies or private request bodies. [Scaling gate](../../artifacts/local-readiness/repeats/scaling-gate.json) records the decision to permit or block 100 users.
`;
await writeFile('docs/programme-policy/local-readiness-checks.md',document);
console.log(JSON.stringify({status:summary.status,measurements:measurements.map(({users,repeat,stateP95ms,mixedP95ms})=>({users,repeat,stateP95ms,mixedP95ms})),allow100:gate.allow100,regressions:regressions.passed,httpChecks:http.checks}));
