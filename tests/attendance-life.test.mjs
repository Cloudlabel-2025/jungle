import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models, transaction } from "../lib/db.js";
import { settleAttendanceEnergy } from "../lib/attendance-energy.js";

test("attendance loss and correction atomically record the last life, refund it once and close recovery", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async () => {
  const uri = new URL(process.env.TEST_MONGODB_URI);
  uri.pathname = `attendance_life_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString();
  await connect();
  try {
    for (const model of Object.values(models)) await model.init();
    const user = { _id: "p", name: "Player", email: "p@life.invalid", role: "GAMER", cohortId: "alpha", hp: 1, energy: 1, xp: 123, drops: 0 };
    await models.User.create(user);
    await models.Cohort.create({ _id: "alpha", name: "Life test", college: "Test", startDate: "2026-11-16" });
    await models.Attendance.create({ _id: "clock", userId: "p", cohortId: "alpha", day: "2026-11-16",
      clockAt: new Date("2026-11-16T04:00:00Z"), sessionState: "OUT",
      scheduleSnapshot: { policyId: "shift", working: { working: true }, startAt: "2026-11-16T03:30:00Z", lateAt: "2026-11-16T03:45:00Z",
        energy: { enabled: true, base: 1, cap: 3, doubleConsecutive: true } } });
    const settle = () => transaction(async session => {
      await models.User.updateOne({ _id: "p" }, { $inc: { effortLock: 1 } }, { session });
      return settleAttendanceEnergy(user, session, new Date("2026-11-16T06:00:00Z"));
    });
    await Promise.all([settle(), settle()]);
    let player = await models.User.findById("p").lean();
    assert.equal(player.hp, 0);
    assert.equal(player.energy, 0);
    assert.equal(await models.Energy.countDocuments(), 1);
    assert.equal((await models.AttendanceEnergyDecision.findOne().lean()).lifeCharged, 1);
    assert.equal(await models.Rescue.countDocuments({ status: "OPEN" }), 1);
    await models.AttendanceResult.create({ _id: "correction", cohortId: "alpha", userId: "p", day: "2026-11-16", override: "PRESENT" });
    await Promise.all([settle(), settle()]);
    player = await models.User.findById("p").lean();
    assert.equal(player.hp, 1);
    assert.equal(player.energy, 1);
    assert.equal(player.xp, 123);
    assert.equal(player.drops, 0);
    assert.equal((await models.AttendanceEnergyDecision.findOne().lean()).lifeCharged, 0);
    assert.equal(await models.Rescue.countDocuments({ status: "OPEN" }), 0);
    const ledger = await models.Energy.find().sort({ lifeChange: 1 }).lean();
    assert.deepEqual(ledger.map(row => [row.change, row.lifeChange, row.result, row.energyResult]), [[-1, -1, 0, 0], [1, 1, 1, 1]]);
  } finally { await mongoose.disconnect(); }
});
