// Native MongoDB maintenance operation. The caller must supply a transaction
// for writes and a reviewed plan token; the default is a read-only preview.
import { createHash, randomUUID } from "node:crypto";
import {
  foundationVersion,
  individualVersion,
  learningVersion,
  teamFoundationVersion,
  foundationLevels,
  foundationRole,
} from "./academy-foundation.js";
import { academyPersonalResult } from "./academy-rewards.js";
import { ACADEMY_REWARD_VERSION } from "./academy-rewards.js";

export async function upgradeAcademyFoundations(
  db,
  { teamId, apply = false, planToken, actorId = "college-operator" },
  session,
) {
  const options = session ? { session } : {};
  const enrollment = await db
    .collection("academyenrollments")
    .findOne({ _id: `academy:${teamId}` }, options);
  if (!enrollment) throw Error("This team has no existing Phase 2 enrollment.");
  if (
    [
      foundationVersion,
      individualVersion,
      learningVersion,
      teamFoundationVersion,
    ].includes(enrollment.curriculumVersion)
  )
    return {
      alreadyUpgraded: true,
      teamId,
      curriculumVersion: enrollment.curriculumVersion,
    };
  const works = await db
    .collection("academyworks")
    .find(
      { enrollmentId: enrollment._id, archivedAt: { $exists: false } },
      options,
    )
    .sort({ _id: 1 })
    .toArray();
  if (works.some((work) => work.level >= 3))
    throw Error(
      "This team has progressed beyond the foundations. Its active course cannot be replaced by this upgrade.",
    );
  if (
    await db
      .collection("academycertificates")
      .countDocuments(
        { enrollmentId: enrollment._id, status: "ISSUED" },
        options,
      )
  )
    throw Error(
      "An issued certification requires a separate reviewed migration.",
    );
  const members = await db
    .collection("users")
    .find({ teamId, role: "GAMER", active: { $ne: false } }, options)
    .sort({ _id: 1 })
    .toArray();
  if (!members.length || members.length > 5)
    throw Error("The team must have 1–5 active players.");
  const memberIds = members.map((player) => player._id);
  const order = [
    ...(enrollment.roster || []).filter((id) => memberIds.includes(id)),
    ...memberIds.filter((id) => !enrollment.roster?.includes(id)),
  ];
  const token = createHash("sha256")
    .update(
      JSON.stringify({
        db: db.databaseName,
        id: enrollment._id,
        version: enrollment.version,
        curriculum: enrollment.curriculumVersion,
        works: works.map((w) => [w._id, w.version, w.state, w.level]),
        order,
      }),
    )
    .digest("hex");
  const plan = {
    teamId,
    enrollmentId: enrollment._id,
    previousCurriculum: enrollment.curriculumVersion,
    curriculumVersion: foundationVersion,
    activePlayers: members.map((p) => ({ id: p._id, name: p.name })),
    archivedTasks: works.length,
    newLevelOneTasks: order.length * 5,
    planToken: token,
  };
  if (!apply) return plan;
  if (!session?.inTransaction())
    throw Error("A MongoDB transaction is required for a curriculum upgrade.");
  if (planToken !== token)
    throw Error(
      "The team or its saved work changed. Preview the upgrade again before applying it.",
    );
  const now = new Date(),
    archiveId = `foundation-upgrade:${enrollment._id}:${randomUUID()}`;
  await db.collection("academycurriculumarchives").insertOne(
    {
      _id: archiveId,
      enrollmentId: enrollment._id,
      teamId,
      archivedAt: now,
      actorId,
      enrollment,
      workIds: works.map((w) => w._id),
    },
    options,
  );
  // Existing receipts stay intact. Historical accepted results with no receipt
  // get a baseline, so refreshing a course cannot mint the same reward twice.
  for (const userId of new Set(works.map((work) => work.userId)))
    for (const level of [1, 2]) {
      const result = academyPersonalResult(works, level, userId);
      if (!result.complete) continue;
      const id = JSON.stringify([enrollment._id, userId, level]);
      await db.collection("academyrewards").updateOne(
        { _id: id },
        {
          $setOnInsert: {
            enrollmentId: enrollment._id,
            teamId,
            userId,
            level,
            latestAttempt: 0,
            creditedXp: 0,
            creditedTrophies: 0,
            historical: true,
            rewardVersion: ACADEMY_REWARD_VERSION,
          },
          $max: { bestStars: result.stars },
          $addToSet: { paidAttempts: 0 },
        },
        { ...options, upsert: true },
      );
    }
  await db.collection("academyworks").updateMany(
    { enrollmentId: enrollment._id, archivedAt: { $exists: false } },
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
  const changed = await db.collection("academyenrollments").updateOne(
    { _id: enrollment._id, version: enrollment.version },
    {
      $set: {
        curriculumVersion: foundationVersion,
        definition: {
          ...enrollment.definition,
          levels: foundationLevels(enrollment.definition.levels),
        },
        foundationUpgrade: {
          archiveId,
          from: enrollment.curriculumVersion,
          at: now,
          by: actorId,
        },
      },
      $inc: { version: 1 },
    },
    options,
  );
  if (changed.modifiedCount !== 1)
    throw Error(
      "Enrollment changed during the upgrade; retry from a fresh preview.",
    );
  const tasks = [];
  for (const [slot, userId] of order.entries())
    for (let taskIndex = 0; taskIndex < 5; taskIndex++)
      tasks.push({
        _id: `${enrollment._id}:1:individual:${userId}:${taskIndex}`,
        enrollmentId: enrollment._id,
        cohortId: enrollment.cohortId,
        teamId,
        userId,
        originalUserId: userId,
        level: 1,
        slot,
        taskIndex,
        missionRole: foundationRole(1, taskIndex, slot % 3),
        core: true,
        expectedCoreTasks: order.length * 5,
        kind: "FOUNDATION",
        seed: randomUUID(),
        gaps: [],
        answers: {},
        staffApprovalRequired: true,
        state: "WORKING",
        version: 0,
        submissionVersion: 0,
        createdAt: now,
        updatedAt: now,
      });
  await db.collection("academyworks").insertMany(tasks, options);
  await db.collection("academyevents").insertOne(
    {
      _id: randomUUID(),
      enrollmentId: enrollment._id,
      teamId,
      actorId,
      kind: "CURRICULUM_UPGRADED",
      details: {
        archiveId,
        from: enrollment.curriculumVersion,
        to: foundationVersion,
        archivedTasks: works.length,
        newTasks: tasks.length,
      },
      createdAt: now,
    },
    options,
  );
  return { ...plan, applied: true, archiveId };
}
