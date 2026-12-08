# Phase 2: one college, one alumni portal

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

Only Level 3 is released by this change. Levels 4–10 show the roadmap and remain
locked until their complete requirements and tests are published. Existing teams
already working on the earlier curriculum continue that saved curriculum.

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
starter's COURSE_REQUIREMENTS.md. Objectives and the staff review use that same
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
   (20–8000 characters), and HTTPS repository URL. Submission freezes the entire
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
