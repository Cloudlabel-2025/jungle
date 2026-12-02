import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models, transaction } from "../lib/db.js";
import { pilotFixture } from "./pilot-fixture.mjs";
import { academyAction, academySnapshot } from "../lib/academy.js";
import { attendanceAction, attendanceSnapshot } from "../lib/attendance.js";
import { requirePhaseTwoAttendance } from "../lib/phase-two-attendance.js";
import { localParts } from "../lib/day-one-rules.js";
import { foundationFiles } from "../lib/academy-foundation-project.js";

test("Phase 2 enforces clock-in on direct writes, preserves drafts, and stops at clock-out and exact shift expiry", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async () => {
  const uri = new URL(process.env.TEST_MONGODB_URI);
  uri.pathname = `phase_two_attendance_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString();
  await connect();
  try {
    const { cc, gamers, teams } = await pilotFixture(1);
    const p = gamers[0], teamId = teams[0].id, now = new Date();
    const day = localParts(now, "Asia/Kolkata").day;
    await models.Cohort.updateOne({ _id: "alpha" }, { $set: {
      workingCalendar: { timeZone: "Asia/Kolkata", weekdays: [0,1,2,3,4,5,6] },
      attendanceSetup: { entries: [{ id: "strict", version: 1, targetType: "COHORT", effectiveDay: day,
        shift: { name: "Test shift", startTime: "00:00", endTime: "23:59", earlyMinutes: 0,
          graceMinutes: 1, autoOutMinutes: 0, weekdays: [0,1,2,3,4,5,6], energy: { enabled: false, base: 1, cap: 1, doubleConsecutive: false } } }] },
    } });
    const act = (actor, action, fields = {}) => academyAction(actor, { action, teamId, ...fields });
    const locked = (e) => e.status === 409 && /Clock in/.test(e.message);
    for (const action of ["ENROLL", "ENTER_LEVEL", "OPEN_LEVEL", "RUN_REPAIR", "SUBMIT", "RETRY_LEVEL"])
      await assert.rejects(act(p, action, { level: 1 }), locked);
    assert.equal(await models.AcademyEnrollment.countDocuments(), 0);
    await act(cc, "ENROLL");
    await act(cc, "OPEN_LEVEL", { level: 1 });
    const work = await models.AcademyWork.findOne({ userId: p._id }).lean();
    const draft = { workId: work._id, version: work.version, files: foundationFiles(work), evidence: { explanation: "This saved explanation must survive the end of my shift." } };
    await act(p, "SAVE_REPAIR", draft);
    assert.match((await models.AcademyWork.findById(work._id).lean()).evidence.explanation, /survive/);
    await attendanceAction(p, "clock-in", {}, now);
    assert.equal((await attendanceSnapshot(p, now)).gameplayUnrestricted, false);
    await act(p, "ENTER_LEVEL", { level: 1 });
    await assert.rejects(act(p, "ENTER_LEVEL", { level: 2 }), /previous level/);
    const row = await models.Attendance.findOne({ userId: p._id, day }).lean();
    const check = (when) => transaction((session) => requirePhaseTwoAttendance(p, session, when));
    await check(new Date(+row.cutoffAt - 1));
    await assert.rejects(check(new Date(row.cutoffAt)), locked);
    await assert.rejects(check(new Date(+row.cutoffAt + 86400000)), locked);
    await attendanceAction(p, "clock-out", {}, now);
    const before = JSON.stringify(await models.AcademyWork.findById(work._id).lean());
    for (const action of ["RUN_REPAIR", "SUBMIT", "RETRY_LEVEL"])
      await assert.rejects(act(p, action, { ...draft, level: 1 }), locked);
    assert.equal(JSON.stringify(await models.AcademyWork.findById(work._id).lean()), before);
    assert.ok((await academySnapshot(p)).works.length);
    await assert.rejects(attendanceAction(p, "continue", {}, new Date(row.cutoffAt)), /next scheduled shift/);
    assert.equal((await attendanceSnapshot(p, new Date(row.cutoffAt))).extraAvailable, false);
    // A player cannot use another account's active clock-in.
    await assert.rejects(transaction((session) => requirePhaseTwoAttendance(gamers[1], session, now)), locked);
    const extra = { _id: "old-extra", userId: gamers[1]._id, cohortId: "alpha", attendanceId: row._id,
      day, state: "ACTIVE", purpose: "EXTRA", startAt: now, plannedEndAt: new Date(+now + 60000) };
    await models.ExtraPlaySession.create(extra);
    await assert.rejects(transaction((session) => requirePhaseTwoAttendance(gamers[1], session, now)), locked);
    await models.ExtraPlaySession.updateOne({ _id: extra._id }, { $set: { purpose: "UAT" } });
    await transaction((session) => requirePhaseTwoAttendance(gamers[1], session, now));
    await assert.rejects(transaction((session) => requirePhaseTwoAttendance(gamers[1], session, extra.plannedEndAt)), locked);

    const at = (date, time) => new Date(`${date}T${time}:00+05:30`);
    const night = at("2026-11-16", "22:00"), next = at("2026-11-17", "02:00");
    await models.Cohort.updateOne({ _id: "alpha" }, { $set: {
      "attendanceSetup.entries.0.effectiveDay": "2026-11-16",
      "attendanceSetup.entries.0.shift.startTime": "22:00",
      "attendanceSetup.entries.0.shift.endTime": "06:00",
    } });
    const q = gamers[2], nightCheck = (when) => transaction((session) => requirePhaseTwoAttendance(q, session, when));
    await assert.rejects(attendanceAction(q, "clock-in", {}, new Date(+night - 1)), (e) => e.status === 409);
    await attendanceAction(q, "clock-in", {}, night);
    await nightCheck(next);
    await assert.rejects(nightCheck(at("2026-11-17", "06:00")), locked);
    await models.Cohort.updateOne({ _id: "alpha" }, { $set: { "workingCalendar.holidays": ["2026-11-16"] } });
    await assert.rejects(nightCheck(next), /Holiday/);
  } finally { await mongoose.disconnect(); }
});
