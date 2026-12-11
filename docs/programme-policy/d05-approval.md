# D05 approval: retain the existing 33-mark rubric

Approved on 11 December 2026 by the user's explicit instruction:

> Approve D05 by retaining the current 33-mark rubric as the replacement. Preserve existing assignments, marks and history. Keep external checks blocked.

**D05 is APPROVED and resolved.** This approval adopts the existing rubric as the authoritative replacement for the unresolved 33/34 source discrepancy. Obtaining the original §03 document is no longer a prerequisite for this approved disposition. A later source document does not automatically override this decision.

| Criterion | Maximum |
| --- | ---: |
| Problem framing | 6 |
| Investigation & reasoning | 7 |
| Experimentation & verification | 7 |
| Requirements communication | 8 |
| Initiative & adaptability | 5 |
| **Total** | **33** |

Retain `wild6-day1-v2-33` and the current scoring calculation, validation, private CC marking workflow and rounding behaviour. Since the approved replacement is identical to the existing implementation, no application scoring change, new rubric identifier, cohort migration or live-data write is required.

Existing released packs, questions, assignments, submissions, saved rubric versions, marks, accepted results, progress, deadlines, extensions and audit history remain authoritative and unchanged. Do not add a 34th mark, scale by 34/33 or normalize old results to 100. This decision introduces no new pass threshold, removal/deactivation rule, Quest-entry minimum mark or change to completion/academy scoring policies.

Fresh rehearsal metadata uses the [current machine-readable decision](decision-status.json). Earlier result files and approval quotes that recorded D05 as pending are historical evidence, not current blockers; they are retained. The [policy specification](policy-specification.md#decision-register) and phased plan carry the current disposition.

External checks remain **BLOCKED**. Phase 19 latency and Phase 20's outstanding continuous/hosted/human acceptance are independent of D05 and remain open. Approval is not deployment or release to a real cohort.

## Verification

The [local verification evidence](../../artifacts/d05-approval/verification.json) records **12 passed, 0 failed, 0 skipped** across existing Day 1 scoring, scheduled-baseline preservation and state-read freshness tests. They ran against an owned disposable MongoDB replica with provider credentials omitted and external transport guarded; zero external attempts occurred. No live records were read or written.

The approved criteria and version exactly match the application's existing frozen rubric. The application fingerprint and production build are unchanged from Phase 20. Fresh check metadata reports D05 approved; earlier evidence retains its original decision state. Script syntax checks also passed. No new marking logic, regrading or migration was introduced.
