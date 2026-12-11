import { models } from "./db.js";
import { programmeEntry } from "./programme-flow.js";
import { cohortOf, permitted } from "./access-scope.js";
import { fail } from "./day-one-rules.js";

export const scheduledAuthority = (program, release) =>
  programmeEntry(program, release) === "SCHEDULED";

// Recheck the persisted identity at the decision, rather than trusting a stale
// request identity or an old signoff after a staff member leaves the cohort.
export async function currentProgrammeStaff(ctx, id, role, permission = "game:write") {
  const user = await models.User.findOne({ _id: id, active: { $ne: false } })
    .session(ctx.session || null).lean();
  if (!user || cohortOf(user) !== ctx.cohortId || user.role !== role || !permitted(user, permission))
    fail("Current authorised staff in this cohort are required. Refresh and obtain a new review if staffing changed.", 403);
  return user;
}

export async function currentMCRecommendation(ctx, recommendation) {
  if (!recommendation?.by) fail("A current MC recommendation is required.", 409);
  if (ctx.user.role === "CENTRE_COMMAND" && recommendation.by === ctx.user._id)
    fail("An independent CC must verify the MC recommendation.", 409);
  await currentProgrammeStaff(ctx, recommendation.by, "MISSION_COMMANDER");
}

export async function programmeRoster(ctx) {
  return models.User.find({ active: { $ne: false }, role: "GAMER",
    ...(ctx.cohortId === "alpha" ? { $or: [{ cohortId: "alpha" }, { cohortId: { $exists: false } }] } : { cohortId: ctx.cohortId }) })
    .select("_id teamId assignment teamRoleCode teamRoleCodes").sort({ _id: 1 }).session(ctx.session || null).lean();
}
