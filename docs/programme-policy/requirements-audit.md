# Phase 1: requirements gaps and conflicts

Later disposition: the original R07/D05 33/34 conflict below is resolved by the user's [approval of the current 33-mark rubric as the authoritative replacement](d05-approval.md). The source comparison itself is retained; the original document is no longer a blocker for this approved disposition.

See [source snapshots](README.md#source-snapshots). This is a static source/formula audit, not a current deployment, classroom playthrough, or independent UAT result. Differences between intentional programme versions are policy conflicts to resolve, not automatic defects.

The findings and pending-decision references below describe the Phase 1 baseline. For subsequent approvals and local application changes, use the [current decision register](policy-specification.md#decision-register) and the implementation handovers linked from the [status table](README.md#status). Those changes do not turn the original workbook's unexecuted UAT rows into passes.

## All nine sheets

| Sheet | Reviewed coverage | Result |
| --- | --- | --- |
| DASHBOARD | Instructions, responsibilities, run context, formulas | URL, commit, accounts, coordinator and run date blank; not a passed-test report |
| MC DAILY | Rows 4–317: 314 uniquely identified actions | All statuses Not run; 76 distinct requirement/evidence tuples after grouping repetitions |
| CC DAILY | Rows 4–241: 238 uniquely identified actions | All statuses Not run; 74 distinct requirement/evidence tuples after grouping repetitions |
| DAY PLAN | Rows 4–39: 36 checkpoints | Preflight, 30 weekdays and five Saturdays; static MC/CC action counts match execution sheets |
| CC GATES | Rows 4–42: 39 controls | Four Week 1 controls plus 35 sprint gates; all Not run |
| QA FOLLOWUPS | Rows 4–9 | Six historical failed/blocked/inconclusive checks, all current statuses Not run |
| ISSUES | Headers and available issue rows | No current defect entries; absence of entries is not proof of no defects |
| SOURCES | Rows 4–11 | Eight named source/decision references; later frozen Part B overrides older content placeholders |
| OPERATING RULES | Rows 4–15 | Twelve boundaries covering authority, independence, schedule, service windows, scope and evidence |

The 552 execution rows were inspected through their action, exact steps, pass condition, evidence, source, type, priority and trigger fields. Repeated rows were grouped without dropping their source row/task IDs. No action status was changed.

## Requirements matrix

Statuses: **Conflict** = incompatible source/current policies; **Gap** = requested integration not found; **Present / unverified** = code exists but current-build acceptance remains outstanding; **Decision** = a product clarification is required; **Tracking** = an acceptance-workbook issue.

| ID | Requirement and source | Current project/evidence | Status and disposition |
| --- | --- | --- | --- |
| R01 | Scheduled six-week programme, DAY PLAN 5–39 | [First-part launch](../../lib/first-part-launch.js) also enables completion-based play; [academy map](../../lib/academy-map.js) selects between trails | Conflict; D01 must identify the cohort policy |
| R02 | Readiness ≥60%, CC GATES 5–6; OPERATING RULES 13 | [Recovery](../../lib/recovery-rules.js) supports the gate; [flight graduation](../../lib/flight-graduation.js) also offers completion-based qualification | Conflict; preserve separate versions; D01/D02 |
| R03 | CC-controlled publication/release, OPERATING RULES 4 | Combined [graduation action](../../lib/flight-graduation.js) allows MC or CC | Conflict; D02 |
| R04 | 90-minute baseline, MC DAILY 23; CC DAILY 5 | [Flight timing](../../lib/flight-timing.js) is 30 minutes and used by [Day 1 setup](../../lib/day-one-rules.js) | Conflict; D03; retain existing attempt deadlines |
| R05 | Open Day 1 only, CC DAILY 24 | [Launch](../../lib/first-part-launch.js) prepares levels for sequential completion rather than scheduled daily release | Conflict; D01 |
| R06 | Four configurable genres/questions, CC DAILY 5 | [Research](../../lib/research.js) also supports the 51-question bank/player-selection version | Conflict; D04; no reassignment of existing questions |
| R07 | Reconcile 34/33 rubric, CC DAILY 6; SOURCES 8 | [Frozen rubric](../../lib/day-one-rules.js) enforces 6/7/7/8/5 = 33, version wild6-day1-v2-33 | Decision; D05 requires original source/amendment |
| R08 | Five frozen 20-card sprints, DAY PLAN 11–39 | [Sprint engine](../../lib/pilot-engine.js) remains; current alumni academy also defines 25 checkpoints per module | Conflict; D01; no automatic equivalence of gates/grades |
| R09 | Random Monday unserved TL, MC DAILY 210–218 | [Role rotation](../../lib/role-rotation.js) and kickoff choose deterministic leadership | Conflict; D08 |
| R10 | Saturday preview/Monday activation, OPERATING RULES 6 | Sprint Load creates PREVIEW and kickoff gates execution; inspected Load branch does not enforce Saturday itself | Decision; distinguish operating schedule and approved exceptions, D11 |
| R11 | Standard five, fallback 3/4, MC DAILY 33; CC DAILY 35 | Flexible sprint and academy support 1–5 | Conflict; D07; support credits require cohort-level verification |
| R12 | SOD/EOD, Spark, coordination, MC exceptions, MC DAILY 35–209 | Sprint daily, spark and daily-report actions exist | Present / unverified; these are in scope, not features to remove |
| R13 | Independent 2h/2h/4h reviews, final 8h; OPERATING RULES 7 | Sprint review routing and working-calendar deadlines exist | Present / unverified; retain review independence and configured working hours |
| R14 | Appeals and independent CC audit, MC DAILY 268–316; CC DAILY 192–240 | Sprint reassess/audit-review actions exist | Present / unverified; learner challenge quota and proactive audit must remain distinct |
| R15 | CL cap based on prior complete core scores; CC DAILY 148–150 | Cap helper returns 3 at 82.0 and 5 at 82.2; sprint engine has versioned CL controls | Present / unverified; not Quest points or bonus-derived |
| R16 | Seven independent gates/key, CC GATES 8–42 | Sprint gate/accept checks exist, with all seven PASS required | Present / unverified; task acceptance is not client acceptance |
| R17 | Isolated fault operation and rollback; UAT; final arenas, OPERATING RULES 14 | Sprint 3/4/5 controls and final-report workflow exist | Operational evidence outstanding; no automatic fault injection or manufactured UAT passes |
| R18 | Actual Question Quest kit and four hooks, MD KQ-01–04 | No Quest route/component/bridge found in inspected app paths; README alone supplied | Gap; obtain and inspect kit before implementation |
| R19 | Unlimited legitimate private questions, two scored slots/week, MD §1/6 | [Existing classroom questions](../../lib/week-one-community.js) have a two-per-day CLASS cap | Integration conflict; do not apply competition quota as help quota |
| R20 | Week 1 temporary-group Team Room, MD §1/2, KQ-05 | [Team messages](../../lib/team-messages.js) require expedition and formal team access | Gap; scoped temporary-group access without second chat/history rewrite |
| R21 | Lecturer discussion only, MD KQ-03/05 | Team messages accept GAMER, MC, CC; no equivalent lecturer permission established | Decision; D10, no MC impersonation or broader private access |
| R22 | Baseline before Quest, MD §2 | No integrated authoritative Quest opening checkpoint established | Decision; D06 |
| R23 | Only selected Quest question public, MD §1/4 | Existing CLASS replies can publish anonymized FAQs | Integration boundary; Quest must not inherit broader publication |
| R24 | Week 1 history separate from formal Week 2+ championship, MD §2/8 | No Quest historical-roster/totals integration found | Gap; immutable group attribution and preserved individual identity |
| R25 | 5/5 competition versus fallback teams, MD §8 | Base programme permits 3/4 | D09 approved: separate Small-Crew recognition; broader formation D07 still pending |
| R26 | Weekly closure/corrections and slot accounting, MD §1/4 | Actual kit not inspected; lifecycle details need policy | D12/D13 pending |
| R27 | Optional secure voice, MD §6 | Inspected support/question paths establish text, not approved voice handling | Conditional; use text/documented 1:1 unless secure existing support is verified |
| R28 | Existing screens, mobile/PWA, measured updates, MD KQ-05–07 | [Manifest](../../app/manifest.js) exists; Quest polling not integrated | Gap; merge rather than replace; measure proposed ≤6-second foreground target |

## Workbook tracking findings

1. DAY PLAN M4:M39 counts Pass but not legitimate N/A; conditional days cannot reach ALL PASS through correct N/A entries.
2. Retest needed is allowed by status validation but has no explicit day-summary classification.
3. DASHBOARD counts CC gate definitions, not their outcomes. Gate Fail/Blocked does not propagate into the role-action summaries.
4. CC GATES has no team column/separate team result rows. Five teams require 175 traceable sprint-gate decisions, not just 35 gate definitions.
5. Source documents named in SOURCES are not automatically current-build or original-rubric evidence.
6. Current run context and issue log require actual execution records before a release claim.

## Historical QA still requiring retest

| Workbook row | ID | Outstanding check |
| --- | --- | --- |
| QA FOLLOWUPS 4 | W1-06 | Conditional optional labels versus required preparation inputs |
| QA FOLLOWUPS 5 | W1-18 | Direct submission before activity release; verify no record |
| QA FOLLOWUPS 6 | W1-19 | Genuine external thread verification rather than fixture evidence |
| QA FOLLOWUPS 7 | W1-25 | Full outcome publication and player privacy |
| QA FOLLOWUPS 8 | W1-A01 | Blank external-thread final submission and no event |
| QA FOLLOWUPS 9 | W1-A02 | Blank EOD and no saved record/reward |

Further evidence is required for five human final assessors, isolated patch/rollback operation, protected individual UAT, genuine student-app regressions, supported devices, and production services. Do not create new screens for human duties that the sources keep operational.
