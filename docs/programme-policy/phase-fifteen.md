# Phase 15: group discussion, restricted lecturers and Question Hour

Implemented locally on 11 December 2026. Explicit authorization: "Approve D10 as recommended and start implementing Phase 15. Preserve existing policies, assignments, progress, deadlines and history. Keep D05 pending." D10 is approved; D05 remains pending original rubric evidence. No deployment, live account creation, cohort release or migration was performed.

## Existing messaging and group scope

- The [existing TeamMessages store](../../lib/team-messages.js), [API](../../app/api/messages/route.js) and [component](../../components/TeamMessages.js) now support versioned Quest group rooms. They reuse `Message`, `MessageDispatch`, pagination, retry identities and request controls. No second chat collection/service was added.
- Explicit `discussionWeek` selects a room from the released Quest week's saved group roster. Room IDs are generated server-side from cohort/week/group and validated against current access. Week 1 uses temporary/research groups; later weeks use the published formal roster and current MC assignment. Students do not gain a former formal group's history merely because an old snapshot still contains their ID.
- New room messages have an explicit `QUEST_GROUP` channel kind and exact cohort scope. Ordinary team messaging excludes those records; a guessed room ID cannot expose them through the legacy team endpoint. Existing ordinary-team messages, team broadcasts and their draft/retry storage keys are retained.
- Learners need a sealed baseline and matching current authorized CC usability verification before reading or posting coaching discussions. Pending players receive a neutral clearance/catch-up message, not message history or session summaries. A separate baseline access fence serializes a group send with a concurrent verification change without altering assessment versions, marks or deadlines.
- CC sees authorized cohort groups; MC sees assigned groups, with current formal-team staffing checked. Discussion-only lecturers see only explicitly granted groups. Learners and lecturers cannot broadcast to all rooms. Current identity, cohort, permissions, membership and grants are rechecked on reads/sends. A shared cohort write fence serializes sends and grant revocation, retaining message history while stopping future unauthorized access.

## Lecturer identity and CC controls

Core learning roles remain CC, MC and player. The database now also supports a restricted `DISCUSSION_ONLY` login classification for lecturers, not a learner enrolment or MC command role. Reusing a player or MC account would either pollute learner rosters or grant unwanted authority; existing accounts are never converted by this flow.

CC can create a restricted lecturer account with a unique email and initial password through the [group discussion controls](../../components/GroupDiscussion.js). It uses existing credential hashing, signed sessions, login/logout and mandatory initial-password replacement. Only the hash is stored; plaintext passwords are neither audited nor persisted by the UI. No invitation or password is emailed by this implementation.

CC separately grants or revokes named college/cohort/week/group access with an expected grant version and reason. The new `DiscussionGrant` metadata records current access; existing `WeekOneEvent` audit entries retain creation/grant/revocation history. No grant creates group membership, changes a roster, awards points or changes progress.

Restricted accounts sign in through the existing college login and are directed to [the discussion-only workspace](../../app/discussion/dashboard/page.js). The workspace includes group discussion and password/logout controls, not learner or staff dashboards. The shared college route boundary denies all other learner/staff/Quest APIs, including in legacy single-database mode. The ordinary scope helper also rejects restricted identities. Public profile projection bypasses learner-stage/role initialization. Lecturer accounts are excluded from queries for `GAMER` enrolments and from the three-role learning navigation.

Lecturers receive no private Quest queue, judgement notes, scoring, baseline assessment, team management, release or finalization powers. They cannot grant themselves another room, create another lecturer, or broadcast as staff. A read/post grant permits the assigned room's retained discussion history; it does not grant any other room's history.

## Question Hour and protected catch-up

- CC schedules a human-led 15-minute cohort Question Hour in the saved cohort timezone and within one saved working interval. The first Week 1 session must follow the released independent baseline window. Existing deadlines and calendar overrides are not rewritten to fit a session.
- An active assigned MC is named as facilitator. The MC can start only within that saved session window and after selection of the Question of the Day. Starting also requires a protected catch-up plan for every baseline-pending player, scheduled after the session and that player's saved baseline deadline.
- Authorized MC/CC can record a catch-up plan for players in their own permitted groups. Plans retain previous versions in audit history. Pending learners receive only their own neutral planned time. Joining coaching content still requires baseline clearance; a catch-up plan does not bypass the gate.
- The facilitator records the observed end and a separately entered public summary about the selected question. The observed interval cannot exceed the planned 15 minutes or end in the future. Late recording is allowed with the actual valid observed end; it is not fabricated as server-observed teaching. Private coordination/access reasons are not copied automatically into public summaries.
- Started/completed sessions cannot be overwritten by rescheduling. An unstarted plan may be revised with a retained previous plan and reason. No automatic meeting, attendance mark, grade, reward, assessment completion, LiveKit operation or external notification is inferred from this coordination record.

## Files and rollout boundary

The [group-discussion store](../../lib/group-discussion.js) and [authenticated API](../../app/api/group-discussion/route.js) coordinate scope, grants and sessions. [Discussion identity rules](../../lib/discussion-identity.js), existing auth/password/profile helpers, college route guards, portal routing and the dedicated lecturer workspace implement the restricted login path. Existing dashboards/setup/Ask MC screens embed the new group panel. Question Hour and catch-up metadata live inside the existing Quest week envelope with existing event auditing. New UI sections use explicit buttons and visible controls.

Unconfigured cohorts hide the new discussion panel. Ordinary completion/academy authority and ordinary team messaging retain their existing policy. Existing policies, accounts, rosters, assignments, progress, baseline submissions/results, deadlines and message/history records were not migrated or reset. Creating a lecturer, granting access, posting, scheduling or facilitating requires a future explicit authorized action; no real account or room was provisioned for verification.

## Verification and limits

Final targeted regression batch: **50 passing checks, no failures or skips** (`tmp/phase-fifteen-regressions.log`). `npm run build` passed (`tmp/phase-fifteen-build.log`). The suite covers:

- Initial-password replacement, no learner enrolment or existing-role conversion, named grants, stale decisions, revocation, no lecturer broadcast/scoring/private queue, and unchanged legacy messages/draft key behaviour.
- Baseline read/send protection, idempotent sends, current formal-team membership/staffing, isolated college grants/messages with duplicate IDs, and retained assessment/deadline fields.
- Scheduled 15-minute facilitation, baseline ordering, selected-question requirement, protected catch-up, safe completion and immutable completed-session history.
- Restricted API-boundary execution with a signed fixture session and mocked Next request context; UI rendering; existing messaging, Quest, baseline, tenancy, college management/routing and snapshot-performance regressions.

Fixtures use disposable MongoDB replica-set/tenant databases, fictional accounts and synthetic teaching observations. They do not certify a real classroom session, browser/device acceptance, invitation delivery or a production deployment. The route-context test exercises the guard with simulated Next request APIs; it is not a live browser sign-in test.

The read-only live preservation inspection failed with `ECONNREFUSED` (`tmp/phase-fifteen-inspection.log`). No successful live before/after fingerprint comparison is claimed. No live writes or external messages were sent. D05 rubric weights remain unchanged.

## Next step

Phase 16 covers mobile/device acceptance, the existing manifest and authenticated update transport/privacy. Later operational phases still cover provider activation when needed, staging/human UAT, performance, backup/restore and full end-to-end acceptance. D05 remains pending the authoritative 33/34-mark rubric.
