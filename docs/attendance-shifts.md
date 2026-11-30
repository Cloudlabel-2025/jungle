# Attendance shifts and clock corrections

Use the existing **Attendance** page: **Attendance register**, **Shifts & assignments**, and **Rules & history**. CC can publish cohort defaults and team/player assignments. MC with `game:write` can publish assignments only for their managed teams or players. Player assignments take precedence over team assignments, then the cohort default. The latest effective version within that scope wins; future versions do not apply early.

The shift behaviour follows HRMS2.0: named shift, scheduled start/end, early check-in window, late grace, auto clock-out buffer, weekdays, and effective date. An end earlier than the start means an overnight shift, owned by its start date. Calendar holidays and date overrides apply. Auto-out happens at end + buffer; only time within the official start/end counts toward attendance duration.

Publishing defaults to tomorrow. Today is allowed, with a reason. Existing punches retain their original schedule and energy policy. An optional extension only moves a still-active attendance cutoff later; it never shortens a window or rewrites its official start/end. Historical records retain pinned snapshots. Legacy Calendar cohort-hour editing is CC-only and also cannot shorten active attendance windows.

Rules & history shows assignment, schedule thresholds, energy rule, effective date, publisher and reason. Earlier Calendar changes remain visible. No migration, seed or production data reset is needed. Existing cohorts keep their legacy settings until a new applicable shift becomes effective. Energy loss is disabled in the new editor until staff explicitly enable it. No penalties are backfilled onto legacy records.

Late energy rules use a configurable base (1–3), optional doubling for consecutive late attended days, and a daily cap (up to 3). Example: base 1, doubling on, cap 3 gives 1 → 2 → 3. An on-time check-in resets the streak; days off and excused days are skipped. Absence classification remains separate from late energy. A daily decision is stored even when available energy is zero: later refills/repeated clock-ins never create debt or repeat that day's charge. Attendance energy never removes lives, adds rescue penalties or deducts gameplay rewards.

To correct a player's recorded times, choose **Correct**, enable **Correct recorded clock times**, enter both times for the selected date and provide a reason. MC can correct assigned players; CC can correct the cohort. The player must end an active session first. Times cannot be future times or overlap retained break events. Existing break intervals remain excluded from attendance duration. Overnight shift clock-out can be on the following day.

The automatic attendance result uses the corrected duration and the applicable full/half-day minimums. A separately selected manual attendance result takes precedence. Time corrections retain the previous times and session events in correction history, along with the updated values, editor and reason. Saved work and previously awarded XP and trophies are preserved.

Choose **Preview correction** first. It shows energy before/after and affected daily decisions, including downstream streak changes. **Apply correction** uses the preview fingerprint; concurrent clock, result or balance changes require a fresh preview. Refunds restore only charged energy and respect the capacity of 3; there is no stored debt or pending overflow refund. Daily decisions, adjustment events and Energy ledger entries are committed atomically with the correction.

Attendance with a configured shift is independent of game access. Automatic check-out does not close a mission, reset an attempt or alter answers, XP, trophies, earned stars, timers or authentication. Players open attendance manually from the header; there are no automatic attendance prompts interrupting gameplay. Unconfigured completion-based first-part games retain their existing unrestricted play behaviour.

Deploy the application changes to enable the controls in production. Do not run any migration or reset command for this feature.
