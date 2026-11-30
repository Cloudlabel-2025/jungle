// Pin pre-upgrade enrollments explicitly so regression tests prove v1 survives.
import { models } from "../lib/db.js";
import {
  academyLevels,
  academyVersion,
  academyStack,
} from "../lib/academy-curriculum.js";
import { academyStarter } from "../lib/academy-starter.js";
export async function pinLegacyAcademy(teamId) {
  const team = await models.Team.findById(teamId).lean();
  const roster = await models.User.find({
    teamId,
    role: "GAMER",
    active: { $ne: false },
  })
    .sort({ _id: 1 })
    .lean();
  const _id = `academy:${teamId}`;
  await models.AcademyEnrollment.updateOne(
    { _id },
    {
      $set: {
        curriculumVersion: academyVersion,
        definition: { levels: academyLevels, stack: academyStack },
      },
      $setOnInsert: {
        cohortId: team.cohortId || "alpha",
        teamId,
        roster: roster.map((p) => p._id),
        createdAt: new Date(),
        createdBy: "pre-upgrade-fixture",
      },
    },
    { upsert: true },
  );
  await models.AcademyProject.updateOne(
    { _id },
    {
      $setOnInsert: {
        enrollmentId: _id,
        cohortId: team.cohortId || "alpha",
        teamId,
        files: academyStarter(),
        version: 0,
      },
    },
    { upsert: true },
  );
}
