# Programme requirements and policy baseline

Reward and penalty review: the [Day 1–Week 6 audit](reward-penalty-audit.md) records every reward category, late-work consequence, remaining policy ambiguity and the locally verified in-game guide. Scoring and saved records are unchanged.

Latest execution: see the [local completion report](local-completion.md) for the 25/50-user gate passes, remaining 100-user latency finding, final-build browser/HTTP verification and continuous service-rehearsal status. External checks remain blocked; all D01–D13 decisions, including D05's retained 33-mark rubric, are approved.

Recorded: 11 December 2026. Scope: the six-week CC/MC runbook, Question Quest handover, and the local application checkout.

Current decision update: **D05 is approved**, retaining the existing 33-mark rubric as the authoritative replacement. All D01–D13 decisions are approved within their stated scope. See the [D05 approval](d05-approval.md). Earlier reports and quoted instructions retain their historical Pending status; they do not override this later approval. External checks remain **Blocked**.

## Status

| Phase | Deliverable | Status |
| --- | --- | --- |
| 1 | [Requirements audit](requirements-audit.md) | Read-only source comparison completed; deployment/UAT not certified |
| 2 | Policy recommendations | Captured in the specification; recommendations remain proposed unless explicitly approved |
| 3 | [Policy specification and decision register](policy-specification.md) | v1.0; D01–D13 approved; D05 resolved by retaining the existing 33-mark rubric |
| 4 | [Programme-aware app routing](phase-four.md) | Implemented locally; verification evidence recorded in the handover; not deployed |
| 5 | [Scheduled CC/MC authority](phase-five.md) | Implemented locally; validation recorded in the handover; not deployed |
| 6 | [Scheduled baseline timing, selection and privacy](phase-six.md) | Implemented locally; D05 now approved at existing 33 marks; no scoring/data migration; not deployed |
| 7 | [Scheduled formation, TL and preview/activation](phase-seven.md) | Implemented locally; verification in the handover; not deployed |
| 8 | [Daily work, help, attendance, energy and recovery](phase-eight.md) | Implemented locally; verification in the handover; not deployed |
| 9 | [Sprint execution, reviews, appeals and independent gates](phase-nine.md) | Implemented locally; verification in the handover; not deployed |
| 10–11 | [Frozen source handoffs and final assessment](phase-ten-eleven.md) | Implemented locally; verification in the handover; not deployed |
| 12 | [Native Question Quest integration design](phase-twelve.md) | Native design recorded after source kit confirmed unavailable; application implementation follows in Phases 13–15; original kit tests unverified |
| 13 | [Native private Question Quest](phase-thirteen.md) | Implemented locally under approved D06/D12; not deployed or released to real cohorts |
| 14 | [Question Quest wall, standings and finalized corrections](phase-fourteen.md) | Implemented locally under approved D09/D13; not deployed or released to real cohorts |
| 15 | [Group discussion and restricted lecturer access](phase-fifteen.md) | Implemented locally under approved D10; verification recorded separately; not deployed |
| 16 | [Mobile access and authenticated updates](phase-sixteen.md) | Implemented locally; emulated browser checks recorded; physical-device/staging acceptance remains; not deployed |
| 17 | [External-service inspection and activation gaps](phase-seventeen.md) | Read-only inspection completed; applicable provider activation and hosted acceptance remain outstanding |
| 18 | [Separate UAT tracker and isolated retests](phase-eighteen.md) | Tracking copy and 19 isolated checks completed; hosted/human UAT open; external checks Blocked; original D05 Pending evidence retained as historical |
| 19 | [Local isolation, restore and performance](phase-nineteen.md) | 19A/19B local checks passed; 19C recorded a 50-user latency finding and stopped before 100; hosted/provider acceptance outstanding |
| 19 follow-up | [Message/state profiling and tuning](phase-nineteen-tuning.md) | Local writes/bandwidth improved; 25/50-user retests, 118 HTTP and 39 browser checks passed functionally; state latency remains unresolved; external acceptance blocked |
| 19 state follow-up | [State-read profiling and tuning](state-read-tuning.md) | State p95 improved to 3.49/5.92 seconds at 25/50 users; final local diagnostic limits and identity/preservation checks passed; 118 HTTP/39 browser checks passed; larger-load/hosted acceptance outstanding |
| 19 readiness follow-up | [Realistic fixtures, repeats and queued revocation](local-readiness-checks.md) | Queued revocation passed after JSON-error handling fix; two runs each at 25/50 users preserved history but exceeded state latency limits; 100 users not attempted; external checks blocked |
| 19 populated-state tuning | [Project, support and history read tuning](populated-state-tuning.md) | Batched scoped reads and serialized identical settlement scopes; state p95 improved to 5.93/7.01 seconds at 25 users and 11.55/10.22 at 50; preservation/privacy checks passed; 100 blocked by latency |
| 20 | [Local end-to-end rehearsals](phase-twenty.md) | Started: 103 active local tests, 20 onboarding-to-Quest HTTP checks, 118 tenant HTTP checks and 39 emulated browser checks passed; explicit fixture checkpoints remain; full six-week/hosted/human acceptance open |

The user authorized documenting Phases 1–3 and local application implementation of Phases 4–11 within their approved decisions, with D05 deferred. Phase 12 was subsequently requested conditionally; after the source kit could not be found, the user confirmed it was unavailable and asked to manage without it. The native replacement design is recorded separately; this does not settle other outstanding policy choices or authorize production rollout. Do not interpret this document as a live migration, cohort release or marks correction.

Phase 13 was authorized on 11 December 2026: “Approve D06 and D12 as recommended and start implementing Phase 13 in the app. Preserve existing policies, assignments, progress, deadlines and history. Keep D05 pending.” D10/D13 remain pending; this approval does not release Quest to a real cohort or authorize deployment.

Phase 14 was authorized on 11 December 2026: “Approve D13 as recommended and start implementing Phase 14. Preserve existing policies, assignments, progress, deadlines and history. Keep D05 pending.” D13 is now approved; D05 and D10 remain pending. This authorizes local implementation, not deployment, live cohort release or migration.

Phase 15 was authorized on 11 December 2026: "Approve D10 as recommended and start implementing Phase 15. Preserve existing policies, assignments, progress, deadlines and history. Keep D05 pending." D10 is now approved. D05 remains pending original rubric evidence; no live account creation, group grant, cohort release or deployment is implied by local implementation.

Phase 16 was authorized on 11 December 2026: "Start implementing Phase 16 for mobile/device checks and update transport. Preserve existing policies, assignments, progress, deadlines and history. Keep D05 pending." Local implementation preserves existing policy and data contracts. D05 remains pending; no production rollout is implied.

## Reading order

Phase 17 inspection was authorized on 11 December 2026. Application/registry and four active tenant database reads, public health and SMTP/TLS were verified; missing credentials, console access and provider acceptance are recorded in the handover. No live delivery, processing, deployment or policy/data change was performed. D05 remains pending.

1. Read the audit for the difference between a documented requirement, existing implementation, and missing acceptance evidence.
2. Read the specification and resolve the decision IDs relevant to the proposed change.
3. Use the implementation plan for scope, dependencies, and completion evidence.

CC, MC, and player remain the core learning-platform roles. Existing platform administration remains separate. TL is a temporary player responsibility. Approved D10 provides restricted lecturer discussion identities, without learner enrolment or MC privileges.

## Source snapshots

| Source | Location/reference | SHA-256 |
| --- | --- | --- |
| CC/MC runbook | [Original SharePoint workbook](https://cloudheardcpl-my.sharepoint.com/:x:/g/personal/vidhya_cloudheard_org/IQDttq9hVOotTrRAYeJ3jXGLAYER_w2C1K5P_Ed2CfGC9wc); analyzed local copy: `tmp/CODEWILD_MC_CC_6_Week_Daily_UAT_Runbook.xlsx` | `D88E2653567B02E9F134231CE211900C6ABFF40462BE587833A509492810D9A8` |
| Question Quest handover | User-supplied `CODEWILD_Question_Quest_Karun_Handover_README.md`, decisions through 10 December 2026; read from the user's Downloads folder | `0E811B4ACA190515C36B14F4859B986C5F67D41724E3B16623ABAF8EB300C329` |
| Application | Commit `28a971165fa95a41cc6b9a42a1e76ba10f4fd176`, including pre-existing local changes at audit time | Not a deployed-build attestation |

The source copies are not embedded here. The workbook's SOURCES sheet names additional original handovers; their authority is reported by that sheet, not independently established by inspecting those original files. In particular, the original Day 1 rubric has not been supplied for reconciliation.

## Approval history

| Date | Decision | Explicit user instruction |
| --- | --- | --- |
| 11 December 2026 | D09 approved; D05 pending | “Approve D09 as recommended. Keep D05 pending until we have the original rubric.” |
| 11 December 2026 | D01 approved; Phase 4 authorized | “Approve D01 and start implementing Phase 4. Inspect the existing cohort configurations first, preserve their progress and assignments, and keep D05 pending.” |
| 11 December 2026 | D02 approved; Phase 5 authorized | “Approve D02 as recommended and start implementing Phase 5 for scheduled six-week cohorts. Preserve existing completion/academy authority, progress and assignments.” |
| 11 December 2026 | D03/D04 approved; Phase 6 authorised; D05 pending | “Approve D03 and D04 as recommended and start implementing Phase 6 for new scheduled six-week baselines. Preserve existing deadlines, assigned questions, results and completion/academy policies. Keep D05 pending.” |
| 11 December 2026 | D07/D08/D11 approved; Phase 7 authorised; D05 pending | “Approve D07, D08 and D11 as recommended and start implementing Phase 7 for scheduled six-week cohorts. Preserve existing completion/academy policies, rosters, progress, deadlines and history. Keep D05 pending.” |

Phase 8 application implementation was separately authorized on 11 December 2026: “Implement phase 8”. Existing preservation constraints and pending decisions remain in effect.

Phase 9 application implementation was authorized on 11 December 2026: “Go for it”, following the explanation of frozen manifests, dependencies, reviews/appeals, CLs and seven independent CC gates. Existing preservation constraints and pending decisions remain in effect.

No other decision is marked approved by inference. Preserve existing accounts, versions, assignments, source, submissions, deadlines, assessments, rewards, and audit history when later implementing approved changes.

Phases 10–11 application implementation was authorized together on 11 December 2026: “Go ahead and implement Phases 10–11 together. Preserve existing policies, assignments, progress, deadlines and history. Keep D05 pending. First plan how u r gonna implement and start implementing”. The implementation plan was explained before code changes; existing preservation constraints and pending decisions remain in effect.
