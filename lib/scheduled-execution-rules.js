import { hash } from "./pilot-rules.js";
import { scheduledTeam } from "./scheduled-team-rules.js";

export const SCHEDULED_EXECUTION_POLICY = "scheduled-execution-v1";
export const scheduledExecution = (team) =>
  scheduledTeam(team) && team.executionPolicy === SCHEDULED_EXECUTION_POLICY;
export const clientGateCodes = Array.from(
  { length: 7 },
  (_, i) => `AC-${i + 1}`,
);
export function executionReviewAssignment(review, card, team) {
  if (review.data.kind === "APPEAL")
    return {
      reviewerId: review.data.reviewerId,
      reviewerRole: review.data.reviewerRole,
    };
  const owners = [card.userId, card.data.coGamerId];
  const reviewerId =
    review.data.kind === "FINAL" ||
    card.data.sharedWithTeam ||
    owners.includes(team.leaderId)
      ? team.commanderId
      : team.leaderId || team.commanderId;
  if (owners.includes(reviewerId))
    return { reviewerId: null, reviewerRole: "CENTRE_COMMAND" };
  return { reviewerId, reviewerRole: null };
}
export function latestGates(gates, teamId) {
  // Array order is the persisted decision order; timestamps can tie.
  return [
    ...new Map(
      gates
        .filter((row) => row.teamId === teamId)
        .map((row) => [row.code, row]),
    ).values(),
  ];
}
export function reviewEvidence(card, kind, index) {
  if (kind !== "STAGE")
    return hash({ evidence: card.data.evidence, stages: card.data.stages,
      ...(card.data.deliveryCheckpoint ? { deliveryCheckpoint: card.data.deliveryCheckpoint, deliverySubmission: card.data.deliverySubmission || null } : {}) });
  const { review, ...evidence } = card.data.stages[index];
  return hash(evidence);
}
export function releaseEvidence(card) {
  return hash({
    owner: card.userId,
    state: card.state,
    evidence: card.data.evidence,
    stages: card.data.stages,
    acceptedAt: card.data.acceptedAt,
  });
}
export function executionGateStatus(sprint, team, evidence) {
  const gates = latestGates(sprint.data.gates || [], team.teamId);
  return clientGateCodes.map((code, i) => {
    const gate = gates.find((row) => row.code === code);
    const digest = ["AC-5", "AC-6", "AC-7"].includes(code)
      ? evidence.final
      : evidence.base;
    return {
      code,
      label:
        sprint.data.template.acceptance?.[i]?.text ||
        sprint.data.template.acceptance?.[i]?.title ||
        code,
      decision: gate?.decision || "NOT_RECORDED",
      current: Boolean(gate?.evidenceDigest === digest),
      by: gate?.by,
      at: gate?.at,
      evidence: gate?.evidence,
      reason: gate?.reason,
      previousDecisions: gate?.history?.length || 0,
    };
  });
}
