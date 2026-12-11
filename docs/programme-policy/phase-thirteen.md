# Phase 13: native private Question Quest

Implemented locally on 11 December 2026 under explicit approval of D06 and D12. Not deployed or released to a real cohort. D05 remains pending original rubric evidence; D10 and D13 remain pending. This implementation uses the existing app, not the unavailable source kit.

Subsequent update: D13 was explicitly approved for [Phase 14](phase-fourteen.md). The remaining sections record Phase 13's original scope and status; use the current decision register for outstanding approvals.

## Implemented behaviour

- CC prepares a Quest week from saved scheduled-programme releases and temporary groups for Week 1, or the matching released sprint and published formal roster for Weeks 2–6. Preparation pins the roster, source versions, timezone and calendar. An explicit reasoned preparation revision retains its previous snapshot in audit history. Opening rechecks the source; released roster snapshots cannot be replaced through preparation.
- Week 1 uses released research groups where present, otherwise the saved temporary groups. CC explicitly assigns an active authorized MC to each temporary group. If no supported saved group or independent-baseline policy exists, preparation fails with a next-action message. It never creates or reforms a crew automatically. Week 2 onward verifies the sprint's saved members against the published formal roster.
- CC explicitly opens/closes weekly submissions with an expected version and reason. Only one Quest week can be open per cohort. Player submissions require an open week and a working date within its saved programme window, including configured holidays/date overrides. Preparation/opening does not move a task deadline or activate sprint work.
- The author explicitly seals the current submitted independent baseline. Its submitted evidence, selected question and claim evidence become immutable through the existing Day 1 commands. Matching CC usability verification is required for private Quest entry, independently of baseline score or completed marking. An inaccessible/revoked verification blocks private Quest content again. Existing assessment, submission, timer and extension history remain intact.
- Players choose a private help or competition question. A successful competition submission owns one of two weekly slots immediately. Failed validation or transaction rollback consumes no slot; zero/spam awards retain the occupied slot. A request identity and payload digest make retries idempotent and reject reuse for a different question. Concurrent requests are serialized and constrained by a partial unique index. Legitimate help has no weekly competition quota; a ten-question/minute request control limits bursts.
- The author, explicitly assigned authorized MC and CC can access each private question. Other players, unrelated MCs and temporary TLs gain no private or scoring access. Every request refetches the active account, role, cohort and permissions. Formal-team MC access additionally checks the current Team assignment. CC can record a reasoned private-queue MC reassignment without rewriting the saved roster, source references or previous judgements.
- MC records the initial ZERO/GOOD/STRONG/OUTSTANDING judgement with evidence and a genuine-participation finding. A sincere zero is retained separately from spam. CC records version-checked corrections; all earlier judgements remain. Private replies and staff-documented 1:1 notes retain their authors/times. Stored current awards replace earlier current awards without adding another slot or incrementing a separate browser counter.
- Existing dashboards, setup and Ask MC screens embed the Quest controls. Week selection, grading, staffing and release use explicit buttons/visible sections. Private content resets across account, college, cohort and week scope changes; obsolete reads are discarded. The API is authenticated, origin-checked for writes, bounded and private/no-store. Questions are rendered as text. Queue pages contain at most 30 questions, with an authorized cursor for older entries.

## Application files and storage

- [Rules](../../lib/question-quest-rules.js), [tenant-aware store](../../lib/question-quest.js), [API](../../app/api/question-quest/route.js), [dashboard controls](../../components/QuestionQuest.js), and the existing [workspace screen](../../components/WorkspaceScreen.js).
- [Database models](../../lib/db.js): tenant-local `QuestQuestion` uses `cwQuestionQuestQuestions`; `QuestWeek` uses `cwQuestionQuestWinners` as the weekly lifecycle/roster envelope. Winner fields and finalization commands are not implemented yet. The selected-wall collection follows in Phase 14.
- Unique indexes protect a single weekly envelope, one open week/cohort, competition slots only, and author/request deduplication. Help entries never participate in slot uniqueness. Index initialization occurs through the existing model/tenant mechanism; no live initialization or migration was run to complete this work.
- Existing `WeekOneEvent` stores Quest audit metadata transactionally. Submission/reply text and judgement reasons remain in the private question document, rather than being copied into the general audit feed. Preparation revisions retain their prior roster/configuration snapshot in audit events.
- A baseline `questSeal` and separate optional `questAccessRevision` fence are written only through an explicit enabled Quest flow. The fence serializes a player Quest write with a concurrent baseline verification change without moving the baseline assessment version or deadline. Day 1 projections expose the seal and disable its revision form. No existing baseline is sealed automatically.

## Preservation and boundaries

Unconfigured cohorts remain disabled. Completion/academy cohorts do not inherit this scheduled Quest policy. Existing accounts, crew assignments, programme/sprint records, progress, deadlines, baseline submissions/marks and reward balances are not migrated or reset. Only explicit future authorized Quest commands create weekly state or seal the requesting player's baseline.

Sealing is intentionally final for that submitted baseline evidence; this phase provides no baseline unsealing command. Sharing/access problems can be corrected at the submitted URL and verified again by CC. An exceptional change to the submitted baseline would need a separately defined process; do not silently edit sealed evidence to resolve it.

This phase does not create the public wall, standings/championship UI, finalization/reopening, lecturer access, Question Hour discussion integration, new chat, voice storage, PWA caching, automatic grading or external notifications. Closed-week private follow-up and pre-finalization CC award corrections are supported; attempts to modify a finalized week are rejected pending Phase 14/D13. D09 Small-Crew recognition remains approved for Phase 14. D05 rubric weights remain unchanged.

## Verification

Verification evidence is recorded in `tmp/phase-thirteen-regressions.log` and `tmp/phase-thirteen-build.log`. The targeted suite uses disposable replica-set/tenant databases and synthetic observations, not real learner data. It covers slot concurrency/idempotency, audit-failure rollback, genuine zero awards, private access, baseline/permission revocation, tenant isolation with duplicate IDs, scoped pagination, close/submission races, staff reassignment, historical rosters and unchanged unrelated records. Existing baseline, tenancy, programme flow, research and scheduled-team regressions are included. UI rendering checks cover baseline protection, explicit controls, staff authority and escaping untrusted text.

Final results: **33 passing checks, no failures or skips**. `npm run build` passed and includes `/api/question-quest`; `git diff --check` passed. Local documentation link checks also passed. These are native implementation checks, not verification of the unavailable kit's claimed tests.

The read-only live preservation inspection could not connect (`ECONNREFUSED`; `tmp/phase-thirteen-inspection.log`). No successful live before/after fingerprint comparison is claimed for this phase. No live write, deployment, cohort release or provider operation was performed. Browser/device, classroom/load and human review acceptance remain later operational checks; a local build is not evidence of those outcomes.

## Next step

Phase 14 adds the selected public question, leaderboard, joint winners, D09 Small-Crew recognition and reviewed finalization. D13 approval is still required for reasoned reopening with retained earlier decisions and audited replacements. D10 lecturer authorization stays with Phase 15; D05 remains pending the original rubric.
