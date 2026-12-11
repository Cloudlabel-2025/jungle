# Day 1 to Week 6: reward, penalty and player-guidance audit

Recorded 11 December 2026. Scope: the approved scheduled six-week programme and the current local source/UI. This is a code and visibility audit, not verification of live cohort settings or hosted behaviour. External checks remain blocked. D05 remains approved at 33; no reward, penalty, marking policy, assignment, deadline or history is changed by this report.

## Verdict and programme mapping

The audit initially found functioning rules and ledgers without a consolidated explanation. A read-only, version-aware Rewards and penalties guide is now implemented and verified locally for players, MC and CC. It explains the existing rules without changing scoring, charges or saved records. Several values still require CC configuration and the policy ambiguities below remain unresolved. Hosted behaviour and real cohort settings are not verified.

Week 1 = foundation/Day 1–5. Week 2 = Sprint 1; Week 3 = Sprint 2; Week 4 = Sprint 3; Week 5 = Sprint 4; Week 6 = Sprint 5/final assessment. Question Quest runs alongside all six weeks. Completion-based flight and ten-level Academy are different programme versions; do not apply their payout schedules to a scheduled cohort.

Keep these quantities distinct: Day 1 baseline marks /33; Week 1 readiness; programme trophies; ordinary account XP/trophies; Quest points; Spark stars/cosmetics; core competency marks /100; separate bonuses; accountability adjustments; energy/lives; personal Help Passes and shared support credits. There is no universal conversion between all of them.

## 1. Day 1: current reward version day1-v1.2

| Event | Eligibility | Operational reward |
| --- | --- | ---: |
| Check-in | Day 1 clock timestamp at or before the saved clockCutoff | 1 trophy |
| SOD | Saved plan before the research Start qualifies as an operational marker | No separate trophy bonus |
| Agenda | View published agenda and acknowledge from official start through +30 clock minutes | 4 trophies |
| Research acknowledgement | Within 30 configured working minutes from availability | 5 trophies |
| Later research acknowledgement | More than 30 but at most 60 working minutes | 2 trophies instead of 5 |
| Acknowledgement after 60 working minutes | Does not meet timely acknowledgement reward | 0 |
| Research submission | Qualifying on-time submission with current-revision CC verification | 6 trophies |
| EOD | Submitted by the saved closingCutoff | 4 trophies |

Maximum operational trophies: **20**. Research marking is separate; these trophies do not add to the 33-mark baseline. Research Champion is a separate CC-controlled recognition/prompt, with controlled Week 1 reveal. First Discovery depends on verified evidence, not buying a score.

New scheduled baselines have 90 minutes from Start. Repeated Start retains the same deadline. Late draft/submission writes are rejected and saved work is retained; an audited CC extension is the legitimate way to extend that attempt. There is no automatic zero, expulsion or account deactivation. Delayed staff verification does not make an otherwise qualifying on-time submission late. Corrections reconcile the reward difference and retain earlier ledger entries; repeat clicks do not farm duplicate rewards.

Historical day1-v1.1 awarded 4 for timely SOD instead of the current agenda reward. Already saved reward versions remain authoritative. The public guide now distinguishes these versions without revealing private CC criterion weights/marking instructions.

Sources: [desiredRewards / operationalMarkers](../../lib/day-one-rules.js), [clock/SOD/submission/reward reconciliation](../../lib/day-one.js), [scheduled baseline policy](phase-six.md), [D05 approval](d05-approval.md).

## 2. Remaining Week 1: Days 2–5

| Event | Days 2–4 | Day 5 | Timing/evidence |
| --- | ---: | ---: | --- |
| Programme check-in | 1 | 1 | At or before the day's officialStart |
| Agenda acknowledgement | 4 | 4 | By officialStart +30 minutes |
| Class 1 recap acknowledgement | 4 | 4 | By the published recap deadline; server currently sets +20 minutes from publication |
| Class 2 recap acknowledgement | 4 | 4 | Same condition |
| EOD | 4 | 4 | By the day's scheduledEnd |
| General activity | 6 | — | A complete qualifying on-time attempt |
| Technical activity | 6 | — | A complete qualifying on-time attempt |
| Daily Discovery | 1 | — | Genuine staff-reviewed attempt, submitted by day end; an honest failed experiment can still be genuine |
| Day 5 fitness/research | — | 6 | Qualifying on-time attempt |
| Quiz | — | 4 | Current code checks submittedAt, including automatic expiry finalization; see finding below |
| Day 5 comparison/reflection | — | 3 | Fitness submission contains the reflection field |
| SOD | 0 | 0 | Saved evidence; no separate SOD trophy award |

These amount to 30/day and **140 standard operational programme trophies including Day 1**. Configured optional challenge recognition is separate. This is not an account-wide daily trophy cap or a 140-mark examination.

### Professionalism and readiness

The professional component totals up to 10 over Week 1. Each assessed day contributes up to 2 in proportion to eligible evidenced events. Missing/late events lose that event's proportion; this is not automatically a fixed energy deduction.

- A streak with neither an agenda view nor an acknowledgement incurs an additional **−1 professional point when it first reaches three consecutive days**. Viewing without acknowledging still fails the acknowledgement event, but is not the same as never opening the agenda.
- Each required, unexcused Daily Discovery without a qualifying genuine attempt incurs **−0.5 professional point**.
- Professional total is bounded 0–10. Excused/unassessed evidence can leave the assessment pending; it is not invented as a pass.
- Standard readiness weights are fitness 50%, general 15%, technical 12%, quiz 3%, Showcase 10%, professional 10%, under saved settings. Scheduled readiness/recovery uses the approved 60% route. Low readiness leads to recovery/institutional review, not automatic removal.
- Week 1 recognition includes the Research Champion, Week 1 Champion, configured 13 awards and selected learning examples. These have no universal additional numeric payout hardcoded in this workflow; honour allocation must not rewrite marks.

### Late Week 1 activity work

For the scheduled route, expired draft saves are blocked. A late non-quiz submission can preserve the already saved draft as late evidence for human review; it does not set a new firstQualifyingAt or automatically earn the on-time activity trophy. Closed attempts remain read-only unless an appropriate extension applies. Completion/retry flight rules are a different policy.

The one-attempt quiz is auto-finalized from saved answers on expiry and graded against the answer key. It is not automatically marked zero merely because its timer expired; unanswered/wrong answers naturally earn no answer credit. Current dayRewards awards the 4 quiz trophies for any submittedAt, and finalization sets submittedAt even on expiry. Day 5 reflection's 3 trophies similarly check presence of reflection, without an explicit on-time condition. These are precise behaviours to confirm and explain, not silently change in a documentation update.

Sources: [Week 1 trophy and professional evidence](../../lib/week-one-ledger.js), [professionalScore/readiness](../../lib/week-one-program-rules.js), [attempt writes/finishQuiz/extensions](../../lib/week-one-activities.js), [quiz expiry](../../lib/week-one-program.js), [recognition](../../lib/week-one-community.js).

## 3. Question Quest: separate points throughout Weeks 1–6

| Week | Zero | Good | Strong | Outstanding | Maximum with two slots |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 10 | 20 | 30 | 60 |
| 2 | 0 | 20 | 30 | 50 | 100 |
| 3 | 0 | 20 | 40 | 60 | 120 |
| 4 | 0 | 30 | 50 | 70 | 140 |
| 5 | 0 | 30 | 60 | 80 | 160 |
| 6 | 0 | 40 | 70 | 100 | 200 |

- Two competition submissions/player/week. A successful zero-scoring submission still uses a slot. Failed requests do not. Help questions do not consume competition slots or award competition points.
- MC judges with evidence; CC makes audited corrections and finalizes reviewed standings. Sincere zero can count as genuine participation; spam cannot earn points. There is no automatic negative Quest-point penalty for a low grade.
- Week 1 temporary-group results stay separate from formal-team cumulative results in Weeks 2–6.
- Standard five-player team recognition and percentage-ranked three/four-player Small-Crew recognition are separate. All-member genuine participation is required. Unused slots remain in the denominator. Exact ties are joint winners. Small-Crew recognition adds no bonus points/rewards.
- Baseline sealing/current CC usability verification and an open Quest are entry prerequisites. No minimum baseline mark or completed baseline marking is required. Closed/finalized weeks reject new competition entries; corrections preserve occupied slots, old results and publication history.

Sources: [point schedule/judgement](../../lib/question-quest-rules.js), [submission gates/slots](../../lib/question-quest.js), [standings](../../lib/question-quest-standings.js), [publication/corrections](../../lib/question-quest-results.js).

## 4. Weeks 2–6: sprint rewards, support and consequences

| Item | Current implemented rule | Kind |
| --- | --- | --- |
| SOD/EOD/journal/agenda/rule acknowledgement/CLOCK note | Saved attributed records with revisions. Saving these does not itself create a direct trophy/XP reward or automatic missing-SOD energy debit. CLOCK is not an attendance clock-in | Evidence |
| Daily hygiene | Staff verifies stage movement +4, attributable evidence +3, truthful blocker/status update +2, timely EOD +1 = 10. A 10/10 day qualifies for the clean-day recovery calculation | Separate hygiene score |
| Daily Spark | Correct answer creates one idempotent star record per player/day. Every fifth lifetime cohort Spark star creates a cosmetic milestone record. No competency-mark change | Star/cosmetic |
| Staff recognition | ON_TIME, PERFECT_DAY, COMEBACK, HELPING_HAND, INNOVATION, PROBLEM_SOLVER, INITIATIVE, DAILY_DISCOVERY, WEEKLY_QUEST, GOAT, TL_STAR, BEST_TL. Evidence/reason required; BEST_TL is CC-only. No fixed +N XP/trophy payout is specified by this action | Named award ledger |
| Optional research challenges | Staff PASS records the applicable Discovery/Weekly Quest/GOAT trophy category. This Weekly Quest is different from Question Quest scoring. A late submission is labelled EXPIRED but remains reviewable; current review code can still PASS it | Human-reviewed recognition |
| Task/review completion | Accepted work contributes evidence. Completing a card alone does not pass a CC gate, mint a key or automatically add core marks | Assessment prerequisite |
| Sprint key | All seven current independent CC gates and required current evidence/reviews/assessments must pass. CC explicitly accepts; prior keys are prerequisites for later releases | Progression |
| Core marks | Explicit CC results 0–100 per actual player; final results reconcile with approved criterion evidence. Corrections retain history and can stale affected documents/awards | Competency marks |
| Optional extensions | Accepted attributable work may earn a separately approved bonus within CC's configured cap. No universal bonus amount; core completion does not require optional work | Separate bonus |
| Personal optional help | CC explicitly grants passes and approves GUIDE/AI_PROMPT/MC_ONE_TO_ONE prices. Purchases debit that pass ledger; essential Help Desk help is free. Three passes are assumed by advanced-help eligibility, not automatically granted by kickoff code | Support currency |
| Small-team support | Three-player crews: 2 shared credits/day; four-player crews: 1/day; five-player crews: none of this fallback allowance. CC-approved support plan; no carry-forward. One/two-player exceptions need separate approval | Support, not marks |
| Earned guided AI help | From Sprint 4/Week 5: after exhausting three granted personal passes, one successful reviewed Weekly Quest OR three reviewed Daily Discoveries on distinct dates earns one credit per player/week. Spend in earning week or following week, oldest first, subject to approved resource guidance | Support credit |
| Sponsored coaching | From Sprint 4/Week 5; one unused donor pass is reserved, then consumed only after a completed approved intervention. Rejected/expired reservations must not become successful coaching charges | Support currency |
| Client interruption opportunities | From Week 3: normal weekly cap 3; cap 5 only when all actual member prior-core scores exist and their average is strictly above 82. Maximum 2 active/team; protected Client's Chair limits still apply. No automatic marks for accepting an interruption | Opportunity/cap |
| Reassessment | Maximum 3 player-requested formal reassessments across the game; CC audits do not consume a player's request. No self-review or stale-evidence appeal | Review allowance |
| Rule acknowledgement | Reminders every 2 working hours while unacknowledged. At an approved Week 3 consequence time, after a recorded explanation, CC can record one −1 ACCOUNTABILITY entry. This is not an automatic energy or trophy deduction | Audited accountability adjustment |
| Midpoint recovery | Uses the saved approved threshold/window; human-verified attempts and CC disposition where required. No universal hidden cutoff or automatic expulsion inferred | Support/progression |

### Late sprint work and review SLAs

Two working hours before a due target the synchronizer creates an expect-delay notice; pending reviews past their working-time SLA create review notices. Working-time targets are Understand/Design reviews 2 hours each, Build+Unit review 4 hours, final MC review 8 hours, cross-player handover 1 working hour, essential Help Desk first response 1 working hour (not resolution).

The scheduled PilotTask synchronizer does **not** automatically subtract a universal number of marks/trophies/energy for every overdue card. Starting a Ready card after its target can be blocked until a revised target is approved; this is distinct from discarding an existing working submission. Required prerequisites, current handovers, source proof and reviews remain mandatory. Normal rework is not by itself a fixed numerical fine. Approved manual energy adjustments and the separate legacy Task deadline policy must not be conflated.

Sources: [sprint actions, ledgers and synchronizer](../../lib/pilot-engine.js), [daily presentation](../../lib/scheduled-daily-flow.js), [small-team support](../../lib/scheduled-team-store.js), [authority/gates](../../lib/scheduled-execution-store.js).

## 5. Attendance, energy, lives and retained legacy policies

- Shared defaults: **5 lives, 3 energy**. Spending the third energy costs one life and refills energy to 3 while lives remain. Zero lives/energy opens recovery support; it does not automatically deactivate an account or delete progress.
- With a configured shift, grace, working dates and energy policy are pinned. Late charge is zero if disabled; otherwise **min(cap, base × 2^(consecutive late count −1))** when doubling is enabled, or min(cap, base) otherwise. Base/cap are CC-configured integers 1–3. On-time check-in resets the late streak; excused/absent/non-working exclusions follow the saved policy. Corrections reconcile prior charges rather than blindly charging again. This code is not categorically limited to Week 2 onward.
- Consequently the workbook's statement that Week 1 has no automatic energy deduction needs explicit reconciliation with enabled configured-shift energy policies that can be applied to flight check-in. Do not announce an unconditional Week 1 exemption while those settings can be active.
- Configured-shift code does not use the legacy on-time XP/trophy award. Older non-shift/non-flight attendance can instead grant base 1 via ordinary award() = **3 XP +2 trophies**, or deduct one energy for lateness. The Day 1 +1 operational trophy is a different rule.
- Legacy Task (not PilotTask) deadline reconciliation deducts one energy once when an assigned due task lacks a report strictly before dueAt. It preserves the deadline/event key and skips membership-paused work. Do not state that this automatically applies to every scheduled sprint card.
- The retained ordinary account award helper multiplies base by 3 XP/2 trophies, with daily caps 150 XP/50 trophies. Legacy approved tasks/modules use their assigned base amounts; confirmed manual rule breaches cost one energy; special overrides/perks require their existing distinct approvals. These caps/conversions are not universal rules for Quest points, Week 1 programme ledgers or sprint award categories. Conduct trophy deduction rules are currently empty.
- Scheduled sprint clean-day recovery adds **1 energy**, capped at 3, after three unused verified 10/10 clean working days and no intervening relevant energy loss, if not already in rescue. Explicit CC recovery can restore an approved 1–5 lives and energy 3 under the approved energy policy. Retained legacy journal/on-time streak recovery instead has its own three-day life-restoration logic. Do not combine both into an unexplained promise of +1 life for every scheduled three-day streak.
- Normal mission starts, saving, wrong answers and ordinary help are free. The retained completion-flight retry path can spend 1 energy and has versioned retry rewards. Completion flight has its own 1/2/3-star rewards (15/25/30 trophies; XP scales by saved flight-level policy). Academy has its own ten-level payouts and retry versions. These are outside the fixed six-week reward table and must be labelled by programme, not copied into scheduled Day 1.

Sources: [shift policy](../../lib/attendance-shift-rules.js), [attendance energy](../../lib/attendance-energy.js), [session attendance branches](../../lib/attendance-session.js), [shared energy](../../lib/rules.js), [legacy awards/settlement](../../lib/engine.js), [legacy reward caps](../../lib/rewards.js), [ordinary API awards](../../app/api/%5B...path%5D/route.js), [mission recovery](../../lib/mission-energy.js), [flight payouts](../../lib/week-one-level-rules.js), [Academy payouts](../../lib/academy-rewards.js).

## 6. Week 6 final recognition

Final core marks remain separate from bonuses and honour allocation. The frozen 20 categories are 13 criterion honours, Corporate Communication Excellence, Application Knowledge Excellence, four team awards (Delivery Champions, Quality Guardians, One-Team Award, Client Champions), and overall CODEWILD GOAT. Default maximum is one criterion honour/player; special/GOAT combinations are permitted. Evidence-backed overrides retain reasons and actual scores.

The voluntary, separately booked Administrator's Chair has **0–5 bonus points**, one per evidenced criterion A–E, after its permitted independent witness/CC verification. It requires an isolated branch/staging target and rollback evidence; absence of this optional bonus must not block core completion. Optional advanced-extension bonuses use a separately approved cap, not a made-up fixed value. Private passports/certificates require their actual source-bound reviews, accepted core/final-demo evidence and CC issuance, not merely a total of attendance trophies.

Sources: [frozen final awards](../../lib/pilot-part-b.json), [Administrator's Chair criteria](../../lib/part-b-final.js), [final actions/issuance](../../lib/pilot-engine.js).

## 7. Is this properly explained in the game?

The following table records the presentation findings before the shared guide was added. Fixed presentation issues are addressed by the guide described below; configuration and behavioural findings remain open.

| Area | Original UI | Finding at audit |
| --- | --- | --- |
| Day 1 | Rewards /20, acknowledgement timing, agenda +4 hint, verification status, expiry/extension message and historical ledger | One upfront table is missing; explicitly state SOD has no current bonus and distinguish historical SOD versions |
| Week 1 | Trophy ledger and 140 maximum; published result components and approved rules cards | Explain each daily eligibility/deadline and professionalism deductions before play; confirm quiz-expiry/reflection reward intent |
| Sprint daily records | Explicit SOD/EOD/journal buttons, purposes/history, attendance-note distinction | Show direct reward = none and EOD's separate hygiene role; avoid implying every daily note adds marks |
| Attendance | Shift/grace/base/cap, charged energy and late streak | Explain doubling when enabled, preview the next actual charge, and separate check-in trophy cutoff from attendance grace and professional punctuality |
| Sprint rewards | Generic ledger, Spark/star counts, support balances and staff controls | Replace opaque codes with plain explanations; clarify a named award versus a numerical account payout and policy/version/source |
| Penalties | Notices, staff energy proposal/independent CC decision, recovery UI | Distinguish warning, lost reward eligibility, accountability adjustment, energy debit, review hold and late-save rejection |
| Generic 19-rule admin panel | Displays a blanket −1 energy beside each general rule | Label scope/authority and do not imply automatic −1 for every scheduled event; custom shift and sprint policies can differ |
| Named trophies | Staff can record allowed category/evidence/reason | No fixed numeric payout or automatic category-specific proof checks are encoded by the trophy action. If numeric awards are intended, eligibility/value/credit destination require an explicit policy first |
| Help | Essential/optional distinction, grant/purchase/earned-credit controls | Ensure the promised initial three passes are explicitly granted and prices published; kickoff does not automatically grant them |
| Quest | Point schedule, two-slot state, privacy/results and Small-Crew no-extra-reward guidance | Keep it visibly separate from optional Weekly research Quest trophies/help credits |
| End-to-end rules | Approved rule text can be published by staff | No single complete Week 1–6 player-facing matrix of action → eligibility → deadline → reward/consequence → reviewer/appeal → saved version |

### Implemented locally

The shared [ProgrammeRewardsGuide](../../components/ProgrammeRewardsGuide.js) uses explicit section buttons for Day 1, Days 2–5, Weeks 2–6, Question Quest, Attendance and penalties, and Final awards. Foundation access is in player Game Rules and Challenges & Rewards, and the CC/MC rules areas. Scheduled sprint access is in Rewards → Rewards and penalties. The general rule panel now explains that its generic rules do not create an automatic −1 charge for every scheduled missing SOD or late warning.

Day 1 shows the player's saved reward version, start and cutoffs; staff reference uses the released pack and identifies that pinned packs can differ. Missing configuration is labelled, without inventing a policy. Configured attendance doubling is explained separately from trophy eligibility. Completion and Academy retain their own policy routes. No private baseline criteria are rendered and the guide contains no score-changing controls.

### Remaining configuration / policy decisions

1. Reconcile the workbook's Week 1 no-automatic-energy statement with any enabled configured-shift late charges. Existing configured charges have not been disabled or changed.
2. Confirm whether the 4 quiz trophies should continue on expiry finalization, and whether the 3 reflection trophies need an explicit deadline. The guide describes current behaviour.
3. Confirm whether late optional research challenges should remain eligible for staff PASS recognition. Current late evidence is marked EXPIRED but can be reviewed.
4. Ensure CC explicitly grants the intended initial three personal Help Passes and publishes purchase prices. No automatic kickoff grant was added.
5. Named sprint award categories have no fixed numeric payout or automatic category-specific evidence validation. Any intended numeric payout needs an approved amount, eligibility and destination before implementation.
6. Real cohort shifts, cutoffs, grants, configured bonus caps and hosted acceptance require later environment/access verification. External checks remain blocked.

No new payout was invented, no historical policy or record was rewritten, no private marking instructions were published, and no warning was converted into a fine.

### Verification

- 23 focused tests passed: version-aware guide, scheduled daily UI, Day 1 rules and Week 1 rules. Evidence: [final test log](../../artifacts/reward-penalty-guide/regressions-final.tap).
- Production build passed: [build log](../../artifacts/reward-penalty-guide/build-final.log), [identity](../../artifacts/reward-penalty-guide/final/verified-build.json).
- 31 browser checks passed on that build across player, MC and CC, using a disposable fixture and fresh profile. All guide sections were navigated, private instructions remained hidden, protected assignments/marks/progress/deadlines/history were unchanged, and zero external service attempts were recorded. Evidence: [browser result](../../artifacts/reward-penalty-guide/browser-final/result.json).
- Player Day 1 and Days 2–5 screenshots were visually inspected. This is local verification, not production deployment, physical-device or hosted human acceptance.

UI sources: [Day 1](../../components/DayOneFeatures.js), [Week 1](../../components/WeekOneLearner.js), [scheduled daily work](../../components/ScheduledDailyWork.js), [attendance prompt](../../components/AttendancePrompt.js), [sprint workspace](../../components/PilotWorkspace.js), [Quest results](../../components/QuestionQuestResults.js), [general rule panel](../../components/Views.js).
