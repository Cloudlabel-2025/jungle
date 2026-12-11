# Phase 7: scheduled formation, leadership and preview

D07/D08/D11 and local application implementation approved on 11 December 2026. Implemented locally for newly approved scheduled formations and newly drafted scheduled sprint packages. D05 remains pending; no rubric or scoring-weight change is included. No deployment, live cohort release or migration was performed.

## Team formation and support

Five-player crews remain standard. New scheduled 3/4-player fallbacks need a documented CC support decision after MC team review, allocating two/one shared support credits per working day. New 1/2-player crews have no automatic allowance: a separate CC exception, institutional reference, support plan and explicit allowance are required before lock/publication. Renewed decisions retain earlier approval evidence.

For newly approved unassigned players, CC publication creates distinct formal crew records, assigns the reviewing MC and records the formal membership. Temporary Week 1 research/Quest groups and their history remain separate. Crew identifiers are unique across proposals and cohorts. Publication refuses to replace existing team assignments; a separate explicit transition is needed for an existing crew. MC allocation is limited to five formal crews. A future scheduled package can record a different explicitly approved MC allocation, with an audit event, without changing older package history.

Delivered support is recorded by assigned MC/CC in a team-scoped daily ledger. Concurrent use cannot exceed the allowance, retries cannot consume twice, the cohort timezone determines the day, unused credits do not carry forward, and preview/nonworking time cannot consume credits. The ledger does not change personal marks, XP, trophies, energy or ordinary help entitlements. Players see their own team's allowance and use; staff see the authorized team controls. A changed small-team membership needs renewed support/exception approval before further use.

## Temporary TL lifecycle

At approved activation, the server draws a TL from active current members who have not served in the current cycle. A new cycle starts only when all current members have served. Saved historical leadership, including earlier legacy selections, contributes to the draw; refreshes and repeated kickoff requests retain the persisted choice.

Technical-role rotation and task ownership stay separate from temporary leadership. Only the selected current leader receives new TL authority. Activation and approved replacement remove the former TL's current role while retaining service history. Preview does not write new player role assignments.

The assigned MC recommends a replacement; CC records an explicit decision against the current roster/leader. Pending peer reviews are routed to the new leader or MC where independence requires it, with routing history and their original deadlines retained. Completed review decisions and task ownership are not changed by TL replacement.

Existing membership-preview/token controls remain the roster amendment path. New scheduled amendments require CC commitment; MC can preview a recommendation. An active TL must be replaced through MC recommendation/CC decision before removing them from a nonempty crew. Closing an empty crew pauses leadership rather than inventing a replacement. Membership changes do not implicitly select a new TL. Completion/academy membership authority retains its existing policy.

## Preview, kickoff and exceptions

Default Load is the Saturday before activation and produces read-only preview before kickoff. Direct player mutations are blocked. Staff execution, assessment and reward paths wait for kickoff; curriculum/configuration preparation remains separate. No new TL, execution timer, automatic reward or support consumption starts during preview.

Activation follows the saved Monday kickoff. Sprint 1 retains the two-hour class prerequisite. CC may approve an exception on a draft with preview/activation dates, reason and institution-approved calendar reference in the cohort timezone. The activation date must match both saved kickoff times, and Load must still precede kickoff. Sunday activation additionally requires a specific WORKING date override; merely adding Sunday to weekly weekdays is insufficient. The new exception action cannot rewrite a loaded sprint's schedule or deadlines. Earlier exception decisions remain in audit history.

## Preservation and acceptance

The policy is versioned as `scheduled-teams-tl-preview-v1`. Existing active packages without that policy retain their saved behaviour. Completion releases and existing academy assignments are excluded when deriving new scheduled rules; their progress, rosters and deadlines are not migrated. Older completion rotation and membership fixtures explicitly retain that programme policy, alongside dedicated new scheduled acceptance coverage.

| Check | Result |
| --- | --- |
| Formation/exception, preview, credits, TL selection/replacement, CC roster amendment, calendar/Sunday, recovery, legacy membership and rotation | 17 passing tests, no skips; `tmp/phase-seven-final-acceptance-tests.log` |
| Five-team sprint lifecycle, final sprint, college isolation, completion release/launch, academy objectives and snapshot performance | 15 passing tests, no skips; `tmp/phase-seven-preservation-tests.log` |
| Rendered scheduled controls, leadership/support rules, programme setup and membership dialog | 9 passing tests, no skips; `tmp/phase-seven-ui-tests.log` |

Database tests use disposable databases. They exercise concurrent support requests, repeated commands, source/history preservation, former-TL denial, review independence and unchanged review/task deadlines. Rendered component checks are not browser or deployed UAT certification. Live preservation uses only the native-driver read-only inspection, with no model initialization or updates.

The final production build (`npm run build`) and `git diff --check` passed. All 32 preservation fingerprints matched across the four registered college cohorts, including programme/sprint records, enrollment and projected work progress, assignments, Day 1 setup/results and research selections. Evidence is in `tmp/phase-seven-cohort-before-build.json` and `tmp/phase-seven-cohort-after-build.json`; the earlier Phase 6 fingerprints also match. No existing live cohort was assigned the new policy to exercise the tests.

## Next phase and remaining decisions

Phase 8 covers daily work, SOD/EOD, Ask MC, attendance, energy and recovery clarity under approved programme rules. D05 remains pending its original rubric. D06, D10, D12 and D13 remain separate pending decisions for later Question Quest/lecturer/lifecycle work. No additional approval is inferred from Phase 7.
