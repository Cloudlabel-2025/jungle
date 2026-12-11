# Phase 4: programme-aware app navigation

D01 approved and application implementation authorized on 11 December 2026. D05 remains pending. No changes to D02 authority, Day 1 duration/questions/rubric, assessment results or team formation are included.

## Configuration inspection before editing

Native-driver read-only queries inspected all four registered college cohorts. No Mongoose model initialization, seed, index creation, programme update or assignment change was used for the inspection.

| College | Saved configuration | Preservation decision |
| --- | --- | --- |
| College for test | Completion entry, no sprint/academy assignment | Retain completion-based flight |
| CHC | Completion entry, existing fullstack-team-v5/alumni-onboarding-v1 academy; 50 accepted, 22 working, 3 review tasks | Retain the enrollment, curriculum, tasks and academy objectives |
| Second college | No saved programme/sprint/academy | Show programme setup pending; do not assign a programme by inference |
| ABC college | No saved programme/sprint/academy | Show programme setup pending; do not assign a programme by inference |

The read-only inspection and fingerprints are local QA artifacts under `tmp/phase-four-cohort-inspection.json`. These are point-in-time observations, not deployment or assessment certification.

## Application changes

- `programme-flow-store.js` adds a small tenant/cohort/authorized-team projection of existing academy enrollment and loaded sprint records. It makes no writes. Flight snapshots omit later team assignments and add no assignment queries.
- `programme-flow.js` resolves presentation from saved entry policy, assigned curriculum, existing work and sprint/project history. A scaffold/default settings object alone is not treated as a programme assignment.
- Scheduled cohorts default to sprint work rather than an unassigned academy preview. Existing academy enrollment takes precedence over an earlier entry policy when no competing saved sprint route exists. Active academy work remains primary when both saved routes exist.
- Completed sprint history and custom projects remain accessible. Existing records are not converted or reset. Explicit trail buttons remain available when both routes have saved work.
- Player navigation has one appropriate Objectives entry. Objectives, Field Guide, map and Code Lab use the same route selection. Legacy objective URLs stay valid; a level query cannot select an unassigned academy route for a sprint-only player.
- Next-step guidance avoids irrelevant sprint links for academy-only players, preserves running-flight/recovery priorities, and offers academy review guidance to authorized staff. Existing staff tools and permissions remain available.
- Working pages identify the current programme and its progression requirements. Full-screen player maps retain their layout.

## Verification

Verification passed:

- Navigation, guidance, continuity, field-guide and performance checks: 28 passing tests.
- Disposable-database assignment/isolation and flight/release checks: 11 passing tests.
- Disposable-database snapshot performance, objectives and attendance checks: 11 passing tests (the assignment/isolation test also runs in the preceding batch).
- Production build (`npm run build`) and `git diff --check`.

These checks cover saved route selection, completed history, mixed programmes, scoped projections, unchanged work/assignments and existing flight/release/attendance gates. A second read-only inspection matched all 20 preservation fingerprints across the four college cohorts, covering programme records, sprints, enrollments, projected work progress and user assignments.

Browser verification remains incomplete: the browser could not connect to the disposable local preview. That preview has been stopped. No live-user browser actions, migrations or deployments are part of this change.

## Next phase

After D02 approval, Phase 5 was implemented locally; see its [handover](phase-five.md). The completion-route combined MC/CC release is preserved. D05 stays pending until its original rubric and any approved amendment are reconciled.
