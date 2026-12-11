import { models } from "./db.js";
import { scheduledAuthority, currentProgrammeStaff } from "./programme-authority.js";
import { hash } from "./pilot-rules.js";

export async function scheduledSprintAuthority(ctx) {
  const program = await models.WeekOneProgram.findById(ctx.cohortId).session(ctx.session).lean();
  if (!scheduledAuthority(program?.data)) return false;
  // An existing academy assignment retains its own review policy, including
  // when the cohort's earlier entry configuration was scheduled.
  if (await models.AcademyEnrollment.exists({ cohortId: ctx.cohortId, teamId: ctx.t.teamId }).session(ctx.session)) return false;
  await currentProgrammeStaff(ctx, ctx.t.commanderId, "MISSION_COMMANDER", "sprint:write");
  return true;
}

export async function sprintGateEvidence(ctx) {
  const query = { cohortId: ctx.cohortId, sprintId: ctx.s._id, teamId: ctx.t.teamId };
  const source = {};
  for (const name of ["Task", "Review", "Client", "Batch"])
    source[name] = await models[`Pilot${name}`].find(query).sort({ _id: 1 }).session(ctx.session).lean();
  const witnesses = await models.PilotDaily.find({ ...query, state: "FINAL_DEMO_WITNESS" })
    .sort({ _id: 1 }).session(ctx.session).lean();
  return sprintGateDigest(ctx.s, ctx.t, source, witnesses);
}

export function sprintGateDigest(s, t, source, witnesses) {
  const base = hash({ source, team: t, roster: s.data.rosterDigest,
    template: s.data.template, dueAt: s.data.dueAt,
    ...(t.deliveryPolicy === "scheduled-delivery-v1" ? { finalFridayPlan: s.data.finalFridayPlanId || null } : {}) });
  return { base, final: hash({ base, witnesses, questions: s.data.approvedQuestions?.[t.teamId] }) };
}

export const gateEvidenceDigest = (evidence, code) =>
  ["AC-5", "AC-6", "AC-7"].includes(code) ? evidence.final : evidence.base;

export async function currentSprintGateReviewers(ctx) {
  const gates = ctx.s.data.gates.filter(gate => gate.teamId === ctx.t.teamId && /^AC-[1-7]$/.test(gate.code));
  for (const id of new Set(gates.map(gate => gate.by)))
    await currentProgrammeStaff(ctx, id, "CENTRE_COMMAND", "sprint:write");
}
