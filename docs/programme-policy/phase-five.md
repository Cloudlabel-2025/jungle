# Phase 5: scheduled six-week CC/MC authority

D02 and application implementation approved on 11 December 2026. Implemented locally; not deployed. D05 remains pending the original rubric. Existing completion/academy authority, progress and assignments are preserved.

## Implemented behaviour

- Scheduled day opening, agenda publication and closing require a currently active CC in the same cohort with game permission. MC retains status/history visibility, coaching and review functions. The scheduled page no longer offers a completion-programme launch or MC release controls; sections remain visible rather than disclosure menus.
- MC readiness signoff binds to source records, submissions/versions, roster/assignments, settings, day configuration, presentation evidence, recognition and exceptions. CC publication requires matching evidence and a currently authorised MC recommendation. Equal numeric scores do not make a changed source current. Existing readiness prerequisites remain in force.
- Recovery remains MC signoff → independent CC outcome approval → CC eligible-roster lock → MC team review → CC team lock → CC publication. Reviewer status/permissions, active roster, saved assignments, current recovery decisions and reviewed team contents are rechecked before the relevant decisions. Provisional team-adjustment recommendations also bind to the publication and roster they reviewed.
- MC can place an individual progression hold with a reason and next support/review step. CC resolves it with an audited reason. Held players are excluded from new eligibility/allocation decisions; their marks, saved work, account status and assignments are unchanged. Hold history is retained, and players see only their own hold. Published rosters require the existing audited amendment process before holds change.
- Scheduled sprint Load, the seven gates and sprint keys retain CC-only authority. New gate records bind to task/review/client/assessment-batch evidence, the team, roster and package; final gates additionally bind to witnessed defences and approved question versions. Acceptance requires all seven current passes and current MC/CC reviewer authority. Changed or unversioned gate evidence requires an explicit new gate decision. New gate/disposition audit events retain decisions and acceptance history.
- A CC cannot decide their own consequential exception proposal. Required readiness/recovery evidence and independent sprint gates remain separate from activity completion.

## Preservation boundary

Completion-based combined MC/CC approval/release and automatic player progression are unchanged. Academy review authority is unchanged, including an existing academy assignment whose earlier entry configuration was scheduled. No new authority rule migrates a cohort, rewrites a deadline, alters the Day 1 rubric, regrades work, resets progress or reassigns a player.

Historical signoffs, gate decisions, completed releases and earned keys are not rewritten in a migration. A future scheduled publication/acceptance needs a current review under this policy; a historical decision lacking the new source fingerprint is not silently certified as current evidence.

The read-only cohort inspection repeated the Phase 4 native-driver queries. All 20 programme/sprint/enrollment/projected-work/assignment fingerprints matched across all four registered college cohorts. CHC retains its academy enrollment and 50 accepted, 22 working and 3 review tasks. The other saved programme remains completion-based; two colleges remain unconfigured. No scheduled cohort was created or converted for testing. Local inspection artifacts are `tmp/phase-five-cohort-inspection.json` and the earlier Phase 4 baseline.

## Verification

All database tests use disposable databases, without loading the live environment file:

| Check | Evidence |
| --- | --- |
| Scheduled authority, recovery, full 25-player Week 1, Day 1 releases, five-team sprint lifecycle and final-sprint controls | 13 passing tests, no skips; `tmp/phase-five-final-database-tests.log` |
| Completion combined release, first-part launch, flight isolation, academy objectives, saved assignments, attendance and snapshot performance | 17 passing tests, no skips; `tmp/phase-five-preservation-tests.log` |
| Rendered release/hold/results interfaces, completion release interface, navigation and guidance | 30 passing tests, no skips; `tmp/phase-five-ui-tests.log` |

An additional focused batch passed all 8 tests covering stale/unversioned sprint gates, revoked gate-reviewer permissions and preserved academy authority with an earlier scheduled entry configuration (`tmp/phase-five-extra-preservation-tests.log`; these repeat tests from the broader batches). The final production build (`npm run build`) and `git diff --check` passed. Rendered-component checks are not a browser or deployed UAT certification. No live learner actions, outbound notifications, migrations or deployment were performed.

## Next phase

D03/D04 were subsequently approved and Phase 6 timing, selection and privacy changes were implemented locally; see the [Phase 6 handover](phase-six.md). D05 stays pending until the original Day 1 §03 rubric and any approved amendment are supplied and reconciled. The existing 33-mark version is preserved; no disputed 34-mark rule is introduced.
