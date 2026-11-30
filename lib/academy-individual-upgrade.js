import { createHash, randomUUID } from "node:crypto";
import {
  learningVersion,
  individualRole,
  foundationLevels,
} from "./academy-foundation.js";
import { individualTask } from "./academy-individual-project.js";
import { academyLevelResult } from "./academy-results.js";

export async function upgradeIndividualFoundations(
  db,
  { teamId, apply = false, planToken, actorId = "college-operator" },
  session,
) {
  const options = session ? { session } : {};
  const enrollment = await db
    .collection("academyenrollments")
    .findOne({ _id: `academy:${teamId}` }, options);
  if (!enrollment) throw Error("No Phase 2 enrollment found.");
  if (enrollment.curriculumVersion === learningVersion)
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
  if (works.some((w) => w.retryAttempt && w.state !== "ACCEPTED"))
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
        w.core && (!ids.includes(w.userId) || w.originalUserId !== w.userId),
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
  for (const level of [1, 2]) {
    const rows = works.filter((w) => w.level === level && w.core);
    if (!rows.length || academyLevelResult(works, level).complete) continue;
    for (const row of rows)
      (row.state === "ACCEPTED" ? retained : replace).push(row);
    for (const [slot, userId] of order.entries())
      for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
        if (
          rows.some(
            (w) =>
              w.userId === userId &&
              w.state === "ACCEPTED" &&
              (w.taskIndex ?? 0) === taskIndex,
          )
        )
          continue;
        const position = { level, taskIndex, slot };
        tasks.push({
          _id: `${enrollment._id}:${learningVersion}:${level}:${userId}:${taskIndex}`,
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
          missionRole: individualRole(level, taskIndex, slot),
          core: true,
          expectedCoreTasks: order.length * 5,
          kind: "FOUNDATION",
          seed: randomUUID(),
          state: "WORKING",
          version: 0,
          submissionVersion: 0,
          createdAt: now,
          updatedAt: now,
        });
      }
  }
  const token = createHash("sha256")
    .update(
      JSON.stringify({
        db: db.databaseName,
        target: learningVersion,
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
    retainedCompletedTasks: works.filter((w) => w.state === "ACCEPTED").length,
    archivedUnfinishedTasks: replace.length,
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
              expectedCoreTasks: order.length * 5,
              taskIndex: w.taskIndex ?? 0,
            },
          },
        },
      })),
      options,
    );
  if (tasks.length)
    await db.collection("academyworks").insertMany(tasks, options);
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
      kind: "CURRICULUM_UPGRADED",
      details: { ...plan, planToken: undefined, archiveId },
      createdAt: now,
    },
    options,
  );
  return { ...plan, applied: true, archiveId };
}
