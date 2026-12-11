# Phase 16: mobile access and authenticated updates

Authorized on 11 December 2026: "Start implementing Phase 16 for mobile/device checks and update transport. Preserve existing policies, assignments, progress, deadlines and history. Keep D05 pending." Local implementation and verification only; no deployment, live cohort migration or policy change is authorized. D05 remains pending the original rubric.

## Changes

- Existing learning workspaces now accept an optional `question-quest` view that embeds the same Quest and group-discussion components. Dashboard/setup/Ask MC entry points remain. The focused view, existing messaging/Ask MC routes and the lecturer discussion workspace support portrait phones; the existing game's landscape requirement remains on its other screens.
- The existing branded manifest retains its name, icons, colours, standalone display and root entry point, with orientation `any` to support the focused/mobile views. No second manifest, native app, push provider, service worker or offline response cache was introduced.
- Standings tables have labeled keyboard-focusable horizontal scroll containers. Quest/discussion controls wrap, long text can break within the panel, inputs use mobile-readable sizing and touch controls have a 44-pixel minimum height. These styles are scoped to the new views/components.
- [Foreground update transport](../../lib/foreground-updates.js) serializes authenticated reads, bounds their duration, pauses/aborts when hidden or offline, and revalidates immediately on return, reconnect, focus and history restoration. Failed reads back off with a bounded retry interval. Browser timer receivers are explicitly bound; the browser verification exposed a binding error that was corrected and covered by a regression test.
- Quest now revalidates private queue access as well as public results every four seconds while foreground and online. This brings other-device replies/judgements and staff-scope changes into the current view. Already loaded question history is retained only for groups still authorized by the fresh response. Group metadata uses the same lifecycle with a ten-second interval; existing TeamMessages uses five seconds. A mutation in progress postpones competing background reads. No transport operation queues or replays a write.
- [Private live regions](../../components/PrivateLiveRegion.js) hide protected content synchronously before background/history suspension and keep it hidden until fresh authorized reads succeed. Transient offline/reconnect states retain unsent form text in memory without presenting cached coaching content as current. Loss of authority clears private view data; a reload action checks the current session/permissions again. The API continues using existing tenant/cohort and baseline gates with private/no-store responses.
- [Session privacy signalling](../../lib/session-privacy.js) clears mounted private views across tabs after successful logout, using an opaque session-ended message rather than profile or assessment data. College/player/lecturer sessions and platform/CMS sessions are signalled separately. Existing Arena, CMS and lecturer shells clear their rendered session data. Current message-draft and pending-send buffers are removed on explicit session end; ordinary saved assignments, code, messages and server progress are untouched.

## Verification approach

The unit/regression suite checks serialization, visibility/offline cancellation, immediate resume, bounded retry, stale-response suppression, authority rejection, timer binding and session end. Existing messaging UI/database, Quest, lecturer scope, baseline, tenancy, routing and snapshot-performance checks remain part of the regression batch. The production build verifies the added focused route and shared client components.

[Device verification script](../../scripts/check-quest-devices.mjs) uses two independent headless Chromium instances, fresh profiles, real HTTP fixture sign-ins and disposable MongoDB replica-set data. It checks portrait/landscape rendering, a narrow viewport, private-question isolation, MC-to-learner update timing, offline draft retention with no automatic post, private/no-store headers, absence of Cache Storage/service workers, lecturer revocation and cross-tab logout. [The local browser adapter](../../scripts/qa-chrome.mjs) uses the installed Chrome executable without touching the user's normal browser profile.

These are emulated browser clients, not physical Android/iOS/Safari devices. Foreground timing measured on the local fixture is evidence for that setup only. Physical-device testing, production-like network latency, classroom concurrency, install behaviour on target devices and named staging/human sign-off remain acceptance work in the later UAT/performance phases. Polling is not a guarantee of push delivery or 5,000 concurrent users.

## Local verification results

- Regression batch: **58 passed, 0 failed** across foreground transport, manifest, messaging, Quest, results, group discussion, tenancy, routing, baseline and snapshot-performance coverage (`tmp/phase-sixteen-regressions.log`).
- After the final discussion-label change, the targeted transport/manifest/messaging suite also passed **10 checks** (`tmp/phase-sixteen-final-ui.log`).
- Final `npm run build`: **passed** (`tmp/phase-sixteen-build.log`).
- Final browser run: **39 checks passed**. The two foreground clients rendered the MC judgement in **2,166 ms** and **1,739 ms**; cross-tab logout cleared private content in **443 ms**. Portrait/landscape and 320-pixel captures were inspected; narrow header fit and non-overlap are asserted. Offline drafts survived without automatic mutation replay, lecturer revocation removed access, back navigation did not restore logged-out private content, and fixture programme/team/baseline fingerprints were unchanged (`tmp/phase-sixteen-devices.log`).
- Reproduce the disposable browser verification with `node scripts/check-quest-devices.mjs` after `npm run build`. The script writes its current measurements to `.data/phase-sixteen-qa/result.json`, screenshots beside it, and uses no real learner records or normal browser profile. It checks update timing against a six-second local test ceiling; no product-wide latency commitment is inferred.
- Documentation links were checked locally. `git diff --check` passed (existing line-ending notices only).

## Preservation and next step

No assessment rubric, cohort policy, assignment, roster, result, deadline, earned balance or historical decision was migrated or reset. The live read-only inspection could not connect (`ECONNREFUSED`, `tmp/phase-sixteen-inspection.log`), so no successful live before/after fingerprint comparison is claimed. Test fixtures and browser profiles contain synthetic identities and are separate from live application data.

Phase 17 concerns verification/activation of required external services with concrete account/configuration scope. It does not follow automatically from this local implementation. D05 stays pending the authoritative 33/34-mark rubric.
