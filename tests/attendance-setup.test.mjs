import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import {
  validateShift,
  shiftDayWindow,
  configuredAttendanceWindow,
  pinnedShift,
} from "../lib/attendance-shift-rules.js";
import { planAttendanceEnergy } from "../lib/attendance-energy.js";
import {
  attendanceSetup,
  publishAttendanceShift,
} from "../lib/attendance-setup.js";
import {
  attendanceAction,
  attendanceSnapshot,
  syncAttendance,
} from "../lib/attendance.js";
import {
  attendanceRegister,
  correctAttendance,
} from "../lib/attendance-register.js";
import { requireWorkingDay } from "../lib/cohort-calendar.js";
const day = "2026-11-16",
  at = (time, date = day) => new Date(`${date}T${time}:00+05:30`);
const shift = {
  name: "Day shift",
  startTime: "09:00",
  endTime: "17:00",
  earlyMinutes: 30,
  graceMinutes: 15,
  autoOutMinutes: 15,
  weekdays: [1, 2, 3, 4, 5],
  energy: { enabled: true, base: 1, doubleConsecutive: true, cap: 3 },
};
const cohort = {
  _id: "alpha",
  workingCalendar: { timeZone: "Asia/Kolkata", weekdays: [1, 2, 3, 4, 5] },
  attendanceSetup: {
    entries: [
      {
        id: "policy",
        version: 1,
        targetType: "COHORT",
        effectiveDay: day,
        shift,
      },
    ],
  },
};
test("shift windows support early entry, grace, auto-out, overnight dates and assignment precedence", () => {
  validateShift(shift);
  const w = shiftDayWindow(cohort, { _id: "p" }, day);
  assert.equal(+w.opensAt, +at("08:30"));
  assert.equal(+w.lateAt, +at("09:15"));
  assert.equal(+w.cutoffAt, +at("17:15"));
  const night = {
    ...shift,
    name: "Night",
    startTime: "22:00",
    endTime: "06:00",
  };
  validateShift(night);
  const c = {
    ...cohort,
    attendanceSetup: {
      entries: [
        ...cohort.attendanceSetup.entries,
        {
          id: "team",
          version: 2,
          targetType: "TEAM",
          targetId: "t",
          effectiveDay: day,
          shift: night,
        },
      ],
    },
  };
  assert.equal(
    configuredAttendanceWindow(
      c,
      { _id: "p", teamId: "t" },
      at("02:00", "2026-11-17"),
    ).day,
    day,
  );
  assert.equal(
    +shiftDayWindow(c, { teamId: "t" }, day).officialEndAt,
    +at("06:00", "2026-11-17"),
  );
  assert.equal(shiftDayWindow(c, { teamId: "other" }, day).name, "Day shift");
  c.attendanceSetup.entries.push({
    id: "player",
    version: 3,
    targetType: "PLAYER",
    targetId: "p",
    effectiveDay: "2026-11-17",
    shift,
  });
  assert.equal(shiftDayWindow(c, { _id: "p", teamId: "t" }, day).name, "Night");
  assert.equal(
    shiftDayWindow(c, { _id: "p", teamId: "t" }, "2026-11-17").name,
    "Day shift",
  );
  assert.throws(() => validateShift({ ...shift, earlyMinutes: 1000 }));
  assert.throws(() =>
    validateShift({ ...shift, energy: { ...shift.energy, cap: 4 } }),
  );
});
test("attendance uses the shared life meter, stays idempotent and refunds only recorded charges", () => {
  const user = { _id: "p", hp: 5, energy: 3 },
    clocks = [16, 17, 18].map((d) => {
      const date = `2026-11-${d}`;
      return {
        _id: `c${d}`,
        day: date,
        clockAt: at("09:30", date),
        scheduleSnapshot: pinnedShift(shiftDayWindow(cohort, user, date)),
      };
    });
  const p = planAttendanceEnergy({
    user,
    cohort,
    clocks,
    results: [],
    decisions: [],
  });
  assert.deepEqual(
    p.steps.map((s) => s.desired),
    [1, 2, 3],
  );
  assert.deepEqual(
    p.steps.map((s) => s.change),
    [-1, -2, -3],
  );
  assert.equal(p.energyAfter, 3);
  assert.equal(p.livesAfter, 3);
  assert.equal(user.hp, 5);
  const decisions = p.steps.map((s) => ({ ...s, _id: s.id, revision: 1 }));
  assert.equal(
    planAttendanceEnergy({
      user: { ...user, hp: p.livesAfter, energy: p.energyAfter },
      cohort,
      clocks,
      results: [],
      decisions,
    }).steps.length,
    0,
  );
  const corrected = planAttendanceEnergy({
    user: { ...user, hp: p.livesAfter, energy: p.energyAfter },
    cohort,
    clocks,
    results: [{ day, override: "PRESENT" }],
    decisions,
  });
  assert.deepEqual(
    [...corrected.steps].sort((a,b)=>a.day.localeCompare(b.day)).map((s) => s.desired),
    [0, 1, 2],
  );
  assert.equal(corrected.energyAfter, 3);
  assert.equal(corrected.livesAfter, 4);
  const correctedDecisions = decisions.map(old => ({ ...old, ...corrected.steps.find(s => s.day === old.day) }));
  const correctedAgain = planAttendanceEnergy({ user: { ...user, hp: corrected.livesAfter, energy: corrected.energyAfter }, cohort, clocks,
    results: [{ day, override: "PRESENT" }, { day: "2026-11-17", override: "PRESENT" }], decisions: correctedDecisions });
  assert.equal(correctedAgain.livesAfter, 5);
  assert.equal(correctedAgain.energyAfter, 2, "successive corrections refund shared life boundaries without discarding paid units");
  const skipped = planAttendanceEnergy({
    user,
    cohort,
    clocks,
    results: [{ day: "2026-11-17", override: "EXCUSED" }],
    decisions: [],
  });
  assert.deepEqual(
    skipped.steps.map((s) => s.desired),
    [1, 0, 2],
  );
  assert.equal(skipped.livesAfter, 4);
  const lastLife = planAttendanceEnergy({ user: { ...user, hp: 1, energy: 1 }, cohort,
    clocks: clocks.slice(0, 1), results: [], decisions: [] });
  assert.equal(lastLife.livesAfter, 0);
  assert.equal(lastLife.energyAfter, 0);
  const undo = planAttendanceEnergy({ user: { ...user, hp: 0, energy: 0 }, cohort,
    clocks: clocks.slice(0, 1), results: [{ day, override: "PRESENT" }],
    decisions: lastLife.steps.map(s => ({ ...s, _id: s.id, revision: 1 })) });
  assert.equal(undo.livesAfter, 1);
  assert.equal(undo.energyAfter, 1);
});
test(
  "published shifts, scoped MC changes, daily energy, safe extension and correction previews preserve games",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `attendance_setup_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      for (const model of Object.values(models)) await model.init();
      await models.Cohort.create({
        _id: "alpha",
        name: "Crew",
        college: "Test",
        startDate: day,
        attendanceTrackingStartDay: day,
        workingCalendar: cohort.workingCalendar,
      });
      const [cc, mc, p, other] = await models.User.create(
        [
          ["cc", "CENTRE_COMMAND"],
          ["mc", "MISSION_COMMANDER"],
          ["p", "GAMER"],
          ["other", "GAMER"],
        ].map(([id, role]) => ({
          _id: id,
          name: id,
          email: `${id}@test.invalid`,
          role,
          cohortId: "alpha",
          teamId: id === "p" ? "t" : "other",
          hp: 5,
          energy: 3,
          xp: 100,
          attendanceTrackingStartDay: day,
        })),
      );
      await models.Team.create({
        _id: "t",
        name: "Team",
        code: "T",
        cohortId: "alpha",
        commanderId: "mc",
      });
      await models.WeekOneLevel.create({
        _id: "saved",
        userId: "p",
        cohortId: "alpha",
        day: 4,
        version: 7,
        data: {
          attemptId: "playing",
          deadline: at("23:00"),
          answers: { notes: "saved investigation" },
        },
      });
      const game = JSON.stringify(
        await models.WeekOneLevel.findById("saved").lean(),
      );
      const body = {
        shift,
        targetType: "COHORT",
        targetId: "alpha",
        effectiveDay: day,
        reason: "Approved daily college schedule",
        version: 0,
        extendActive: false,
      };
      await assert.rejects(
        publishAttendanceShift(mc, body, at("08:00")),
        (e) => e.status === 403,
      );
      await publishAttendanceShift(cc, body, at("08:00"));
      await assert.rejects(
        publishAttendanceShift(
          mc,
          { ...body, targetType: "PLAYER", targetId: "other", version: 1 },
          at("08:00"),
        ),
        (e) => e.status === 403,
      );
      assert.equal((await attendanceSetup(cc, at("08:00"))).entries.length, 1);
      await assert.rejects(
        attendanceAction(p, "clock-in", {}, at("08:29")),
        (e) => e.status === 409,
      );
      await attendanceAction(p, "clock-in", {}, at("09:30"));
      await attendanceAction(p, "clock-in", {}, at("09:31"));
      assert.equal((await models.User.findById("p").lean()).energy, 2);
      assert.equal(
        await models.AttendanceEnergyDecision.countDocuments({ userId: "p" }),
        1,
      );
      const pinned = await models.Attendance.findOne({
        userId: "p",
        day,
      }).lean();
      await publishAttendanceShift(
        cc,
        {
          ...body,
          version: 1,
          shift: { ...shift, endTime: "16:00" },
          extendActive: true,
        },
        at("12:00"),
      );
      assert.equal(
        +(await models.Attendance.findById(pinned._id).lean()).cutoffAt,
        +at("17:15"),
      );
      await publishAttendanceShift(
        cc,
        {
          ...body,
          version: 2,
          shift: { ...shift, endTime: "18:00" },
          extendActive: true,
        },
        at("12:01"),
      );
      let row = await models.Attendance.findById(pinned._id).lean();
      assert.equal(+row.cutoffAt, +at("18:15"));
      assert.equal(+row.officialEndAt, +at("17:00"));
      assert.deepEqual(row.scheduleSnapshot, pinned.scheduleSnapshot);
      await syncAttendance(at("18:15"), { userId: "p" });
      row = await models.Attendance.findById(pinned._id).lean();
      assert.equal(row.endDecision, "FINISHED");
      assert.equal(row.responseDeadline, undefined);
      assert.equal(
        (await requireWorkingDay(p, at("23:00"), null, true))
          .gameplayUnrestricted,
        true,
      );
      const snapshot = await attendanceSnapshot(p, at("23:00"));
      assert.equal(snapshot.gameplayUnrestricted, false);
      const register = await attendanceRegister(mc, day, at("19:00")),
        r = register.rows.find((r) => r.userId === "p");
      const correction = {
        userId: "p",
        day,
        status: "DEFAULT",
        reason: "Approved corrected first punch",
        version: r.version,
        clockVersion: r.clockVersion,
        clockTimes: { clockIn: "09:00", clockOut: "18:15" },
      };
      const before = JSON.stringify(
        await models.Attendance.findById(pinned._id).lean(),
      );
      const preview = await correctAttendance(
        mc,
        { ...correction, preview: true },
        at("19:00"),
      );
      assert.equal(preview.energy.energyAfter, 3);
      assert.equal(
        JSON.stringify(await models.Attendance.findById(pinned._id).lean()),
        before,
      );
      assert.equal(await models.AttendanceCorrection.countDocuments(), 0);
      await assert.rejects(
        correctAttendance(
          mc,
          { ...correction, energyPreviewToken: "stale" },
          at("19:00"),
        ),
        (e) => e.status === 409,
      );
      await correctAttendance(
        mc,
        { ...correction, energyPreviewToken: preview.energy.token },
        at("19:00"),
      );
      const player = await models.User.findById("p").lean();
      assert.equal(player.energy, 3);
      assert.equal(player.hp, 5);
      assert.equal(player.xp, 100);
      assert.equal(
        JSON.stringify(await models.WeekOneLevel.findById("saved").lean()),
        game,
      );
      // MC can publish a team shift, and midnight never prematurely finalizes it.
      await publishAttendanceShift(
        mc,
        {
          ...body,
          version: 3,
          targetType: "TEAM",
          targetId: "t",
          effectiveDay: "2026-11-17",
          shift: {
            ...shift,
            name: "Night crew",
            startTime: "22:00",
            endTime: "06:00",
          },
        },
        at("19:00"),
      );
      await models.User.create({
        _id: "night-absent",
        name: "Night absence",
        email: "night@test.invalid",
        role: "GAMER",
        cohortId: "alpha",
        teamId: "t",
        attendanceTrackingStartDay: day,
      });
      await Promise.all([
        attendanceAction(p, "clock-in", {}, at("22:30", "2026-11-17")),
        attendanceAction(p, "clock-in", {}, at("22:30", "2026-11-17")),
      ]);
      assert.equal(
        (await models.User.findById("p").lean()).energy,
        2,
        "concurrent check-ins charge once",
      );
      assert.equal(
        await models.AttendanceEnergyDecision.countDocuments({
          userId: "p",
          day: "2026-11-17",
        }),
        1,
      );
      const overnight = await attendanceRegister(
        mc,
        "2026-11-17",
        at("02:00", "2026-11-18"),
      );
      assert.equal(
        overnight.rows.find((r) => r.userId === "p").status,
        "IN_PROGRESS",
      );
      assert.equal(
        overnight.rows.find((r) => r.userId === "night-absent").status,
        "PENDING",
      );
      assert.equal(
        (await attendanceSetup(mc, at("02:00", "2026-11-18"))).today,
        "2026-11-18",
      );
      await assert.rejects(
        publishAttendanceShift(
          mc,
          {
            ...body,
            version: 4,
            targetType: "TEAM",
            targetId: "t",
            effectiveDay: "2026-11-17",
          },
          at("02:00", "2026-11-18"),
        ),
        (e) => e.status === 400,
      );
      const ended = await attendanceRegister(
        mc,
        "2026-11-17",
        at("06:15", "2026-11-18"),
      );
      assert.equal(
        ended.rows.find((r) => r.userId === "night-absent").status,
        "ABSENT",
      );
      assert.equal(
        ended.rows.find((r) => r.userId === "night-absent").shift.name,
        "Night crew",
      );
      const missing = ended.rows.find((r) => r.userId === "night-absent");
      const repair = {
        userId: missing.userId,
        day: "2026-11-17",
        status: "DEFAULT",
        reason: "Restored approved missing overnight punches",
        version: missing.version,
        clockVersion: missing.clockVersion,
        clockTimes: { clockIn: "22:00", clockOut: "06:15" },
      };
      const repaired = await correctAttendance(
        mc,
        { ...repair, preview: true },
        at("07:00", "2026-11-18"),
      );
      assert.equal(
        await models.Attendance.countDocuments({
          userId: missing.userId,
          day: repair.day,
        }),
        0,
      );
      await correctAttendance(
        mc,
        { ...repair, energyPreviewToken: repaired.energy.token },
        at("07:00", "2026-11-18"),
      );
      const restored = await models.Attendance.findOne({
        userId: missing.userId,
        day: repair.day,
      }).lean();
      assert.equal(restored.scheduleSnapshot.name, "Night crew");
      assert.equal(+restored.officialEndAt, +at("06:00", "2026-11-18"));
      assert.equal(
        JSON.stringify(await models.WeekOneLevel.findById("saved").lean()),
        game,
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
