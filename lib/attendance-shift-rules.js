import { localParts } from "./day-one-rules.js";
import { scheduleInstant } from "./day-one-setup.js";
import { calendarDay, validCalendarDate } from "./working-calendar-rules.js";
export const attendanceDate = (day, offset) =>
  new Date(Date.parse(day + "T12:00:00Z") + offset * 86400000)
    .toISOString()
    .slice(0, 10);
const fail = (message) => {
  throw Object.assign(Error(message), { status: 400 });
};
export function validateShift(input) {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (
    !input ||
    typeof input !== "object" ||
    Object.keys(input).some(
      (k) =>
        ![
          "name",
          "startTime",
          "endTime",
          "earlyMinutes",
          "graceMinutes",
          "autoOutMinutes",
          "weekdays",
          "energy",
        ].includes(k),
    )
  )
    fail("Provide only shift settings.");
  if (
    typeof input.name !== "string" ||
    !input.name.trim() ||
    input.name.length > 100 ||
    !time.test(input.startTime) ||
    !time.test(input.endTime) ||
    input.startTime === input.endTime
  )
    fail("Enter a shift name and different valid start/end times.");
  for (const key of ["earlyMinutes", "graceMinutes", "autoOutMinutes"])
    if (!Number.isInteger(input[key]) || input[key] < 0 || input[key] > 720)
      fail("Shift thresholds must be whole minutes between 0 and 720.");
  if (
    !Array.isArray(input.weekdays) ||
    !input.weekdays.length ||
    input.weekdays.length > 7 ||
    new Set(input.weekdays).size !== input.weekdays.length ||
    input.weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)
  )
    fail("Choose valid working days.");
  const e = input.energy;
  if (
    !e ||
    Object.keys(e).some(
      (k) => !["enabled", "base", "doubleConsecutive", "cap"].includes(k),
    ) ||
    typeof e.enabled !== "boolean" ||
    typeof e.doubleConsecutive !== "boolean" ||
    !Number.isInteger(e.base) ||
    e.base < 1 ||
    e.base > 3 ||
    !Number.isInteger(e.cap) ||
    e.cap < e.base ||
    e.cap > 3
  )
    fail("Energy loss and its daily cap must be between 1 and 3.");
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const duration = (mins(input.endTime) - mins(input.startTime) + 1440) % 1440;
  if (
    input.graceMinutes >= duration ||
    duration + input.autoOutMinutes + input.earlyMinutes > 1440
  )
    fail(
      "Grace must fit inside the shift; the early/auto-out windows cannot overlap the next daily shift.",
    );
}
export function resolveShift(cohort, user, day) {
  const matches = (cohort?.attendanceSetup?.entries || []).filter(
    (e) =>
      e.effectiveDay <= day &&
      (e.targetType === "COHORT" ||
        (e.targetType === "TEAM" && e.targetId === user?.teamId) ||
        (e.targetType === "PLAYER" && e.targetId === user?._id)),
  );
  const priority = { COHORT: 0, TEAM: 1, PLAYER: 2 };
  return (
    matches
      .sort(
        (a, b) =>
          priority[a.targetType] - priority[b.targetType] ||
          a.effectiveDay.localeCompare(b.effectiveDay) ||
          a.version - b.version,
      )
      .at(-1) || null
  );
}
export function shiftWorkingDay(cohort, snapshot, day) {
  return calendarDay(
    {
      ...cohort?.workingCalendar,
      ...(snapshot?.weekdays ? { weekdays: snapshot.weekdays } : {}),
    },
    day,
  );
}
export function shiftDayWindow(cohort, user, day) {
  const entry = resolveShift(cohort, user, day);
  if (!entry) return null;
  const zone = cohort?.workingCalendar?.timeZone || "Asia/Kolkata",
    shift = entry.shift;
  const startAt = new Date(scheduleInstant(day, shift.startTime, zone)),
    officialEndAt = new Date(
      scheduleInstant(
        shift.endTime <= shift.startTime ? attendanceDate(day, 1) : day,
        shift.endTime,
        zone,
      ),
    );
  return {
    ...shift,
    configured: true,
    policyId: entry.id,
    policyVersion: entry.version,
    day,
    timeZone: zone,
    startAt,
    officialEndAt,
    opensAt: new Date(+startAt - shift.earlyMinutes * 60000),
    lateAt: new Date(+startAt + shift.graceMinutes * 60000),
    cutoffAt: new Date(+officialEndAt + shift.autoOutMinutes * 60000),
    working: shiftWorkingDay(cohort, shift, day),
  };
}
export function configuredAttendanceWindow(cohort, user, now) {
  const day = localParts(
    now,
    cohort?.workingCalendar?.timeZone || "Asia/Kolkata",
  ).day;
  const today = shiftDayWindow(cohort, user, day),
    previous = shiftDayWindow(cohort, user, attendanceDate(day, -1));
  if (
    previous &&
    now >= previous.opensAt &&
    now < previous.cutoffAt &&
    (!today || now < today.opensAt)
  )
    return previous;
  return today;
}
export function pinnedShift(window) {
  const keys = [
    "name",
    "startTime",
    "endTime",
    "weekdays",
    "earlyMinutes",
    "graceMinutes",
    "autoOutMinutes",
    "energy",
    "policyId",
    "policyVersion",
    "day",
    "timeZone",
    "startAt",
    "officialEndAt",
    "opensAt",
    "lateAt",
    "cutoffAt",
    "working",
  ];
  return Object.fromEntries(keys.map((k) => [k, window[k]]));
}
export function lateEnergy(policy, streak) {
  return !policy?.enabled || !streak
    ? 0
    : Math.min(
        policy.cap,
        policy.base *
          (policy.doubleConsecutive ? 2 ** Math.min(streak - 1, 10) : 1),
      );
}
export { validCalendarDate };
