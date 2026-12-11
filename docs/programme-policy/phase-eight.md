# Phase 8: scheduled daily work and recovery clarity

Implemented locally on 11 December 2026, following the user's instruction: “Implement phase 8”. Not deployed. D05 remains pending its original rubric; D06/D10/D12/D13 remain separate pending decisions. Phase 9 has not started.

## Application behaviour

The scheduled sprint workspace now has explicit buttons for Next action, Daily records, Agenda and team reports, Daily Spark, Ask MC and help, Attendance and energy, and Individual recovery. The board starts with a compact next-action overview; the daily/journal entry starts with personal records. These sections use no native disclosure triangles or dropdown section controls. Existing assigned tasks, notices and incoming handovers remain available.

- Players choose SOD, EOD, learning journal, agenda acknowledgement, attendance note or rule acknowledgement with explicit buttons. Each choice explains its purpose, shows today's saved evidence, and sends the existing attributed daily command. Revisions use the existing history contract; older records are retained and listed separately. Staff can inspect today's SOD/EOD evidence for the selected crew.
- Staff-published meeting agendas, individual plans, TL team EOD and MC exceptions retain their separate responsibilities and saved records. Only the current TL sees the team EOD action; staff use the existing MC exceptions action. No report grants assessment clearance or replaces another report.
- Daily Spark remains a separate star activity, available during active working time up to the saved sprint deadline. It does not change competency marks, attendance or recovery clearance.
- Ask MC links to the existing programme conversations. Essential Help Desk requests use the existing `help` command without optional Help Pass charges; optional resources/coaching keep their saved policies. The summary shows up to 50 recent permitted requests, owner, state and saved first-response deadline/timestamp. The one-working-hour target is first response, not resolution. Private ticket text is not duplicated. Players can open Campfire Help Desk conversations; staff continue using their existing Player help inbox.
- Attendance opens the existing workspace check-in/session control for players, and the existing register for staff. A daily `CLOCK` note is explicitly an attendance explanation, not a clock-in, an attendance correction, or proof of presence. No attendance policy or automatic penalty is changed.
- Current lives/energy come from the shared player balance, not historical programme ledger entries. Existing open rescue cases remain visible even if the numeric balance is positive. Energy recovery and individual midpoint recovery have distinct guidance and verification owners. Essential help and daily reporting stay available during energy recovery under the existing API rules.
- Individual recovery shows submitted attempts and the next responsible actor: player submission → independent MC/CC verification → CC human disposition when attempts are exhausted. Applicable existing commands are directly available. A human disposition is not automatic account removal; marks and completion policies are unchanged.

## Scope, privacy and preservation

The new projection and UI apply to saved scheduled sprint teams carrying `scheduled-teams-tl-preview-v1`. No existing package, roster or programme is silently converted. Completion/academy packages retain their saved behaviour. The daily projection is read-only and uses the saved sprint calendar, server day/time and current authorized roster.

Help summaries are cohort/team scoped. Players receive only their own requests; MCs receive only tickets assigned to their persisted identity within their permitted scheduled teams, matching the existing private inbox restriction. CC receives permitted team summaries. No ticket description or private response body is included. Recovery cases retain the existing owner/staff scope. Old energy, support, assessment, award and attendance records are never rewritten by the projection.

Testing found a schema mismatch introduced by the earlier separation of technical roles from TL authority: `FULL_STACK` could be persisted by role synchronization but rejected by a later User save during energy processing. The User role enums now accept that existing technical role value. This is additive schema compatibility, without assigning roles, changing authority, migrating users or resetting progress.

## Verification

- `tmp/phase-eight-database-tests.log`: 36 passing checks, no skips, covering new daily attribution/history, preview denials, next-day/off-hours guidance, private help scope, essential-help charging, open rescue guidance and repeated read-only snapshots. Regressions cover scheduled TL/support, independent energy decisions, help sponsorship/carry-forward, attendance register, mission energy, programme authority and snapshot payload/performance.
- `tmp/phase-eight-ui-tests.log`: 19 passing checks, no skips, for visible controls, preview read-only behaviour, report/recovery authority, private/current-day scoping, shared/co-owned work, attendance clarification and existing help/attendance components. Rendered checks do not certify browser interactions, mobile layout or deployed UAT.
- The existing help lifecycle fixture now previews its scheduled packages on Saturday and activates them on Monday. The unchanged help assertions run under the approved schedule rather than bypassing it.
- Final `npm run build` and `git diff --check` passed. Evidence: `tmp/phase-eight-build.log`. All database workflow tests use disposable databases; no live cohort is activated or modified to exercise these flows.
- All 32 preservation fingerprints matched across four registered cohorts before/after the final build, and the pre-build fingerprints match Phase 7. Evidence: `tmp/phase-eight-cohort-before-build.json` and `tmp/phase-eight-cohort-after-build.json`. The native-driver inspection is read-only and does not initialize models, create indexes or write database records. It covers programme/sprint records, enrollments, projected work progress, assignments, Day 1 setup/results and research selections.

## Next step

Phase 9 verifies frozen sprint manifests, dependencies, independent reviews, appeals, client interruptions and all seven independent CC gates. Deployment, current-build browser/device UAT and named human acceptance remain separate work. D05 remains deferred; no mark rescaling or disputed rubric change is included here.
