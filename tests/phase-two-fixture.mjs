import { models } from "../lib/db.js";
import { localParts } from "../lib/day-one-rules.js";

// Tests of project workflows need an explicitly active attendance fixture.
// Real clock-in/out and rejection paths remain covered by attendance tests.
export async function clockInPhaseTwoFixture(players, cohortId = "alpha") {
  const now = new Date(), day = localParts(now, "Asia/Kolkata").day;
  await models.Cohort.updateOne({ _id: cohortId }, { $set: {
    workingCalendar: { timeZone: "Asia/Kolkata", weekdays: [0, 1, 2, 3, 4, 5, 6] },
    attendanceHours: { startTime: "00:00", endTime: "23:59" },
  } });
  await models.Attendance.insertMany(players.map(player => ({
    _id: `project-attendance:${player._id}`, userId: player._id, cohortId,
    day, clockAt: new Date(+now - 60000), sessionState: "ACTIVE",
    cutoffAt: new Date(+now + 3600000),
  })));
}
