import { createHash, randomUUID } from "node:crypto";
import {
  teamFoundationVersion as learningVersion,
  assignmentRole,
  foundationLevels,
} from "./academy-foundation.js";
import { individualTask } from "./academy-individual-project.js";
import { missingFoundationTasks } from "./academy-workload.js";
import { academyLevelResult } from "./academy-results.js";
import {
  academyPersonalResult,
  ACADEMY_REWARD_VERSION,
} from "./academy-rewards.js";

export async function upgradeIndividualFoundations(
  db,
  {
    teamId,
    apply = false,
    planToken,
    actorId = "college-operator",
    restartLevelOne = false,
  },
  session,
) {
  const options = session ? { session } : {};
  const enrollment = await db
    .collection("academyenrollments")
    .findOne({ _id: `academy:${teamId}` }, options);
  if (!enrollment) throw Error("No Phase 2 enrollment found.");
  if (enrollment.curriculumVersion === learningVersion && !restartLevelOne)
    return {
      teamId,
      alreadyUpgraded: true,
      curriculumVersion: learningVersion,
    };
  const works = await db
    .collection("academyworks")
    .find(
      { enrollmentId: enrollment._id, archivedAt: { $exists: false } },
      options,
    )
    .sort({ _id: 1 })
    .toArray();
  if (
    works.some((w) => w.level >= 3) ||
    (await db
      .collection("academycertificates")
      .countDocuments(
        { enrollmentId: enrollment._id, status: "ISSUED" },
        options,
      ))
  )
    throw Error(
      "This team is beyond the foundations; preserve its current journey.",
    );
  if (
    !restartLevelOne &&
    works.some((w) => w.retryAttempt && w.state !== "ACCEPTED")
  )
    throw Error("Finish the active retry before upgrading this team.");
  const members = await db
    .collection("users")
    .find({ teamId, role: "GAMER", active: { $ne: false } }, options)
    .sort({ _id: 1 })
    .toArray();
  if (!members.length || members.length > 5)
    throw Error("The team needs 1–5 active players.");
  const ids = members.map((p) => p._id),
    order = [
      ...(enrollment.roster || []).filter((id) => ids.includes(id)),
      ...ids.filter((id) => !enrollment.roster?.includes(id)),
    ];
  if (
    works.some(
      (w) =>
        w.core && (!ids.includes(w.userId) ||
          (w.originalUserId !== w.userId && !(
            enrollment.curriculumVersion === learningVersion &&
            w.originalUserId === `${enrollment._id}:curriculum-seat:${w.slot}` &&
            !w.ownershipHistory?.length
          ))),
    )
  )
    throw Error(
      "A departed or reassigned player needs a separate reviewed handoff before this upgrade.",
    );
  const replace = [],
    retained = [],
    tasks = [];
  const now = new Date(),
    archiveId = `individual-upgrade:${randomUUID()}`;
  const projectIds = [1, 2].map(
    (level) => `${enrollment._id}:foundation:${learningVersion}:${level}`,
  );
  const sharedProjects = restartLevelOne
    ? await db
        .collection("academyprojects")
        .find({ _id: { $in: projectIds } }, options)
        .toArray()
    : [];
  const rewardSnapshots = restartLevelOne
    ? await db
        .collection("academyrewards")
        .find({ enrollmentId: enrollment._id, level: { $in: [1, 2] } }, options)
        .toArray()
    : [];
  if (restartLevelOne)
    replace.push(...works.filter((w) => [1, 2].includes(w.level)));
  for (const level of restartLevelOne ? [1] : [1, 2]) {
    const rows = works.filter((w) => w.level === level && w.core);
    if (
      !restartLevelOne &&
      (!rows.length || academyLevelResult(works, level).complete)
    )
      continue;
    if (!restartLevelOne)
      for (const row of rows)
        (row.state === "ACCEPTED" ? retained : replace).push(row);
    for (const [slot, userId] of order.entries())
      for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
        if (
          !restartLevelOne &&
          rows.some(
            (w) =>
              w.userId === userId &&
              w.state === "ACCEPTED" &&
              (w.taskIndex ?? 0) === taskIndex,
          )
        )
          continue;
        const position = {
          enrollmentId: enrollment._id,
          level,
          taskIndex,
          slot,
        };
        tasks.push({
          _id: `${enrollment._id}:${learningVersion}:${restartLevelOne ? `restart-${(enrollment.version || 0) + 1}:` : ""}${level}:${userId}:${taskIndex}`,
          enrollmentId: enrollment._id,
          cohortId: enrollment.cohortId,
          teamId,
          userId,
          originalUserId: userId,
          ...position,
          assignmentVersion: learningVersion,
          assignmentId: individualTask({
            ...position,
            assignmentVersion: learningVersion,
          }).id,
          missionRole: assignmentRole({
            ...position,
            assignmentVersion: learningVersion,
          }),
          core: true,
          expectedCoreTasks: order.length * 5,
          kind: "FOUNDATION",
          seed: randomUUID(),
          staffApprovalRequired: true,
          state: "WORKING",
          version: 0,
          submissionVersion: 0,
          createdAt: now,
          updatedAt: now,
        });
      }
  }
  for (const level of restartLevelOne ? [1] : [1, 2]) {
    if (!tasks.some(w => w.level === level) && !retained.some(w => w.level === level)) continue;
    for (const position of missingFoundationTasks(enrollment._id, level, order, [...retained, ...tasks])) {
      const assignment = { ...position, enrollmentId: enrollment._id, level, assignmentVersion: learningVersion };
      tasks.push({ ...assignment,
        _id: `${enrollment._id}:${learningVersion}:${restartLevelOne ? `restart-${(enrollment.version || 0) + 1}:` : ""}${level}:curriculum-seat:${position.slot}:${position.taskIndex}`,
        cohortId: enrollment.cohortId, teamId,
        assignmentId: individualTask(assignment).id, missionRole: assignmentRole(assignment),
        core: true, expectedCoreTasks: 25, kind: "FOUNDATION", seed: randomUUID(),
        staffApprovalRequired: true, state: "WORKING", version: 0, submissionVersion: 0, createdAt: now, updatedAt: now,
      });
    }
  }
  for (const task of tasks) task.expectedCoreTasks = 25;
  const token = createHash("sha256")
    .update(
      JSON.stringify({
        db: db.databaseName,
        target: learningVersion,
        restartLevelOne,
        sharedProjects,
        rewardSnapshots,
        enrollment,
        works,
        order,
      }),
    )
    .digest("hex");
  const plan = {
    teamId,
    curriculumVersion: learningVersion,
    previousCurriculum: enrollment.curriculumVersion,
    activePlayers: members.map((p) => ({ id: p._id, name: p.name })),
    restartLevelOne,
    retainedCompletedTasks: restartLevelOne
      ? 0
      : works.filter((w) => w.state === "ACCEPTED").length,
    archivedCompletedTasks: replace.filter((w) => w.state === "ACCEPTED")
      .length,
    archivedUnfinishedTasks: replace.filter((w) => w.state !== "ACCEPTED")
      .length,
    newTasks: tasks.length,
    planToken: token,
  };
  if (!apply) return plan;
  if (!session?.inTransaction()) throw Error("A transaction is required.");
  if (planToken !== token)
    throw Error("Saved work changed. Preview again before applying.");
  const fenced = await db
    .collection("academyenrollments")
    .updateOne(
      { _id: enrollment._id, version: enrollment.version },
      { $inc: { version: 1 } },
      options,
    );
  if (!fenced.modifiedCount) throw Error("Enrollment changed; preview again.");
  await db.collection("academycurriculumarchives").insertOne(
    {
      _id: archiveId,
      enrollmentId: enrollment._id,
      teamId,
      actorId,
      archivedAt: now,
      enrollment,
      ...(restartLevelOne
        ? { sharedProjects, rewardSnapshots, restartLevelOne: true }
        : {}),
      workIds: replace.map((w) => w._id),
    },
    options,
  );
  if (replace.length)
    await db.collection("academyworks").updateMany(
      { _id: { $in: replace.map((w) => w._id) } },
      {
        $set: {
          archivedAt: now,
          archiveId,
          archivedCurriculumVersion: enrollment.curriculumVersion,
        },
        $inc: { version: 1 },
      },
      options,
    );
  if (retained.length)
    await db.collection("academyworks").bulkWrite(
      retained.map((w) => ({
        updateOne: {
          filter: { _id: w._id },
          update: {
            $set: {
              expectedCoreTasks: 25,
              taskIndex: w.taskIndex ?? 0,
            },
          },
        },
      })),
      options,
    );
  if (tasks.length)
    await db.collection("academyworks").insertMany(tasks, options);
  if (restartLevelOne) {
    // Archived shared builds remain recoverable, but no sealed contribution
    // can leak into the new run. The later project studio is left intact.
    await db
      .collection("academyprojects")
      .deleteMany({ _id: { $in: projectIds } }, options);
    // Keep balances and receipts. An earlier reward cannot pay a second base
    // completion reward just because its source tasks were restarted.
    await db.collection("academyrewards").updateMany(
      {
        enrollmentId: enrollment._id,
        level: { $in: [1, 2] },
        "paidAttempts.0": { $exists: true },
      },
      { $addToSet: { paidAttempts: 0 } },
      options,
    );
    for (const userId of order)
      for (const level of [1, 2]) {
        const previous = academyPersonalResult(works, level, userId);
        if (
          previous.complete &&
          !rewardSnapshots.some(
            (row) => row.userId === userId && row.level === level,
          )
        )
          await db.collection("academyrewards").insertOne(
            {
              _id: JSON.stringify([enrollment._id, userId, level]),
              enrollmentId: enrollment._id,
              teamId,
              userId,
              level,
              bestStars: previous.stars,
              latestAttempt: 0,
              paidAttempts: [0],
              creditedXp: 0,
              creditedTrophies: 0,
              historical: true,
              rewardVersion: ACADEMY_REWARD_VERSION,
            },
            options,
          );
      }
  }
  await db.collection("academyenrollments").updateOne(
    { _id: enrollment._id },
    {
      $set: {
        curriculumVersion: learningVersion,
        roster: order,
        definition: {
          ...enrollment.definition,
          levels: foundationLevels(
            enrollment.definition.levels,
            learningVersion,
          ),
        },
        foundationUpgrade: {
          archiveId,
          from: enrollment.curriculumVersion,
          at: now,
          by: actorId,
          ...(restartLevelOne ? { restartLevelOne: true } : {}),
        },
      },
    },
    options,
  );
  await db.collection("academyevents").insertOne(
    {
      _id: randomUUID(),
      enrollmentId: enrollment._id,
      teamId,
      actorId,
      kind: restartLevelOne ? "FOUNDATIONS_RESTARTED" : "CURRICULUM_UPGRADED",
      details: { ...plan, planToken: undefined, archiveId },
      createdAt: now,
    },
    options,
  );
  return { ...plan, applied: true, archiveId };
}
