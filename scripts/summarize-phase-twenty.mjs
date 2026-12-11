import assert from 'node:assert/strict';
import { d05Status } from './programme-decision-status.mjs';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { localBuildIdentity } from './local-build-identity.mjs';
const root='artifacts/phase-twenty',read=async path=>JSON.parse(await readFile(path,'utf8'));
const initial=await read(`${root}/rehearsal-results.json`),retest=await read(`${root}/linked-retest/rehearsal-results.json`);
const linked=await read(`${root}/linked-retest/linked-journey.json`),entry=await read(`${root}/http-entry.json`),browser=await read(`${root}/browser-result.json`);
assert.equal(initial.completed,true);assert.equal(retest.completed,true);assert.equal(retest.localChecksPassed,true);
assert.equal(linked.passed,true);assert.equal(linked.observations.length,4);assert.equal(linked.retainedCompletionCanaryUnchanged,true);
assert.equal(entry.passed,true);assert.equal(entry.baselineDeadlinePreserved,true);assert.equal(browser.passed,true);
assert.deepEqual(await localBuildIdentity(),initial.build);assert.deepEqual(retest.build,initial.build);
const groups=initial.groups.map(group=>group.id==='linked-journey'?{...retest.groups[0],activeEvidence:'linked-retest/linked-journey.tap',supersedes:'linked-journey.tap'}:{...group,activeEvidence:`${group.id}.tap`});
assert.ok(groups.every(group=>group.status==='LOCAL_CHECKS_PASSED'&&group.failed===0&&group.skipped===0));
assert.ok(groups.every(group=>group.id==='transport-guard'?group.blockedExternalAttempts===2:group.blockedExternalAttempts===0));
const http=JSON.parse((await readFile(`${root}/http.log`,'utf8')).split(/\r?\n/).find(line=>line.startsWith('{"checks"')));assert.equal(http.passed,true);
const extraGuards={};
for(const name of ['entry','http','browser']){
 const directory=resolve(root,`guard-${name}`);
 const reports=await Promise.all((await readdir(directory)).filter(file=>file.endsWith('.json')).map(file=>read(resolve(directory,file))));
 assert.ok(reports.length>0);assert.ok(reports.every(report=>report.localTransportGuard&&report.blockedExternalAttempts===0));
 extraGuards[name]={processReports:reports.length,blockedExternalAttempts:0};
}
const total=groups.reduce((sum,group)=>sum+group.tests,0);
const summary={recordedAt:new Date().toISOString(),status:'LOCAL_REHEARSALS_PASSED_WITH_CHECKPOINTS',phase20OverallAcceptance:'OPEN',
 syntheticOnly:true,build:initial.build,buildVerification:'Application fingerprint and existing production build unchanged; no application code/build change needed',
 activeGroups:groups,localTestsPassed:total,httpEntry:entry,tenantHttp:http,browser,linkedJourney:linked,transportGuards:extraGuards,
 retainedInitialEvidence:{path:'rehearsal-results.json',status:initial.localChecksPassed?'PASSED':'SUPERSEDED_LINKED_CASE_FAILURE',
  explanation:'Initial linked fixture tried to open Quest Week 2 while Week 1 remained open. The existing guard rejected it. The corrected rehearsal closes Week 1 and explicitly tests this rejection; no product rule was bypassed or changed.',
  initialLinkedJsonAuthoritative:false,initialHttpEntry:'http-entry-initial.json',httpEntryCorrection:'Added the current-client college header and its explicit 409 negative check'},
 coverageLimits:{fullSixWeekContiguousAcceptance:false,allTransitionsThroughHttpOrBrowser:false,
  checkpoints:['Friday-results publication seeded in linked journey; readiness/recovery mechanics exercised separately',
   'Saved TeamLab content and repository claim seeded; source capture/immutability/permissions exercised',
   'Later-sprint prerequisite completions and historical accepted sprints seeded in final-assessment journeys',
   'Final assessment observations are synthetic; no genuine learner evaluation or real GitHub verification'],
  pending:['One uninterrupted account-to-final-document six-week journey on one dataset',
   'Complete browser/HTTP workflow and final-document download with named CC/MC reviewers',
   'Physical devices and authentic research/evidence review','External provider/scheduler delivery and recovery acceptance']},
 phase19:{status:'OPEN',lastEvidence:'artifacts/populated-state-tuning/summary.json',stateP95ms:{25:[5930,7008],50:[11552,10217]},tested100:false,
  note:'No load test or new performance acceptance in Phase 20; rehearsal timings do not close the known latency finding'},
 externalChecks:'BLOCKED',d05:initial.d05,currentD05:d05Status,deploymentOrLiveDataChanged:false};
await writeFile(`${root}/summary.json`,JSON.stringify(summary,null,2));
const rows=groups.map(group=>`| ${group.id} | ${group.tests} | Pass | ${group.activeEvidence} |`).join('\n');
const document=`# Phase 20: first local end-to-end rehearsal batch

Current D05 decision: **${d05Status}**; see the [authoritative replacement approval](d05-approval.md). Run-time decision metadata below is historical.

Authorized on 11 December 2026: start local end-to-end rehearsals with disposable fixtures while Phase 19 tuning remains open. Preserve policies, assignments, progress, deadlines and history. External checks remain **BLOCKED**. D05 status at this rehearsal: **${initial.d05}**.

Status: **local rehearsals passed with explicit checkpoints; overall Phase 20 acceptance remains OPEN**. This is not a claim of a continuous six-week human/browser acceptance run. No deployment, provider activation, real cohort release, live migration or application policy change occurred.

## Authenticated HTTP entry journey

A fresh synthetic college and player used the actual local production HTTP server. **${entry.checks} HTTP checks passed** across: initial sign-in, forced password change, rejection of an unsafe college write without the current-client header, rejection of password reuse, revocation of the old cookie, welcome completion, attendance clock-in, baseline selection/acknowledgement/start, rejected blank submission, valid submitted baseline, private Quest seal/open/help submission, authorized reread and logout.

The same authenticated player and stored baseline revision were carried into Quest. Staff release/verification/opening decisions were performed by real server services in the owned college context, with synthetic observations and example.invalid research links. The baseline deadline remained unchanged. Account version advanced to 2; old sessions were rejected. No actual research authenticity, genuine assessment or provider verification is claimed.

## Linked programme handoff

Five unchanged player identities completed the baseline service flow, CC verification, private Quest sealing, MC judgement and CC correction. Peer-private question content remained hidden, and the original exact 90-minute deadlines were checked. The same players then entered MC-reviewed/CC-published formal teams, and that actual saved roster fed the first loaded sprint and Quest Week 2. Source capture retained the saved version after subsequent TeamLab edits; an unassigned MC was denied access. Eight negative transitions compare stored programme records before/after rejection.

The linked journey uses an explicitly seeded Friday publication checkpoint to bridge unexecuted daily learner assessment, then real eligibility/team review/lock/publication actions. TeamLab content and a repository claim are also seeded; the captured source remains **CLAIMED_AWAITING_INDEPENDENT_VERIFICATION**. No real GitHub request or student-code execution occurred. Readiness/recovery and later-sprint assessment mechanics were exercised in separate isolated journeys rather than silently treated as completed prerequisites.

A retained completion-cohort canary (policy, roster, progress, old 45-minute baseline, 33-mark result/ledger and assigned deadline) remained unchanged in serialized-record comparisons across each linked milestone. Existing Academy/completion continuity, save recovery and frozen assignments were checked separately. Fixture mutations affect only the new synthetic programme; real records were not connected to or modified.

## Local journey and negative-case matrix

| Journey | Node tests | Active result | Evidence under artifacts/phase-twenty |
| --- | ---: | --- | --- |
${rows}

The active selection totals **${total} passing Node tests, zero failures and zero skips**. Parent/subtests are counted using the Node test reporter; these are not ${total} separate user journeys or genuine human assessments. Separately, **${http.checks} authenticated tenant HTTP checks** across two colleges/three core roles and **${browser.checks} emulated browser/privacy/offline checks** passed. Counts cover different test types and are not combined into a unique acceptance total.

The later journeys cover scheduled timing/privacy, stale/revoked authority, genuine-participation/Quest correction rules, recovery/team approvals, small-team/TL controls, saved-source claims and independent review, protected final-assessment work, seven acceptance gates and private passport/certificate generation/review/issue/reopen. Historical accepted sprints and prerequisite task completions are explicit fixture checkpoints in those final journeys. Assessment findings and evidence links are synthetic. Document authorization is exercised at service level; a complete final-document browser download journey with human review remains open.

## Preserved guards and corrected rehearsal setup

The initial linked fixture attempted Quest Week 2 opening while Week 1 was still open. The existing guard correctly rejected it. The corrected rehearsal explicitly checks that rejection, closes Week 1 through the CC action, then opens Week 2. The original failed TAP/run evidence is retained; the linked retest supersedes it. The original fixture JSON success flag was not authoritative because a child subtest had failed; the corrected fixture requires all four milestones. No application guard was weakened.

The first HTTP-entry fixture omitted the required current-college header and received the existing 409 guard. The corrected request matches the client contract and includes an explicit missing-header negative case. The original failure record is retained separately. No application code change or new production build was needed; current source/build fingerprints match the prior verified production build.

## External transport and evidence boundaries

The local test launcher owns a fresh replica set and supplies explicit synthetic database/auth settings with provider configuration cleared. Selected tests use their own databases on that owned replica; all selected filenames are checked before execution. The test-only preload blocks non-loopback Node fetch/socket transports. Its dedicated self-test deliberately triggered two denials before transport. Feature journeys and HTTP/browser Node processes recorded zero blocked external attempts. Mock provider adapters used by existing tests are local simulations, not provider acceptance.

The preload is not imported by the application build or installed as a system firewall. Browser checks visit the local application and use emulated viewports; no physical-device or hosted service sign-off is claimed. All owned servers, database clients and replica processes were stopped after the rehearsals.

## What remains

- Phase 20: one uninterrupted six-week account-to-final-documents dataset, the complete browser/HTTP route, authentic research/student-code observations and named CC/MC human acceptance. Checkpoint/segmented coverage above must not be relabelled as that full run.
- Phase 19: realistic state-read latency remains open (last p95: 5.93/7.01 seconds at 25 users and 11.55/10.22 at 50). Phase 20 is not a load test; no new 100-user run or capacity acceptance occurred.
- Phase 17/18: external configuration/activation, scheduler/provider delivery, hosted UAT, physical devices and deployed recovery acceptance remain pending/blocked as previously recorded.
- D05: see the [current replacement approval](d05-approval.md). The decision status captured at this rehearsal was ${initial.d05}; current status is ${d05Status}. Historical fixture scoring and results do not authorize retrospective rescaling.

The [combined evidence](../../artifacts/phase-twenty/summary.json) selects authoritative passing retests and records initial failures, fixture checkpoints, coverage gaps, build/source identity and ongoing blockers. The [linked service journey](../../artifacts/phase-twenty/linked-retest/linked-journey.json) and [HTTP entry journey](../../artifacts/phase-twenty/http-entry.json) provide the handoff evidence. Real policies, assignments, progress, deadlines and history were preserved.
`;
await writeFile('docs/programme-policy/phase-twenty.md',document);
console.log(JSON.stringify({status:summary.status,localNodeTests:total,httpEntry:entry.checks,tenantHttp:http.checks,browser:browser.checks,phase20OverallAcceptance:summary.phase20OverallAcceptance,phase19:'OPEN',externalChecks:'BLOCKED',d05AtRun:initial.d05,currentD05:d05Status}));
