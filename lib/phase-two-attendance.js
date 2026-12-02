import { models } from "./db.js";
import { cohortOf, demand } from "./access-scope.js";
import { attendanceWindow } from "./attendance-hours.js";
import { calendarDay } from "./working-calendar-rules.js";

// Called inside the gameplay transaction. Clock-out takes the same user lock,
// so a concurrent submission cannot commit using an attendance row it replaced.
export async function requirePhaseTwoAttendance(user, session, now = new Date()) {
  if (user.role !== "GAMER") return;
  await models.User.updateOne(
    { _id: user._id }, { $inc: { effortLock: 1 } }, { session },
  );
  const cohortId = cohortOf(user);
  const cohort = await models.Cohort.findOneAndUpdate(
    { _id: cohortId }, { $inc: { calendarAttendanceLock: 1 } },
    { new: true, session },
  ).lean();
  demand(cohort, "Your cohort's attendance schedule is unavailable.", 409);
  const window = attendanceWindow(cohort, now, user);
  // Existing, explicitly started extra play and staff-issued UAT sessions keep
  // their own server expiry. They never create official attendance credit.
  if (await models.ExtraPlaySession.exists({
    userId: user._id, cohortId, state: "ACTIVE",
    startAt: { $lte: now }, plannedEndAt: { $gt: now },
    ...(window.configured ? { purpose: "UAT" } : {}),
  }).session(session)) return;
  const working = window.working || calendarDay(cohort.workingCalendar, window.day);
  demand(working.working, `${window.day} is ${working.label}. Check your working calendar before playing Phase 2.`, 409);
  const row = await models.Attendance.findOne({
    userId: user._id, cohortId, day: window.day, sessionState: "ACTIVE",
    clockAt: { $lte: now }, cutoffAt: { $gt: now },
  }).session(session).lean();
  demand(row, "Clock in before playing Phase 2. Your shift must be active to start, check or submit a level.", 409);
  demand(now >= new Date(row.scheduleSnapshot?.opensAt || window.opensAt || window.startAt), "Your Phase 2 shift has not opened yet.", 409);
}
