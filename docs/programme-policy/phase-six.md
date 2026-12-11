# Phase 6: new scheduled Day 1 baseline

Current addendum, 11 December 2026: **D05 is now approved** using the existing 6/7/7/8/5 = 33 rubric as the authoritative replacement. The initial Phase 6 deferral described below is historical. No score/version migration is required; assignments, marks and history remain unchanged. See the [D05 approval](d05-approval.md).

D03/D04 and local application implementation approved on 11 December 2026. Timing, selection and privacy changes are implemented locally. D05 rubric changes remain deferred; the current frozen 6/7/7/8/5 = 33 marking version is unchanged. No deployment or live cohort release is included.

## New release policy

- CC preparation pins `scheduled-day1-90m-four-v1` to a new scheduled six-week Day 1 pack. The server enforces 90 minutes and four distinct configurable genres/questions; client-supplied durations or bank-selection fields cannot override that policy. Questions must pass existing content validation before CC releases the pack.
- The schedule must provide at least 90 minutes. The player receives 90 minutes from Start, rather than from sign-in or question selection. Repeated Start requests retain the original deadline. A start that cannot fit a full window before closing is held for an approved window rather than silently shortened.
- New timed-baseline draft/submission writes stop at the deadline; saved evidence is retained, without automatic zero marks, account deactivation or assignment changes. An audited CC extension changes the explicit deadline and retains previous extension evidence. Reflection/attendance timing remains separate.
- New scheduled setup displays four visible question fields and the correct timer, without offering the bank selector or hiding question configuration behind a disclosure control. The independent baseline uses the task-only interface and neutral access/submission help, without flight star coaching.

## Assessment privacy and programme separation

Private CC marking criteria, criterion weights, rubric version, marking instructions and baseline assessment details are omitted from new-baseline MC/player projections. Audit before/after records use the same redaction. CC retains its private manual verification and assessment workflow. MC operational review remains usable when those private fields are absent.

Automatic shared-chat flight scoring, flight stars and replay cannot convert a new scheduled independent baseline into a completion mission. Existing completion/academy controls retain their policy and are excluded from these new guards. Baseline marks, Day 1 research rank, operational rewards and Week 1 readiness remain separate. Question Quest entry remains subject to pending D06; Phase 6 does not approve that gate by inference.

## Preservation boundary

The new policy applies when CC prepares a new scheduled pack. Existing released packs, bank versions, assigned questions, submissions, rubric versions and results are not rewritten. A player's saved configuration and deadline remain authoritative. Existing scheduled records are no longer silently forced to the shared flight timer at Start or in their projections. Started attempts retain their deadlines and authorised extensions.

Completion-based flight retains its 30-minute new/retried level policy and existing automatic progression, scoring and review authority. Existing academy enrollments, curriculum, accepted work, progress and team assignments are unchanged. No cohort is automatically migrated or newly assigned to the scheduled programme.

Historical bank/reward regression fixtures seed already-released old packs directly in disposable databases. They test preservation of those versions, rather than trying to create a new scheduled bank release through the newly restricted API.

## Verification

| Check | Result |
| --- | --- |
| Timing/selection validation, private projections, historical rubric behaviour, completion timers, rendered setup/baseline/MC review and existing level UI | 28 passing tests, no skips; `tmp/phase-six-unit-ui-tests.log` |
| Scheduled baseline journey, legacy Day 1 rewards/revisions, setup and historical bank selection/Friday reuse | 15 passing tests, no skips; `tmp/phase-six-database-tests.log` |
| Full 25-player Week 1, completion launch/release/progression, CC/MC authority and snapshot performance | 14 passing tests, no skips; `tmp/phase-six-continuity-tests.log` |
| Focused final scheduled-policy, level review, completion launch and historical-bank regressions | 9 passing tests, no skips; `tmp/phase-six-final-policy-tests.log` (overlaps preceding batches) |

All database acceptance tests use disposable databases. Tests include exact deadline expiry, unchanged repeated starts, an audited extension and manual assessment, rejection of automatic flight scoring/replay, a retained older 45-minute assignment/result and MC/player privacy. The final production build (`npm run build`) and `git diff --check` passed. Component rendering is not a browser or deployed UAT certification.

The native-driver read-only inspection matches the 20 earlier programme/sprint/enrollment/projected-work/assignment fingerprints across all four college cohorts. Its extended before/after final-build comparison matched all 32 fingerprints, additionally covering Day 1 setup, baseline records and research selections, including seven existing baseline records, without printing private content. Local evidence is in `tmp/phase-six-cohort-before-build.json` and `tmp/phase-six-cohort-after-build.json`. No live learner actions, notifications, regrading or migrations were performed.

## Remaining decisions

D05 remains pending the original Day 1 rubric and any approved amendment. No 34th mark, score rescaling or new assessment weights were introduced. D07/D08/D11 were subsequently approved and Phase 7 was implemented locally; see its [handover](phase-seven.md). Deployment and browser/UAT acceptance remain separate from local implementation.
