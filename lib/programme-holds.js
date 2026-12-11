import { randomUUID } from "node:crypto";
import { models } from "./db.js";
import { fail, requiredText } from "./day-one-rules.js";
import { event, reason, rosterQuery } from "./week-one-store.js";
import { scheduledAuthority } from "./programme-authority.js";

export const progressionHeld = (program, userId) =>
  program.progressionMode !== "COMPLETION" &&
  program.progressionHolds?.some(row => row.userId === userId && row.status === "HELD");

export async function progressionHoldAction(ctx) {
  if (!scheduledAuthority(ctx.p, ctx.release)) fail("Use the existing completion programme review and hold controls.", 409);
  if (ctx.p.recovery?.published)
    fail("Teams are already released. CC must open an audited roster amendment before changing progression holds.", 409);
  const user = await models.User.findOne({ _id: ctx.body.userId, ...rosterQuery(ctx.cohortId) }).session(ctx.session).lean();
  if (!user) fail("Active player not found in this cohort.", 404);
  const holds = (ctx.p.progressionHolds ||= []);
  const held = holds.find(row => row.userId === user._id && row.status === "HELD");
  if (ctx.action === "progression-hold") {
    if (held) fail("This player already has an unresolved progression hold.", 409);
    const hold = { id: randomUUID(), userId: user._id, status: "HELD", by: ctx.user._id,
      at: ctx.at, reason: reason(ctx.body),
      nextAction: requiredText(ctx.body.nextAction, "Next review or support action", 10, 2000) };
    holds.push(hold);
    await event(ctx, "MC_PROGRESSION_HELD", hold);
  } else {
    if (!held) fail("Unresolved progression hold not found.", 404);
    if (held.by === ctx.user._id) fail("An independent CC must resolve the progression hold.", 409);
    held.status = "RESOLVED";
    held.resolution = { by: ctx.user._id, at: ctx.at, reason: reason(ctx.body) };
    await event(ctx, "CC_PROGRESSION_HOLD_RESOLVED", held);
  }
  // This changes eligibility only. Never alter marks, active status or assignments.
  ctx.p.signoff = null;
}
