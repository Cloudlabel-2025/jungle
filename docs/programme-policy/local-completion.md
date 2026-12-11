# Remaining local work: execution and acceptance boundaries

Current result: local regression and browser/HTTP checks passed; continuous six-week service rehearsal **PASSED**. External checks remain **BLOCKED**. D05 is **APPROVED**, retaining the existing 33-mark rubric. No deployment, real cohort release, live-record connection/write, regrading or policy migration occurred.

## Performance and authorization

The measured admission experiment compared 4, 8 and 12 concurrent assemblies twice in different orders. Eight slots provide bounded parallelism without increasing the MongoDB pool. Every admitted request still rechecks its current session before assembling its own authorized data; no private snapshot or authorization cache was introduced. The eight-slot queued revocation probe passed account-version changes and deactivation, with private-safe 401s, healthy neighbour identities and unchanged protected history.

The two required repetitions at both 25 and 50 users passed the unchanged six-second state/mixed p95 gate, zero unexpected-response gate, memory gate and preservation comparisons. Only then was 100 attempted. It failed the latency gate; the gate was not relaxed and no larger load or deployed capacity is certified.

| Users | Repeat | State p95 ms | Mixed p95 ms | Result |
| --- | --- | ---: | ---: | --- |
| 25 | 1 | 3221 | 2289 | Pass |
| 25 | 2 | 3578 | 2477 | Pass |
| 50 | 1 | 5879 | 5048 | Pass |
| 50 | 2 | 5540 | 4477 | Pass |
| 100 | 1 | 11614 | 9467 | Latency finding |

These measurements use disposable realistic fixtures and the first rebuilt admission version. Each five-player team has two pinned projects, 50 tasks and retained project/message history; each player has journals, progress, support tickets/events and private Quest questions. They do not populate every scheduled-sprint/Academy branch or simulate browser/WebContainer CPU. The final build adds only the private-file 401 cache header; the state-admission code is unchanged. Final-build authorization, baseline, browser/HTTP and preservation regressions were run separately. Local fixture timings do not establish hosted capacity or an institutional SLA.

## Private documents and current-build regressions

The new route check found that anonymous private-file 401s omitted an explicit cache policy. They now carry **Cache-Control: private, no-store**, matching other private-file responses. Authorization and issuance policies are unchanged.

The selected current-build rehearsal groups total **103 passing Node checks**, zero failures and zero skips. The passing final-document retest supersedes earlier failed diagnostic runs, which are retained. Separately: **12** D05/baseline/freshness checks, **20** HTTP onboarding-to-Quest checks, **118** tenant HTTP checks across two colleges/three roles, **39** emulated-device checks and **17** document HTTP/browser checks passed. Counts overlap in coverage and are not combined into a unique acceptance total.

Issued passports/certificates were reached through the existing programme-rewards URL. The avatar dialog was dismissed before unobstructed pointer clicks. Native browser downloads matched the issued SHA-256 digests. Owners, assigned MC and CC could read their permitted documents; anonymous users, peers, unassigned MC and revoked owner sessions were denied. Browser fetches and file errors remained private/no-store. Issued evidence documents remained unchanged. Narrow/device screenshots were inspected; no physical-device sign-off is inferred.

## Continuous programme rehearsal

Status: **PASSED**. The extended fixture executes the same actual five-day foundation workflow, then MC-reviewed/CC-published formal teams, real SDLC task transitions, captured synthetic source, assigned reviews, current handovers, six Quest weeks, independent CC gates and five sprint dispositions. Source and human assessment observations are explicitly synthetic inputs; genuine student work and real GitHub/provider verification are not claimed.

The fresh uninterrupted service run passed: 25 foundation learners, 24 eligible learners continuing in five formal teams, 500 accepted source-checked task cards, five closed sprints and all six Quest weeks finalized. The remaining learner stayed in the pending recovery path; no result or eligibility was fabricated to advance them. One private passport/certificate pair was generated, MC-reviewed and CC-issued after the final sprint decisions. Assertions retained all original baseline assessments/deadlines, every assigned task deadline and each previously closed sprint document. This is one additional passing integration check, not 500 separately reported tests.

The resumed foundation diagnostic is a development aid and does not count as uninterrupted acceptance. Only the fresh run selected in the combined evidence may close the continuous service-rehearsal item. Previously segmented results and initial fixture failures remain historical evidence. Those failures included an implicit historical programme mode, an incomplete proposed sprint roster, duplicate fixture repository/user identifiers, and a rehearsal clock that scheduled future UAT sessions before current feature work. The fixture was corrected; application roster/calendar/authorization guards were retained. The complete human/browser classroom journey remains separate from service-level automation.

## Remaining acceptance

- Phase 16: physical Android/iOS/Safari and target installation/network acceptance.
- Phase 17: hosted identity/access, applicable recovery OAuth, scheduler/delivery configuration, approved contacts/repository participation, and conditional monitoring/recording verification; see [service access list](phase-seventeen.md).
- Phase 18: named CC/MC hosted UAT with current staging identity and evidence. Historical tracker entries do not become human passes from automated checks.
- Phase 19: the 100-user latency finding and deployed/provider capacity, backup/restore and retention acceptance. Local restoration evidence is retained separately.
- Phase 20: hosted/human end-to-end acceptance and authentic research/code observations; service rehearsal status is reported above.

All policy decisions D01–D13 are approved. Existing completion/academy policies, assignments, marks, progress, deadlines and history are retained. See [combined machine evidence](../../artifacts/local-completion/summary.json).
