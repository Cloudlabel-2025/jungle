import { createHash, randomUUID } from "node:crypto";
import { models } from "./db.js";
import { lateEnergy, shiftWorkingDay } from "./attendance-shift-rules.js";
import { playerEnergy, MAX_ENERGY } from "./rules.js";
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
    balance = playerEnergy(user);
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
      before = balance,
      previous = old?.desired || 0;
    let charged = old?.charged || 0,
      change = 0;
    if (desired > previous) {
      const debit = Math.min(balance, desired - previous);
      change = debit ? -debit : 0;
      charged += debit;
    }
    if (desired < previous) {
      const refund = Math.min(charged, previous - desired);
      change = Math.min(MAX_ENERGY - balance, refund);
      charged -= refund;
    }
    balance += change;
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
      charged,
      change,
      before,
      after: balance,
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
            lifeChange: 0,
            result: user.hp,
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
      { $set: { energy: plan.energyAfter } },
      { session },
    );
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
