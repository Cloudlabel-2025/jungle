import { pilotFixture as createPilot } from "./pilot-fixture.mjs";
import { models } from "../lib/db.js";
import { localParts } from "../lib/day-one-rules.js";
export { sprintConfig } from "./pilot-fixture.mjs";

// Curriculum tests exercise already clocked-in players. Attendance rejection
// and real clock-in/out are tested separately in phase-two-attendance.test.mjs.
export async function pilotFixture(...args) {
  const fixture = await createPilot(...args);
  const now = new Date(), day = localParts(now, "Asia/Kolkata").day;
  await models.Cohort.updateOne({ _id: fixture.cohortId }, { $set: {
    workingCalendar: { timeZone: "Asia/Kolkata", weekdays: [0,1,2,3,4,5,6] },
    attendanceHours: { startTime: "00:00", endTime: "23:59" },
  } });
  await models.Attendance.insertMany(fixture.gamers.map((p) => ({
    _id: `academy-attendance:${p._id}`, userId: p._id, cohortId: fixture.cohortId,
    day, clockAt: new Date(+now - 60000), sessionState: "ACTIVE",
    cutoffAt: new Date(+now + 3600000),
  })));
  return fixture;
}
