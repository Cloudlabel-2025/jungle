import { models } from "./db.js";
import { demand, cohortFilter, permitted } from "./access-scope.js";
import { currentProgrammeStaff } from "./programme-authority.js";
import { hash } from "./pilot-rules.js";
import {
  sprintGateEvidence,
  sprintGateDigest,
  currentSprintGateReviewers,
} from "./scheduled-sprint-authority.js";
import {
  scheduledExecution,
  reviewEvidence,
  releaseEvidence,
  executionGateStatus,
  clientGateCodes,
} from "./scheduled-execution-rules.js";

export async function verifyExecutionReviewer(ctx, review, card) {
  if (!scheduledExecution(ctx.t)) return;
  const { u, t, session, cohortId } = ctx;
  demand(
    card.userId !== u._id,
    "The current task owner cannot review their own evidence.",
    403,
  );
  if (u.role === "GAMER")
    demand(
      t.leaderId === u._id && t.members.includes(u._id),
      "Only the current temporary TL may perform the assigned peer review.",
      403,
    );
  else await currentProgrammeStaff(ctx, u._id, u.role, "sprint:write");
  if (review.data.kind === "APPEAL") {
    const original = await models.PilotReview.findOne({
      _id: review.data.originalReviewId,
      cohortId,
      sprintId: ctx.s._id,
      teamId: t.teamId,
    })
      .session(session)
      .lean();
    demand(
      original &&
        ![original.data.by, original.data.correction?.by].includes(u._id),
      "An appeal requires a reviewer independent of the original and corrected finding.",
      403,
    );
  } else
    demand(
      reviewEvidence(card, review.data.kind, review.data.index) ===
        review.data.evidenceHash,
      "Evidence changed; submit the checkpoint or final work again.",
      409,
    );
}

export async function verifyExecutionReleaseGates(ctx, card) {
  if (!scheduledExecution(ctx.t)) return;
  for (const code of card.data.releaseGates || []) {
    const gate = (ctx.s.data.gates || [])
      .filter((row) => row.teamId === ctx.t.teamId && row.code === code)
      .at(-1);
    const source = await models.PilotTask.findOne({
      cohortId: ctx.cohortId,
      sprintId: ctx.s._id,
      teamId: card.teamId,
      "data.code": code,
    })
      .session(ctx.session)
      .lean();
    demand(
      source?.state === "Accepted" &&
        gate?.decision === "PASS" &&
        gate.releaseEvidenceDigest === releaseEvidence(source),
      "Deployment test evidence changed. CC must independently repeat the QA release gate.",
      409,
    );
  }
}

export async function verifyExecutionKey(ctx, evidence = null) {
  if (!scheduledExecution(ctx.t)) return;
  const current = evidence || (await sprintGateEvidence(ctx));
  const record = ctx.s.data.acceptances.find(
    (row) => row.teamId === ctx.t.teamId,
  );
  demand(
    record?.decision === "ACCEPTED" &&
      record.key === `Key ${ctx.s.data.number}` &&
      hash(record.evidenceDigest || null) === hash(current),
    "Accepted sprint evidence changed. CC must verify the current gates and disposition before closure.",
    409,
  );
  const gates = executionGateStatus(ctx.s, ctx.t, current);
  demand(
    gates.every((gate) => gate.decision === "PASS" && gate.current),
    "All seven current independent gates are required before closure.",
    409,
  );
  await currentSprintGateReviewers(ctx);
}

export async function executionSnapshot(s, teams, u) {
  const output = [];
  if (!teams.some(scheduledExecution)) return output;
  const q = {
    cohortId: s.cohortId,
    sprintId: s._id,
    teamId: {
      $in: teams.filter(scheduledExecution).map((team) => team.teamId),
    },
  };
  // Fetch each evidence collection once across permitted teams. The same pure
  // digest is used by transactional gate decisions; no private rows are exposed.
  const names = ["Task", "Review", "Client", "Batch"];
  const collections = await Promise.all(
    names.map((name) => models[`Pilot${name}`].find(q).sort({ _id: 1 }).lean()),
  );
  const witnesses = await models.PilotDaily.find({
    ...q,
    state: "FINAL_DEMO_WITNESS",
  })
    .sort({ _id: 1 })
    .lean();
  const reviewers = await models.User.find({
    ...cohortFilter({ cohortId: s.cohortId }),
    _id: {
      $in: [
        ...new Set(
          (s.data.gates || [])
            .filter((gate) => teams.some((team) => team.teamId === gate.teamId))
            .map((gate) => gate.by)
            .filter(Boolean),
        ),
      ],
    },
    role: "CENTRE_COMMAND",
    active: { $ne: false },
  })
    .select("_id permissions")
    .lean();
  for (const t of teams.filter(scheduledExecution)) {
    const source = Object.fromEntries(
      names.map((name, i) => [
        name,
        collections[i].filter((row) => row.teamId === t.teamId),
      ]),
    );
    const evidence = sprintGateDigest(
      s,
      t,
      source,
      witnesses.filter((row) => row.teamId === t.teamId),
    );
    const gates = executionGateStatus(s, t, evidence);
    // Authorization status is metadata, never proof that a human test passed.
    for (const gate of gates)
      if (gate.by) {
        const reviewer = reviewers.find((row) => row._id === gate.by);
        if (!reviewer || !permitted(reviewer, "sprint:write"))
          gate.current = false;
      }
    const acceptance = s.data.acceptances.find(
      (row) => row.teamId === t.teamId,
    );
    output.push({
      teamId: t.teamId,
      gates:
        u.role === "GAMER" ? gates.map(({ reason, ...gate }) => gate) : gates,
      keyCurrent:
        acceptance?.decision === "ACCEPTED" &&
        hash(acceptance.evidenceDigest || null) === hash(evidence) &&
        gates.every((gate) => gate.current && gate.decision === "PASS"),
      manifest: {
        version: s.data.template.version,
        taskCount: s.data.template.tasks.length,
      },
      requiredGates: clientGateCodes.length,
    });
  }
  return output;
}
