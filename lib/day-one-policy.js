import { FLIGHT_LEVEL_MINUTES, FLIGHT_TIMER_POLICY } from "./flight-timing.js";

export const SCHEDULED_BASELINE_POLICY = "scheduled-day1-90m-four-v1";
export const SCHEDULED_BASELINE_MINUTES = 90;
export const scheduledBaseline = config => config?.baselinePolicy === SCHEDULED_BASELINE_POLICY;

// A released pack or player record is a pinned policy, not a read-time default.
export const baselineMinutes = config =>
  config?.durationMinutes ?? (scheduledBaseline(config) ? SCHEDULED_BASELINE_MINUTES : FLIGHT_LEVEL_MINUTES);

export const baselineTimerPolicy = (config, completion = false) => scheduledBaseline(config)
  ? SCHEDULED_BASELINE_POLICY : completion ? FLIGHT_TIMER_POLICY : "day1-pinned-duration-v1";
