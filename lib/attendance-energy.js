import { createHash, randomUUID } from "node:crypto";
import { models } from "./db.js";
import { lateEnergy, shiftWorkingDay } from "./attendance-shift-rules.js";
import { playerEnergy, playerLives, spendPlayerEnergy, MAX_ENERGY, MAX_LIVES } from "./rules.js";
const key = (cohort, user, day) =>
  createHash("sha256")
    .update(JSON.stringify([cohort, user, day]))
    .digest("hex");
export async function prepareAttendanceEnergy() {
  await Promise.all([
    models.AttendanceEnergyDecision.init(),
    models.AttendanceEnergyEvent.init(),
    models.Energy.init(),
  ]);
}

export function planAttendanceEnergy({
  user,
  cohort,
  clocks,
  results,
  decisions,
}) {
  let streak = 0,
    balance = playerEnergy(user),
    lives = playerLives(user),
    refundableLives = Math.max(0, decisions.reduce((sum, row) => sum + (row.lifeCharged || 0), 0));
  const steps = [];
  for (const row of [...clocks].sort((a, b) => a.day.localeCompare(b.day))) {
    const snapshot = row.scheduleSnapshot;
    if (!snapshot?.policyId) continue;
    const result = results.find((r) => r.day === row.day),
      old = decisions.find((d) => d.day === row.day);
    const excluded =
      !(snapshot.working || shiftWorkingDay(cohort, snapshot, row.day))
        .working || ["EXCUSED", "ABSENT"].includes(result?.override);
    const late =
      !excluded &&
      (result?.override === "LATE" ||
        (result?.override !== "PRESENT" &&
          new Date(row.clockAt) > new Date(snapshot.lateAt)));
    if (!snapshot.energy?.enabled) streak = 0;
    else if (!excluded) {
      if (late) streak++;
      else streak = 0;
    }
    const desired = lateEnergy(snapshot.energy, late ? streak : 0),
      previous = old?.desired || 0;
    const step = {
      id: key(cohort._id, user._id, row.day),
      day: row.day,
      policyId: snapshot.policyId,
      late,
      streak: late ? streak : 0,
      lateMinutes: late
        ? Math.max(
            0,
            Math.ceil(
              (+new Date(row.clockAt) - +new Date(snapshot.startAt)) / 60000,
            ),
          )
        : 0,
      previous,
      desired,
      charged: old?.charged || 0,
      lifeCharged: old?.lifeCharged || 0,
      revision: old?.revision || 0,
    };
    if (
      !old ||
      desired !== previous ||
      old.late !== late ||
      old.streak !== step.streak ||
      old.lateMinutes !== step.lateMinutes
    )
      steps.push(step);
  }
  // Undo charges in reverse order before applying new ones. This restores a
  // charged life boundary before refunding the earlier units that led to it.
  steps.sort((a, b) => {
    const ar = a.desired < a.previous, br = b.desired < b.previous;
    return ar !== br ? (ar ? -1 : 1) : ar ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day);
  });
  for (const step of steps) {
    step.before = balance;
    step.livesBefore = lives;
    step.change = 0;
    if (step.desired > step.previous) {
      const debit = spendPlayerEnergy({ hp: lives, energy: balance }, step.desired - step.previous);
      step.change = debit.spent ? -debit.spent : 0;
      step.charged += debit.spent;
      step.lifeCharged -= debit.lifeChange;
      refundableLives -= debit.lifeChange;
      lives = debit.hp;
      balance = debit.energy;
    } else if (step.desired < step.previous) {
      const refund = Math.min(step.charged, step.previous - step.desired);
      const units = lives ? (lives - 1) * MAX_ENERGY + balance : 0;
      const capacity = Math.min(MAX_LIVES, lives + refundableLives) * MAX_ENERGY;
      const restored = Math.min(capacity, units + refund);
      step.change = Math.max(0, restored - units);
      lives = restored ? Math.ceil(restored / MAX_ENERGY) : 0;
      balance = restored ? (restored - 1) % MAX_ENERGY + 1 : 0;
      // Life costs span daily receipts. Keep a signed attribution on the
      // corrected receipt so their sum cannot refund the same life twice.
      step.lifeCharged -= lives - step.livesBefore;
      refundableLives -= lives - step.livesBefore;
      step.charged -= refund;
    }
    step.after = balance;
    step.livesAfter = lives;
    step.lifeChange = lives - step.livesBefore;
  }
  const token = createHash("sha256")
    .update(
      JSON.stringify({
        user: [user._id, user.energy, user.hp],
        clocks: clocks.map((r) => [
          r._id,
          r.day,
          r.clockAt,
          r.clockOutAt,
          r.scheduleSnapshot,
        ]),
        results: results.map((r) => [r.day, r.override, r.version]),
        decisions: decisions.map((r) => [
          r._id,
          r.revision,
          r.desired,
          r.charged,
          r.lifeCharged,
        ]),
        steps,
      }),
    )
    .digest("hex");
  return {
    token,
    steps,
    energyBefore: playerEnergy(user),
    energyAfter: balance,
    livesBefore: playerLives(user),
    livesAfter: lives,
  };
}
export async function attendanceEnergyPlan(
  user,
  cohort,
  session = null,
  patch = null,
) {
  const cohortId = user.cohortId || "alpha";
  const clocks = await models.Attendance.find({
    userId: user._id,
    cohortId,
    "scheduleSnapshot.policyId": { $exists: true },
  })
    .sort({ day: 1 })
    .limit(3660)
    .session(session)
    .lean();
  const results = await models.AttendanceResult.find({
    userId: user._id,
    cohortId,
  })
    .sort({ day: 1 })
    .session(session)
    .lean();
  const decisions = await models.AttendanceEnergyDecision.find({
    userId: user._id,
    cohortId,
  })
    .sort({ day: 1 })
    .session(session)
    .lean();
  if (patch) {
    const i = clocks.findIndex((r) => r.day === patch.day);
    if (i >= 0) clocks[i] = { ...clocks[i], ...patch.clock };
    else if (patch.clock?.scheduleSnapshot?.policyId) clocks.push(patch.clock);
    clocks.sort((a, b) => a.day.localeCompare(b.day));
    const j = results.findIndex((r) => r.day === patch.day);
    if (j >= 0) results[j] = { ...results[j], override: patch.override };
    else results.push({ day: patch.day, override: patch.override });
  }
  return planAttendanceEnergy({ user, cohort, clocks, results, decisions });
}
export async function applyAttendanceEnergy(
  user,
  plan,
  session,
  now = new Date(),
  reason = "Late attendance",
  actorId = null,
) {
  for (const step of plan.steps) {
    const { id, ...values } = step;
    await models.AttendanceEnergyDecision.updateOne(
      { _id: id },
      {
        $set: {
          cohortId: user.cohortId || "alpha",
          userId: user._id,
          ...values,
          revision: step.revision + 1,
          updatedAt: now,
        },
      },
      { upsert: true, session },
    );
    await models.AttendanceEnergyEvent.create(
      [
        {
          _id: randomUUID(),
          cohortId: user.cohortId || "alpha",
          userId: user._id,
          actorId,
          day: step.day,
          reason,
          at: now,
          data: step,
        },
      ],
      { session },
    );
    if (step.change)
      await models.Energy.create(
        [
          {
            _id: randomUUID(),
            userId: user._id,
            resource: "ENERGY",
            change: step.change,
            energyResult: step.after,
            lifeChange: step.lifeChange,
            result: step.livesAfter,
            reason: `${reason}: ${step.day}, consecutive late attendance ${step.streak}`,
            eventKey: `attendance-energy:${step.id}:${step.revision + 1}`,
            day: step.day,
            createdAt: now,
          },
        ],
        { session },
      );
  }
  if (plan.steps.length)
    await models.User.updateOne(
      { _id: user._id },
      { $set: { energy: plan.energyAfter, hp: plan.livesAfter } },
      { session },
    );
  if (plan.livesBefore > 0 && plan.livesAfter === 0 && !(await models.Rescue.exists({ userId: user._id, status: { $ne: "CLOSED" } }).session(session))) {
    const step = plan.steps.findLast(s => s.change < 0);
    await models.Rescue.create([{ _id: randomUUID(), userId: user._id, teamId: user.teamId,
      missionEventKey: `attendance-energy:${step.id}:${step.revision + 1}` }], { session });
  }
  if (plan.livesAfter > 0 && plan.steps.some(s => s.change > 0))
    await models.Rescue.updateMany({ userId: user._id, status: { $ne: "CLOSED" }, missionEventKey: /^attendance-energy:/ }, { $set: { status: "CLOSED", closedAt: now } }, { session });
  return plan;
}
export async function settleAttendanceEnergy(user, session, now = new Date()) {
  const current = await models.User.findById(user._id).session(session).lean(),
    cohort = await models.Cohort.findById(user.cohortId || "alpha")
      .session(session)
      .lean();
  return applyAttendanceEnergy(
    current,
    await attendanceEnergyPlan(current, cohort, session),
    session,
    now,
  );
}
