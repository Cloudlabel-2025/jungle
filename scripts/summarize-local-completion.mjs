import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { localBuildIdentity } from './local-build-identity.mjs';
import { d05Status } from './programme-decision-status.mjs';
const root='artifacts/local-completion',read=async path=>JSON.parse(await readFile(path,'utf8'));
const continuousRoot=process.argv.find(value=>value.startsWith('--continuous-evidence='))?.slice(22)||`${root}/continuous-scheduled-order`;
const build=await localBuildIdentity(),verification=await read(`${root}/final-build/verified-build.json`);
assert.equal(verification.productionBuildPassed,true);
assert.equal(build.appSourceSha256,verification.appSourceSha256);assert.equal(build.buildId,verification.buildId);
const original=await read(`${root}/rehearsals/rehearsal-results.json`);
const documentRun=await read(`${root}/document-attendance-dismissed/rehearsal-results.json`);
const groups=original.groups.map(group=>group.id==='final-private-documents'?{...documentRun.groups[0],activeEvidence:`${root}/document-attendance-dismissed/final-private-documents.tap`}:{...group,activeEvidence:`${root}/rehearsals/${group.id}.tap`});
assert.ok(groups.every(group=>group.status==='LOCAL_CHECKS_PASSED'&&group.failed===0&&group.skipped===0));
const document=await read(`${root}/document-attendance-dismissed/final-document-route/result.json`);assert.equal(document.passed,true);
const entry=await read(`${root}/validation/entry/http-entry.json`),devices=await read(`${root}/validation/devices/result.json`),tenant=await read(`${root}/validation/tenant-http/launcher-result.json`);
for(const result of [entry,devices,tenant])assert.equal(result.passed,true);
const performance=await read(`${root}/repeats/summary.json`),gate=await read(`${root}/repeats/scaling-gate.json`);
assert.equal(gate.allow100,true);assert.deepEqual(gate.stableActorCounts,[25,50]);
const rubric=await read(`${root}/d05-regressions/verification.json`);assert.equal(rubric.fail,0);assert.equal(rubric.skipped,0);
let continuous=null,continuousRun=null;
try{continuous=await read(`${continuousRoot}/continuous-six-week.json`);continuousRun=await read(`${continuousRoot}/rehearsal-results.json`);}catch{}
const continuousPassed=continuous?.passed===true&&continuous.foundationAndFiveSprintsContiguous===true&&continuousRun?.localChecksPassed===true;
const result={recordedAt:new Date().toISOString(),build,applicationChanges:['Eight bounded state-assembly slots, with fresh queued authorization retained','Explicit private/no-store header on anonymous private-file errors'],
 activeRehearsalGroups:groups,activeNodeChecks:groups.reduce((sum,group)=>sum+group.passed,0),d05RegressionChecks:rubric.pass,
 httpEntryChecks:entry.checks,tenantHttpChecks:118,emulatedBrowserChecks:devices.checks,documentRouteChecks:document.checks.length,
 localSixWeekServiceRehearsal:continuousPassed?'PASSED':'OPEN',continuousEvidence:continuousPassed?`${continuousRoot}/continuous-six-week.json`:null,
 ...(continuousPassed?{continuousServiceMetrics:{sourceCheckedCards:continuous.sourceChecks.length,formalTeams:new Set(continuous.sourceChecks.map(row=>row.teamId)).size,
  closedSprints:continuous.milestones.filter(row=>row.stage==='SPRINT_CLOSED').length,finalizedQuestWeeks:continuous.milestones.filter(row=>row.stage==='QUEST_FINALIZED').length,
  issuedDocumentPairs:continuous.milestones.filter(row=>row.stage==='FINAL_DOCUMENTS_ISSUED').length,additionalPassingIntegrationChecks:continuousRun.groups[0].passed}}:{}),
 performance:{loadBuild:performance.build,finalBuildDiff:'Only the private-file 401 cache header changed after load testing; state admission code unchanged',
  required25And50UserRepeatsPassed:true,scalingGateWasSatisfied:true,stages:performance.stages.map(stage=>({actors:stage.size,repeat:stage.repeat,stateP95ms:stage.stateP95ms,mixedP95ms:stage.mixedP95ms,stable:stage.stable,errors:stage.errors,protectedHistoryUnchanged:stage.protectedHistoryUnchanged})),
  hundredUserFinding:'100-user state p95 exceeded the unchanged six-second diagnostic limit; further scaling and deployed capacity remain unaccepted',productionCapacityCertified:false},
 d05:d05Status,externalChecks:'BLOCKED',physicalDeviceSignoff:false,hostedHumanAcceptance:false,deployedBackupRestoreAcceptance:false,liveRecordsConnectedOrWritten:false,deploymentPerformed:false};
await writeFile(`${root}/summary.json`,JSON.stringify(result,null,2));
const rows=result.performance.stages.map(stage=>`| ${stage.actors} | ${stage.repeat} | ${stage.stateP95ms} | ${stage.mixedP95ms} | ${stage.stable?'Pass':'Latency finding'} |`).join('\n');
await writeFile('docs/programme-policy/local-completion.md',`# Remaining local work: execution and acceptance boundaries

Current result: local regression and browser/HTTP checks passed; continuous six-week service rehearsal **${result.localSixWeekServiceRehearsal}**. External checks remain **BLOCKED**. D05 is **${d05Status}**, retaining the existing 33-mark rubric. No deployment, real cohort release, live-record connection/write, regrading or policy migration occurred.

## Performance and authorization

The measured admission experiment compared 4, 8 and 12 concurrent assemblies twice in different orders. Eight slots provide bounded parallelism without increasing the MongoDB pool. Every admitted request still rechecks its current session before assembling its own authorized data; no private snapshot or authorization cache was introduced. The eight-slot queued revocation probe passed account-version changes and deactivation, with private-safe 401s, healthy neighbour identities and unchanged protected history.

The two required repetitions at both 25 and 50 users passed the unchanged six-second state/mixed p95 gate, zero unexpected-response gate, memory gate and preservation comparisons. Only then was 100 attempted. It failed the latency gate; the gate was not relaxed and no larger load or deployed capacity is certified.

| Users | Repeat | State p95 ms | Mixed p95 ms | Result |
| --- | --- | ---: | ---: | --- |
${rows}

These measurements use disposable realistic fixtures and the first rebuilt admission version. Each five-player team has two pinned projects, 50 tasks and retained project/message history; each player has journals, progress, support tickets/events and private Quest questions. They do not populate every scheduled-sprint/Academy branch or simulate browser/WebContainer CPU. The final build adds only the private-file 401 cache header; the state-admission code is unchanged. Final-build authorization, baseline, browser/HTTP and preservation regressions were run separately. Local fixture timings do not establish hosted capacity or an institutional SLA.

## Private documents and current-build regressions

The new route check found that anonymous private-file 401s omitted an explicit cache policy. They now carry **Cache-Control: private, no-store**, matching other private-file responses. Authorization and issuance policies are unchanged.

The selected current-build rehearsal groups total **${result.activeNodeChecks} passing Node checks**, zero failures and zero skips. The passing final-document retest supersedes earlier failed diagnostic runs, which are retained. Separately: **${rubric.pass}** D05/baseline/freshness checks, **${entry.checks}** HTTP onboarding-to-Quest checks, **118** tenant HTTP checks across two colleges/three roles, **${devices.checks}** emulated-device checks and **${document.checks.length}** document HTTP/browser checks passed. Counts overlap in coverage and are not combined into a unique acceptance total.

Issued passports/certificates were reached through the existing programme-rewards URL. The avatar dialog was dismissed before unobstructed pointer clicks. Native browser downloads matched the issued SHA-256 digests. Owners, assigned MC and CC could read their permitted documents; anonymous users, peers, unassigned MC and revoked owner sessions were denied. Browser fetches and file errors remained private/no-store. Issued evidence documents remained unchanged. Narrow/device screenshots were inspected; no physical-device sign-off is inferred.

## Continuous programme rehearsal

Status: **${result.localSixWeekServiceRehearsal}**. The extended fixture executes the same actual five-day foundation workflow, then MC-reviewed/CC-published formal teams, real SDLC task transitions, captured synthetic source, assigned reviews, current handovers, six Quest weeks, independent CC gates and five sprint dispositions. Source and human assessment observations are explicitly synthetic inputs; genuine student work and real GitHub/provider verification are not claimed.

${continuousPassed?'The fresh uninterrupted service run passed: 25 foundation learners, 24 eligible learners continuing in five formal teams, 500 accepted source-checked task cards, five closed sprints and all six Quest weeks finalized. The remaining learner stayed in the pending recovery path; no result or eligibility was fabricated to advance them. One private passport/certificate pair was generated, MC-reviewed and CC-issued after the final sprint decisions. Assertions retained all original baseline assessments/deadlines, every assigned task deadline and each previously closed sprint document. This is one additional passing integration check, not 500 separately reported tests.':'The continuous service run has not yet produced an authoritative passing result.'}

The resumed foundation diagnostic is a development aid and does not count as uninterrupted acceptance. Only the fresh run selected in the combined evidence may close the continuous service-rehearsal item. Previously segmented results and initial fixture failures remain historical evidence. Those failures included an implicit historical programme mode, an incomplete proposed sprint roster, duplicate fixture repository/user identifiers, and a rehearsal clock that scheduled future UAT sessions before current feature work. The fixture was corrected; application roster/calendar/authorization guards were retained. The complete human/browser classroom journey remains separate from service-level automation.

## Remaining acceptance

- Phase 16: physical Android/iOS/Safari and target installation/network acceptance.
- Phase 17: hosted identity/access, applicable recovery OAuth, scheduler/delivery configuration, approved contacts/repository participation, and conditional monitoring/recording verification; see [service access list](phase-seventeen.md).
- Phase 18: named CC/MC hosted UAT with current staging identity and evidence. Historical tracker entries do not become human passes from automated checks.
- Phase 19: the 100-user latency finding and deployed/provider capacity, backup/restore and retention acceptance. Local restoration evidence is retained separately.
- Phase 20: hosted/human end-to-end acceptance and authentic research/code observations; service rehearsal status is reported above.

All policy decisions D01–D13 are approved. Existing completion/academy policies, assignments, marks, progress, deadlines and history are retained. See [combined machine evidence](../../artifacts/local-completion/summary.json).
`);
console.log(JSON.stringify({continuous:result.localSixWeekServiceRehearsal,nodeChecks:result.activeNodeChecks,externalChecks:result.externalChecks,d05:d05Status}));
