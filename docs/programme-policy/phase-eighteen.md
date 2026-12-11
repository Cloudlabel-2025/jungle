# Phase 18: separate UAT tracker and isolated retests

**Current decision update:** [D05 is approved](d05-approval.md) using the existing 33-mark rubric. Pending-D05 entries in the original tracking copy and report below are historical. Current policy acceptance no longer depends on the missing original rubric; hosted/human UAT and external-service checks remain blocked.

Authorized on 11 December 2026: "Start Phase 18 with the separate UAT tracking copy and isolated retests as recommended. Preserve existing policies, assignments, progress, deadlines and history. Keep external-service checks blocked and D05 pending."

Local tracking preparation and independent automated retests are complete. Hosted and human UAT remain open. No external-service acceptance was executed or marked Pass, and D05 remains pending.

## Tracking copy

[Open the Phase 18 workbook](../../outputs/phase-18-01a26361/CODEWILD_Phase_18_UAT_Tracking.xlsx).

The original nine-sheet runbook remains unchanged at `tmp/CODEWILD_MC_CC_6_Week_Daily_UAT_Runbook.xlsx`, with SHA-256 `d88e2653567b02e9f134231ce211900c6abff40462be587833a509492810d9a8`. Its historical QA observations are retained in the copy. No original source workbook or SharePoint file was overwritten.

The copy retains all nine source tabs and adds three working tabs:

- **RUN CONTEXT:** local HEAD, source fingerprint, execution date and original workbook checksum. Hosted URL, deployed revision, staging accounts, human reviewers and UAT date remain blank. Five team slots have blank authorized team references and roster evidence fields; they do not represent new live teams.
- **RETEST LOG:** separate local automated results, current UAT statuses, dependencies, reviewer/date fields and effective UAT status. Seven external checks and rubric acceptance remain Blocked. Genuine external-thread verification is also Blocked.
- **TEAM GATES:** 175 records, comprising five placeholder team slots for each of the 35 required sprint gates. Team references link to the central mapping. No team decision is marked Pass.

Changed tracking behaviour:

- MC/CC rows retain their entered status and gain an effective-status column. A recorded Pass needs current staging identity, reviewer, date and evidence. N/A additionally requires a conditional task, an absent trigger and a reason; required/Always tasks cannot be waived by typing N/A.
- DAY PLAN explicitly counts accepted N/A, retests, open gates, failed gates and blocked gates. Fail and Blocked propagate into the day result. All role actions being complete cannot bypass outstanding CC gates.
- CC GATES retains its four Week 1 control points. Its 35 sprint results roll up the five team-specific decisions rather than treating a gate definition as a completed assessment. Required sprint gates do not accept N/A.
- DASHBOARD separates definitions, actual team decisions, effective role outcomes, local automated follow-ups and external blockers. Overall completion requires all 36 checkpoints and the applicable follow-up/service/policy checks. Its current status is **BLOCKED**.
- QA FOLLOWUPS keeps the original historical outcomes. Current status links to the effective retest log, so local automated results do not become historical or hosted UAT passes.

The source's operational wording is retained as historical reference. Approved policy in the current specification takes precedence over conflicts in that wording. No authority, programme, scoring or assessment policy was changed by the tracker.

## Isolated execution

Executed against disposable MongoDB replica-set data, without loading `.env.local`, using:

```text
node scripts/check-day-one.mjs --all --test-file=phase-eighteen-followups.test.mjs --test-file=week-one-program-database.test.mjs --test-file=programme-authority.test.mjs --test-file=scheduled-baseline-ui.test.mjs --test-file=scheduled-release-ui.test.mjs
```

Result: **19 passed, 0 failed, 0 skipped**. Evidence is retained in `tmp/phase-eighteen-retests.log` and copied into the workbook's adjacent `evidence` directory. No authentic external thread, real student assessment or provider delivery is claimed.

| Follow-up | Isolated result | Outstanding UAT |
| --- | --- | --- |
| W1-06 | Pass: rendered schedule fields are required; default coaching fields do not prevent preparation; blank required question is rejected | Hosted interaction and required-field screenshot |
| W1-18 | Pass: direct unreleased activity start/final-submit actions reject without a new attempt or audit event | Authenticated staging HTTP/browser attempt before release |
| W1-19 | Not executed | Blocked: genuine authorized thread and human evidence verification |
| W1-25 | Pass: existing 25-player publication/privacy workflow and scheduled MC/CC authority regressions | Named CC/MC review of current staging publication and player privacy |
| W1-A01 | Pass: blank final research link rejects without submission, reward or audit-event change | Authenticated staging final-submit capture |
| W1-A02 | Pass: blank EOD rejects without reflection, reward or audit-event change | Authenticated staging final-submit capture |

The new [negative-submission tests](../../tests/phase-eighteen-followups.test.mjs) compare database digests around rejected actions. Existing publication/authority suites cover the complete synthetic workflow and stale, revoked or impersonated decisions. Legacy fixture marks are retained as fixture inputs; their use does not reconcile the disputed 33/34 rubric or approve D05.

W1-06 uses static React rendering, not a browser interaction or screenshot. W1-18/A01/A02 exercise server actions directly, not deployed HTTP authentication. These limits are explicit in the tracker. Five locally passing follow-ups therefore remain **Retest needed** for current hosted/human UAT.

## Workbook verification

- Twelve authoring-engine input-change checks passed, including invalid Pass, required-task N/A rejection, documented conditional N/A completion, retest propagation, pending-gate blocking, first/last team gate aggregation and restored final status.
- Five additional recalculation checks passed after importing the saved XLSX. Temporary test edits were not exported.
- Saved-file checks found zero formula errors, zero unintended original-cell value changes, zero visible-style differences on retained content, and no loss of source merges, validation, conditional formatting, filters or frozen panes.
- The original checksum remained unchanged. All 175 team results remain Not run; staging identity and team mappings remain blank; the dashboard remains Blocked and D05 Pending.
- Formula review, native worksheet-order checks, calculation settings and new-sheet typography/print-layout checks passed. Changed views were rendered and visually reviewed. Native Excel interaction and print preview were not performed; artifact-engine recalculation is separate from native Excel acceptance.

The workbook was authored using the bundled Artifact Tool runtime. A local compatibility wrapper applied the supplied calculation formatter on Windows and scoped native print-layout/hyperlink features to the added/changed views. Existing source fonts and styles were retained. Supporting verification records are in `tmp/phase18-artifact/`.

## Preservation and next work

No live database, provider, deployment, workbook source, policy, roster, assignment, saved progress, deadline, result or historical decision was modified. No new app screen or business-logic change was necessary. A new production build was not needed for this tracker/test-only scope.

Next is to establish the authoritative staging URL/revision and named reviewers, then execute the remaining browser/HTTP and human checks with approved disposable staging accounts. Continue the [Phase 17 setup list](phase-seventeen.md) alongside this work. Leave external checks Blocked until their required access/configuration and actual acceptance evidence exist. Do not convert missing setup into N/A. Live monitoring/recording applicability needs an explicit recorded decision before any conditional N/A.

Phase 18 hosted/human acceptance is not complete. Later performance, recovery and end-to-end phases are not certified by this work. D05 remains pending the authoritative original rubric and approved disposition.
