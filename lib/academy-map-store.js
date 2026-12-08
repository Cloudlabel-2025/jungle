import { models, connect } from "./db.js";
import { cohortOf, scope, demand, permitted } from "./access-scope.js";
import { requireExpedition } from "./player-stage.js";
import { buildAcademyMap } from "./academy-map.js";

export async function academyMapSnapshot(user, teamId = user.teamId) {
  if (!teamId)
    return user.role === "GAMER" ? buildAcademyMap(user, null) : null;
  const enrollment = await models.AcademyEnrollment.findOne({
    _id: `academy:${teamId}`,
    cohortId: cohortOf(user),
  })
    .select("teamId curriculumVersion definition.levels definition.projectVersion")
    .lean();
  const works = enrollment
    ? await models.AcademyWork.find({ enrollmentId: enrollment._id, archivedAt:{$exists:false} })
        .select(
          "enrollmentId level slot taskIndex assignmentId assignmentVersion originalUserId ownershipHistory missionRole expectedCoreTasks core state userId retryOf retryAttempt review.stars review.decision review.checks staffApprovalRequired levelReview.decision levelReview.stars",
        )
        .lean()
    : [];
  return buildAcademyMap({ ...user, teamId }, enrollment, works);
}
export async function scopedAcademyMap(actor, teamId) {
  await connect();
  const a = await scope(actor),
    u = a.user;
  if (u.role === "GAMER") await requireExpedition(u);
  else
    demand(
      ["MISSION_COMMANDER", "CENTRE_COMMAND"].includes(u.role) &&
        (permitted(u, "reports:read") ||
          permitted(u, "game:write") ||
          permitted(u, "sprint:write")),
      "Map review permission is required.",
      403,
    );
  const id = u.role === "GAMER" ? u.teamId : teamId;
  demand(
    a.teamIds.includes(id) && (!teamId || id === teamId),
    "This map belongs to another team.",
    403,
  );
  return { levels: await academyMapSnapshot(u, id) };
}
