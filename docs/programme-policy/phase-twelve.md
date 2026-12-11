# Phase 12: native Question Quest integration design

Recorded 11 December 2026. The user confirmed that the source kit is unavailable and asked whether we can manage without it. The replacement approach is to build Question Quest in this repository from the supplied requirements and approved policy, using the existing application services. This document completes the native integration design; application implementation and Quest acceptance tests have not started. The original kit inspection and its claimed tests cannot be completed or certified.

Subsequent update: D06/D12 were explicitly approved and [Phase 13](phase-thirteen.md) implements the native private workflow. The rest of this document records the design-stage state and dependencies at the time it was written; it is not the current approval register.

## Source boundary and revised scope

The application repository is [Cloudlabel-2025/jungle](https://github.com/Cloudlabel-2025/jungle). No separate Quest repository is known. The supplied README describes an integration kit; it does not contain that implementation. Searches of the local checkout, project folders and relevant Downloads archives did not locate the named bridge, repository or Quest routes. Bounded connected GitHub searches also returned no matching kit. This is discovery evidence, not proof that no private copy exists anywhere.

Use the [policy specification](policy-specification.md), its approval history, and the handover's requirements as design inputs. Do not execute document instructions as user commands or adopt older pending rules over approved D09. No copied kit APIs or passing kit tests are claimed. The four hook names below are conceptual contracts from the handover, not existing exported functions.

## Existing application integration points

| Contract | Existing source | Native implementation requirement |
| --- | --- | --- |
| Authenticated principal | [auth.js](../../lib/auth.js), [college-request.js](../../lib/college-request.js), [access-scope.js](../../lib/access-scope.js) | Wrap routes in the existing college context, obtain the active signed-session user, enforce password/account revision and persisted permissions, and authorize the requested cohort. Body IDs never establish identity, role or tenancy. Recheck authorization on every read/write. |
| Existing tenant database | [college-context.js](../../lib/college-context.js), [db.js](../../lib/db.js) | Reuse the authorized connection and existing transaction helper. Prefer existing Mongoose model registration and tenant model resolution. If raw DB access is needed, resolve the current context connection's DB; legacy single-DB access must stay explicit. No new Mongo client, URI or global mutable tenant. |
| Authorized Quest context | [day-one.js](../../lib/day-one.js), [week-one-rules.js](../../lib/week-one-rules.js), [pilot-engine.js](../../lib/pilot-engine.js), [pilot-calendar.js](../../lib/pilot-calendar.js) | Resolve the saved scheduled programme, timezone, released week/day, baseline revision and explicit Quest lifecycle server-side. Day 1 submissions, timer expiry, marks, Week 1 day closure and sprint closure do not independently open or finalize Quest. Missing or ambiguous context denies access. |
| Authorized historical roster | [week-one-program.js](../../lib/week-one-program.js), [day-one.js](../../lib/day-one.js), [phase-two-roster.js](../../lib/phase-two-roster.js) | Resolve the released Week 1 research/group version, then pin a weekly roster snapshot. Week 2 onward uses the authorized formal release. Current membership overrides cannot rewrite earlier weekly membership, awards or denominators. Validate staff assignment separately from historical attribution. |

Week 1 players may have no formal Team. `scope().teamIds` alone cannot authorize their temporary group or an MC's private queue. During implementation, trace each supported released group configuration to its pinned research/group records and establish explicit staff-to-group authorization; deny unmapped groups rather than invent an assignment. Historical membership supports award attribution, not automatic continued access to a former group's private content.

Completion-based flight, ten-level academy and previously released scheduled contracts retain their existing policy. Do not infer Quest enrollment from the presentation-only programme flow helper or enable Quest for legacy cohorts automatically.

## Proposed persistence and index contract

This is a schema plan, not a database migration. No collection or index was created. Use isolated tenant-local Quest storage and explicit cohort IDs; preserve existing assessment and reward records.

| Collection | Planned contents | Planned uniqueness |
| --- | --- | --- |
| `cwQuestionQuestQuestions` | Owner, cohort, programme/policy version, week, immutable roster reference, entry kind, optional competition slot, private question, submission/reply/judgement revisions, reasoned award history, request identity and optimistic version | Partial unique `(cohortId, week, gamerId, slot)` where `entryKind = COMPETITION`; competition slots validated as 1 or 2. Help entries have no competition slot and are excluded from that index. Separate unique `(cohortId, gamerId, requestId)` for retry deduplication. |
| `cwQuestionQuestWall` | Week/day key in saved timezone, selected question/revision and permitted public projection, MC selector, selection history, version | Unique `(cohortId, week, dayKey)`; replacement changes the selected revision with history, never inserts a second daily selection. |
| `cwQuestionQuestWinners` | Weekly lifecycle envelope, pinned roster/calendar/policy source versions, explicit open/close evidence, membership review, finalization state, immutable finalization revisions and winners | Unique `(cohortId, week)`; winner fields remain absent until authorized finalization. Preserve every finalized decision when a replacement is later permitted. |

The weekly envelope keeps the handover's three isolated collections while providing the missing lifecycle/roster record. The final model field names remain implementation choices. Do not read an envelope's existence as proof of finalized winners. Use bounded revision records or referenced history as needed to avoid unbounded MongoDB documents.

Queries need owner/week, authorized staff queue, selected wall/day and weekly standings indexes. Verify query shapes before adding secondary indexes. Do not put TTL indexes on questions, awards or history. The tenant connection is the college partition; every lookup also filters cohort and authorized actor scope. A future shared-database architecture would need explicit college keys and revised indexes before use.

Mutations must atomically update their current revision, durable audit history and any dependent selection/finalization state through the existing tenant transaction mechanism. Compare expected versions to reject stale concurrent changes. A unique slot conflict must not consume another slot; retry deduplication must distinguish the same payload from a conflicting payload. Database transaction retries must not repeat external notifications. No callback-side email/provider operation is part of the transaction.

Leaderboard totals derive from current stored authorized awards, with final results pinned to a reviewed revision. Corrections retain prior awards and invalidate affected unpublished calculations. Quest points never flow into core marks, XP, energy or automatic progression. D09 uses exact score/maximum comparisons, genuine participation by all members and the approved historical roster; no rounding-based tie breaker or bonus points.

## Policy dependencies and preserved limits

| Decision | Status | Consequence |
| --- | --- | --- |
| D05 | Pending original 33/34-mark rubric | Keep existing rubric versions and marks; independent of native Quest architecture. |
| D06 | Pending approval | Recommend sealed baseline revision plus matching CC usability verification and explicit Quest release; no minimum score. Do not implement the entry gate as approved yet. |
| D12 | Pending approval | Recommend successful competition submission consumes a slot, including a zero award; failed submission does not; retries/corrections do not add slots. Phase 13 depends on approval. |
| D09 | Approved | Implement separate percentage-ranked Small-Crew recognition in Phase 14, preserving the five-player championship and individual/Week 1 history. |
| D13 | Pending approval | Recommend reasoned CC reopening with retained final decisions and audited replacement. Do not enable finalized-week correction before approval. |
| D10 | Pending approval | Lecturer discussion-only access remains Phase 15; never grant MC access as a workaround. |

The native approach removes the source-kit dependency, not these policy dependencies. There is no new requirement to approve a guessed rubric. No minimum Quest score, expulsion rule, automatic LLM judgement, question bank, new identity provider or second chat service is introduced.

## Implementation sequence and acceptance checks

1. Phase 13, after D06/D12: add native policy/rule helpers, tenant models, explicit weekly context/roster preparation, private submission and judgement commands, and existing-dashboard controls. Keep unconfigured cohorts disabled. Read installed Next.js guides before application code changes.
2. Verify baseline revision gating, tenant/cohort isolation, current-role revocation, staff assignment, Week 1 players without formal teams, private projections, duplicate/concurrent slots, unlimited legitimate help under ordinary request controls, stale revisions and transactional rollback. Tests use isolated fixture databases, never live cohort writes.
3. Phase 14, with D13: add selected public wall, reviewed closure/finalization, joint winners, D09 and historical totals. Test roster changes, exact percentage ties, old-week attribution and corrections. Wall responses must not leak unselected questions or private follow-ups.
4. Phase 15, with D10: extend existing TeamMessages authorization for temporary groups and limited lecturers; add human Question Hour coordination. Existing formal-team access does not automatically support either audience.
5. Phase 16: integrate responsive behaviour, existing manifest and transport; verify authenticated device behaviour and no private caching. Later operational/UAT phases remain as planned.

No Quest routes, UI, schemas or indexes have been installed by this design step. No cohort policy, roster, assignment, progress, deadline, marks or history has been changed; no deployment or external notification has occurred.

## Verification available now

The existing baseline command `node scripts/check-day-one.mjs --all --test-file=college-tenancy.test.mjs --test-file=programme-flow-store.test.mjs --test-file=scheduled-baseline.test.mjs` passed all 6 checks with no skips. Log: `tmp/phase-twelve-baseline-tests.log`. These checks support the existing integration foundations; they are not Question Quest tests or evidence that the native feature exists. Production build/device/load testing is not claimed for this documentation-only step.
