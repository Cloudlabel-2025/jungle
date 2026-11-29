# Level 5 research investigation

Level 4 and the Level 5 quiz retain their previous flows. Level 5 Part 1 now uses the player's actual research rather than predefined instructions or method questions.

The player captures at least two claims from a fresh AI conversation, collects actual source excerpts and URLs, and connects each source to a claim as supporting, challenging or unclear evidence. At the test bench the player chooses a connected claim/source pair, locks a prediction, opens the source or performs their own check, then records an observation. They resolve each claim as supported, challenged or unresolved and submit a finding with a comparison to their first research. The interface does not generate findings or pretend to run external experiments.

Unfinished captures, connections, station position and locked predictions save through the existing account draft protocol. Completed investigations become canonical readable fields under the existing activity keys. The full case payload remains in submission history, with readable rendering for players, CC and MC. Existing written submissions and earlier interactive decisions retain their validation and scoring compatibility; no live data migration or player reset is required.

Automatic stars check a complete connected evidence trail, a recorded prediction/observation, independent source domains, distinct claims/excerpts, personal finding/reflection length, the quiz and the original deadline rules. They do not certify source reliability, whether the player performed an external test, factual accuracy or the correctness of a verdict. Staff review remains available. Client success flags are ignored, invalid references and unsafe URLs are rejected, and report summaries are generated on the server from the canonical case data.

Research-board edits receive real three-way merge conflict protection. Practice navigation remains nonblocking; conflicting case changes are explicitly compared rather than silently overwritten. Submission flushes the latest whole case before transmitting, including any changes made after a previous draft summary was generated.

Validation includes the actual collect/connect/test/resolve event handlers, partial drafts and prediction locking, canonical submission/scoring, invalid references/URLs, old submission compatibility, concurrent tab conflicts, and isolated MongoDB save/submit/reward/staff-review workflows. Preview data is fictional; no live player records are edited.

## Level 5 submission latency and continuation

Level 5 submission now queues one atomic save-and-submit behind any already-running autosave. The request includes the acknowledged draft base, attempt generation, latest answers and research board. The server merges independent concurrent edits even when the numeric revision matches, checks restart/submission boundaries, derives the final research report from the merged case, and commits its submission, history and rewards together. Repeated clicks are blocked. Conflicts remain reviewable, and failures keep the editor data.

The response contains an own-attempt submission receipt without assessor references, quiz keys or unreleased assessment scores. The workspace applies it immediately after server confirmation and refreshes the larger dashboard in the background. Draft saves no longer recalculate reward ledgers, and a first mission submission that leaves Level 5 incomplete does not scan the whole cohort for closure. Final completion still performs the authoritative closure and reward checks.

The saved-mission screen offers Continue to Part 2 or Resume Part 2; if the quiz was done first, it offers the remaining research part instead. Selecting it opens that mission without starting a new timer. Completed missions do not offer unnecessary replay navigation.

Checks cover one mutation request without a preliminary save, queued autosaves, double-click protection, unsaved final evidence and quiz choices, restart/version conflicts, receipt privacy and ownership, and next-part navigation. The isolated database suite also exercises the 25-player Week 1 workflow. These checks establish the removed round trips and preserved behavior; production latency has not been measured in this change.

## Shared 30-minute levels and remaining server work

All new Level 1–5 attempts have a 30-minute total budget. Levels 2–5 pin the first mission's level start/deadline; opening the other mission inherits that deadline. Staff extensions remain authoritative and retrying the level creates a fresh shared clock. Existing attempts are never shortened; a legacy level can finish its remaining mission under a grandfathered clock until the level is retried. Level 1 keeps its existing late-work and on-time-star rules with a 30-minute deadline. Start screens and setup validation use the new limit without rewriting saved configurations or grading history.

Player draft saves now read the released settings within their own transaction and write only the owned attempt and audit event. They do not acquire the cohort release lock, upsert programme documents, advance programme/release revisions or rewrite reward ledgers. Attempt generation/version checks, concurrent-field merges and locked-programme checks still run. Authoritative submissions, staff controls, reward writes and cohort closure retain their transaction protection.

Within a completion-based player write, loaded own-attempt/level documents are reused by progress, evidence saving, ledger reconciliation and scoring instead of being queried again. Cohort closure reads materialised completion summaries and small legacy-completion metadata, loading quiz answers only for legacy fallback. It does not load every learner's full research answer history.

Database tests cover simultaneous draft writes with unchanged cohort revisions, the shared deadline across parts, restart/retry safety, legacy clocks, authorised extensions and legacy cohort/quiz closure. These changes reduce serialization, repeat queries and payload size; production latency still requires a post-deployment measurement.
