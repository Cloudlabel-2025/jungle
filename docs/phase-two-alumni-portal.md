# Phase 2: one college, one alumni portal

## CC/MC-managed team repository

New assignments require **Connect GitHub → Verify & assign**. The server verifies
the connected account's email and Admin/Maintain access before saving the URL or
creating a team notification. Players click **Select team repository**, rather
than entering a repository URL. See [GitHub setup](github-team-repository-setup.md)
for the required one-time OAuth app configuration and legacy assignment handling.

### Player hand-in

Code Lab shows simple buttons beside a small player-avatar message:
**What I learnt**, **Git link**, **Save code**, and **Submit task**. There are
no step screens or modal. Notes and Git proof expand inline; the editor stays
visible and mounted. Before readiness and final submission, it saves outstanding
Code Lab edits; conflicts stop the hand-in without discarding code or notes.
Players write learning notes (30–4000 characters), describe one real test and
its outcome (20–8000 characters), and provide their own commit/pull-request link
from the staff-assigned repository. Levels 9–10 also require a deployed HTTPS URL.
The client shows these limits next to the fields and uses the server's limits.
Code readiness and SUBMIT share the same saved-contribution, required-file and
protected-test checks. Saving any file assigned to this task, including an
assigned helper or test file, counts as a contribution. Readiness checks saving
and project integrity; it does not run tests or award stars. CC/MC still reviews
the frozen source, test evidence and learning notes. Reloading an old project
updates protected course tests without replacing player implementations.

Assigning or replacing a repository creates an in-app team notification with the
URL and a **Select team repository** action. All teammates receive the latest
assignment; reading is tracked per player. Once Level 3 has been prepared, any
active teammate may add the staff-assigned URL to the shared project. The server
checks team membership and assignment version, stores the project link and audits
the action atomically. Repeated clicks do not create duplicate links. Replacing
the assignment produces a fresh unread notice and requires adding the new URL;
earlier submission evidence remains unchanged. Adding a URL does not clone code,
grant Git-provider access or publish a player's files.

In **Player monitor → Team repositories**, CC or the team's assigned MC creates
the repository externally using a college-managed Git account/organization,
invites players as collaborators through their own Git accounts, and records the
repository root URL after connecting GitHub. The email comes from the verified
GitHub account. The inline setup also appears in the team's Phase 2 review page.
New assignments require GitHub verification. OAuth tokens are encrypted on the
server and never exposed to players. The portal does not store Git passwords,
create external accounts, send Git invitations or automatically revoke provider
access; staff handles invitations and access removal in GitHub.

One repository is assigned to one team within its college. Players cannot assign
or replace it. It is visible read-only in Objectives, Code Lab and submission.
For new Level 3–10 build submissions, the server supplies this assigned URL and
requires the player's specific commit or pull/merge-request URL from that same
repository. Only clean HTTPS evidence links without credentials, queries or
fragments are accepted. Staff verifies authorship, changes and tests; a valid
link alone is not proof of authorship. Existing frozen submissions are preserved.
Repository replacement requires a reason, uses optimistic version checks and is
audited. It never rewrites earlier submission or certificate evidence.

## Shared-project implementation and Git practice

The module task definitions are in `lib/alumni-modules.js`. Every level has five
frontend, five service, five route, five database and five integration tasks.
Five-person teams rotate complete roles; smaller teams rotate the round-robin
start so extra work is fair across levels: 7/6/6/6, 9/8/8, 13/12, or 25.

All 450+ scaffold/course files are visible from Level 3. The studio opens on
All project files, highlights owned files and labels owner, level and read-only
state. Files outside the selected level are dimmed with a subtle path blur;
hover/keyboard focus restores legibility. No section dropdown is used. Course
tests, runner and active-level manifest are server-owned. Current-level files
are editable only by their assigned working-task owner. Shared app entry points,
repositories and configuration rotate to designated current-level owners.
Earlier accepted source remains readable; future-level ownership activates only
when the level starts. An old or forged browser request cannot override this.
Submitted source is frozen and saves require the current project version.

Git is part of each player's checkpoint evidence, not an extra task:

| Level | Git practice |
| --- | --- |
| 3 | Create/clone repository, stage assigned files, meaningful commits and explain diffs |
| 4 | Feature branch, commit and push |
| 5 | Pull request and teammate review |
| 6 | Safe conflict resolution on a practice branch when necessary |
| 7 | Issue linked to branch, commit and PR |
| 8 | Investigate a defect with log/show/diff and prove the regression fix |
| 9 | GitHub Actions successful PR check and failed-check practice |
| 10 | Release tag, release notes and revert rehearsal without rewriting shared history |

Code Lab Save publishes shared source; it does not execute Git or create a
commit. Players export/use their actual repository and include commit hashes,
branch names, PR/run/release links and explanation in test evidence. CC/MC checks
the evidence before approving the checkpoint and overall level grade.

`npm test` and `npm run test:mongo` use `course/run-tests.js` and the protected
`course/level.json`. Only current/earlier module course tests and team tests run;
future unfinished files never fail an earlier assessment. Portable checks cover
real HTTP routing, service identity/roles and published functional journeys.
Native Mongo tests check model validation/indexes; learner-written persistence,
boundary, race, UI, cross-module and Git evidence still requires staff review.
Passing terminal tests alone never accepts a task. All tests sealed in submitted
source are the same published files learners can read. A database startup error
is an infrastructure limitation, not a claimed MongoDB pass.

## Delivery sequence

Levels 1–2 remain the assessed foundation. Level 3 starts a new shared React,
Express and MongoDB application. Later levels extend that same application,
including its authentication, access rules, database and tests. No level resets
previous features. One team serves one college; this student project is separate
from the game's college, CC and MC accounts and production data.

| Level | Deliverable                | Important dependencies and acceptance                                                                             |
| ----- | -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 3     | Membership and onboarding  | Alumni/student registration, verification, staff approval, sessions, recovery, deactivation and protected pages   |
| 4     | Profiles and directory     | Alumni/student profiles, graduation/department filters, search, pagination and private-by-default contact details |
| 5     | Announcements and stories  | Staff publishing, alumni stories, moderation, comments and safe rendering                                         |
| 6     | Events and reunions        | Event publishing, RSVP, capacity, cancellation, waitlists and attendance                                          |
| 7     | Careers                    | Verified opportunities, applications, applicant ownership and staff moderation                                    |
| 8     | Mentorship                 | Mentor availability, student requests, approval, matching and scheduling conflicts                                |
| 9     | Community                  | Connections, permitted messaging, in-app notifications, unread counts and preferences                             |
| 10    | Administration and release | Auditable moderation, insights, accessibility/security regression checks, backup/recovery and deployment          |

Levels 3–10 publish 25 checkpoints each (200 total) in one shared project.
They open consecutively after the previous level's tasks and individual staff
reviews are accepted. Legacy teams already working on a different curriculum
keep it. Existing alumni teams receive the module scaffold on entering a level;
their implemented source is retained. `alumni-modules-v1` identifies this release.

## Responsibility and assignment

Each module has 25 published checkpoints in five responsibility packages:
frontend, backend services, HTTP API/access, MongoDB, and integration/testing.
With five players, each owns one package of five. Each next released module must
rotate responsibilities using the saved roster, so the same person does not
always handle CSS or databases. With fewer players, distribute all 25 checkpoints
round-robin: three players receive 9, 8 and 8. Never omit the absent seats' work.

Assignments have immutable IDs and source-file expectations. Display personal
task numbers rather than global slot numbers. Discontinued/suspended owners'
unfinished work transfers in the existing performance order (accepted quality,
then recorded active time); preserve author history, source and completed work.
Inherited work follows the recipient's own tasks. Submitted work retains its
author for staff review.

## Level 3 checkpoints

The executable specification is `lib/alumni-curriculum.js`, copied into the
starter's read-only course/requirements files, indexed by COURSE_REQUIREMENTS.md. Objectives and the staff review use that same
specification. Each checkpoint names its contribution file, requirements and
submission limits. Shared API/repository contracts appear in the starter README.

| Package     | Five checkpoints                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------------------- |
| Frontend    | Registration, sign-in/out, recovery, approval state, accessible portal shell                                   |
| Backend     | Registration validation/hashing, sessions, approval, recovery, deactivation                                    |
| API         | Registration/verification routes, session routes, recovery routes, staff routes, access/error middleware       |
| Database    | Account schema/indexes, profile ownership/privacy, verification tokens, session/reset tokens, Mongo repository |
| Integration | Browser client, HTTP onboarding tests, security tests, persistence/reconnect tests, build/release rehearsal    |

Design freedom: no prescribed CSS framework, colours, layout or animation.
Controls must remain labelled and keyboard usable; visible focus, mobile layout
and reduced-motion support are functional requirements.

## Assessment and progression

### Assigned-file editing

The shared portal is readable by every teammate. Saves are restricted on the
server to the current owner's working checkpoints, including additions, removals
and renames. A mixed save containing any unauthorized change is rejected in full.
Code Lab offers **My files** and **Team files · Read only**; published course tests
and requirements remain read-only. Submitted and accepted checkpoint files are
locked; returning a checkpoint for correction restores its owner's editing.
Pending-task handoffs transfer access using the saved assignment owner.

Each checkpoint owns its published contribution file plus its own
`src/support/onboarding-N/`, `server/support/onboarding-N/`,
`tests/onboarding-N.NAME.test.js` and `mongo-tests/onboarding-N.NAME.test.js`
locations. Shared entry files have one explicit checkpoint owner:

| Checkpoint | Additional assigned files |
| --- | --- |
| Portal shell (5) | `index.html`, `src/main.jsx`, `src/App.jsx` |
| Mongo repository (20) | `server/repository/memory.js` |
| Onboarding integration (22) | `server/app.js`, `server/index.js` |
| Release rehearsal (25) | `package.json`, `vite.config.js`, `README.md` |

The package owner must preserve the published assessment commands. Runtime imports
and restored local drafts follow the same ownership policy; incompatible old
drafts are retained separately for download. Private shell experiments cannot be
saved into teammate files. Existing saved project source is preserved. These
rules apply to the released alumni curriculum; retained legacy Camp Hub teams
keep their earlier curriculum rather than receiving an inferred ownership map.

1. Read the assigned Objective and shared contracts; open that exact checkpoint
   in Code Lab. Integrate through the shared source tree with optimistic versions.
2. Save a change to the named contribution file. An unrelated teammate's save or
   a change elsewhere does not qualify as this learner's contribution.
3. Run `npm test`: published HTTP tests plus the team's tests. Failures show actual
   assertion/import/runtime errors in the terminal. The starter deliberately fails
   until implemented; an incomplete solution never becomes an automatic pass.
4. Run `npm run test:mongo` on local/CI infrastructure. It starts a disposable
   MongoDB instance and verifies validation, uniqueness and reconnect persistence.
   Keep team MongoDB tests in `mongo-tests/`; portable HTTP tests live in `tests/`.
   Browser Node cannot run native MongoDB. Infrastructure unavailability means
   persistence is **unverified**, not a code failure or an energy penalty.
5. Run `npm run build` and demonstrate keyboard/mobile/desktop behaviour. Add the
   security/boundary/concurrent-use tests specified in the checkpoint. Published
   smoke tests are a baseline; passing them alone does not certify every rule.
6. Submit a learning summary (30–4000 characters), actual test evidence
   (20–8000 characters), and your commit/pull-request URL from the assigned team repository. The repository URL is automatic. Submission freezes the entire
   source revision. Later shared edits cannot rewrite submitted evidence.
7. CC/MC independently accepts/returns every checkpoint using the same displayed
   requirements. Course test files must remain byte-identical to the published
   version; team tests may be extended separately.
8. After that learner's assigned checkpoints are accepted, CC/MC reviews the
   learning notes and awards their overall stars. Existing star/XP/trophy and
   reduced retry-reward rules apply. All 25 core checkpoints and the required
   individual staff approvals must pass before the team clears the level.

There is no server execution of learner code inside the college application and
no connection from the private runtime to the college production database.
Build checkpoints use evidence-based independent staff review, not a misleading
automatic Check solution result. Terminal test results and review are explicitly
different stages; staff cannot accept without confirming the published criteria.

## Multi-day Phase 2 rewards

The v2 schedule pays each player once per approved first completion. Three-star
amounts increase with the level:

| Level |    XP | Trophies |
| ----- | ----: | -------: |
| 1     |   900 |      180 |
| 2     | 1,200 |      240 |
| 3     | 1,800 |      360 |
| 4     | 2,100 |      420 |
| 5     | 2,400 |      480 |
| 6     | 3,000 |      600 |
| 7     | 3,600 |      720 |
| 8     | 4,200 |      840 |
| 9     | 4,800 |      960 |
| 10    | 6,000 |    1,200 |

One star pays half; two stars pay five-sixths; three stars pay the full amount.
These are level payouts, rather than a separate payout for each checkpoint.
Staff approval remains mandatory. Retry XP is 25% of the applicable first
completion, rounded down; retries award only a +3 trophy improvement bonus when
the approved grade beats the player's previous best.

Unpaid first approvals adopt v2, including accounts created before this release.
An earlier paid completion is upgraded after its CC/MC grade is verified: credit
only the difference between the new star-based total and the original payment.
Keep the original receipt and add a separate adjustment receipt. Previously paid
retries remain unchanged; future retries use the upgraded baseline. Already-approved
legacy records can be settled through an audited operator migration. Historical
records with unproven payments remain unchanged. Repeated settlement never pays
the increase twice, and no earned balance is taken away.

## Rollout and data safety

Keep the foundation enrollment version unchanged. Save the alumni release version
in the enrollment definition. Teams without any active Level 3+ work preview the
new roadmap and pin it transactionally when first entering Level 3. Teams with
existing Level 3+ work retain their definition, assignments, source and grades.
New enrollments pin the new definition immediately. Repeated entry is idempotent.

Create a separate versioned project document at Level 3. Preserve the old Camp Hub
document and scope browser draft storage by project curriculum version. Existing
foundation progress, rewards, retries and staff reviews are never reset.

Before releasing each later module: publish its complete public contract, rotate
roles, provide migrations preserving the portal, add positive/negative tests and
run regression checks for every earlier module. Do not unlock roadmap placeholders.
