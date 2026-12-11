import { randomUUID } from "node:crypto";
import { models, connect } from "./db.js";
import { demand, scope, cohortOf, permitted } from "./access-scope.js";
import { hash, text } from "./pilot-rules.js";
import { currentProgrammeStaff } from "./programme-authority.js";
import { sprintContributor } from "./shared-team-work.js";
import { requireExpedition } from "./player-stage.js";
import {
  scheduledDelivery,
  deliveryProof,
  sourceFiles,
  checkpointDigest,
  assessmentRequirements,
  assessmentEvidence,
  cleanEvidence,
  regressionCriteria,
} from "./scheduled-delivery-rules.js";

export async function captureDelivery(ctx, card) {
  const { s, t, u, b, cohortId, session, now } = ctx;
  demand(
    scheduledDelivery(t) &&
      (card.userId === u._id ||
        (card.data.sharedWithTeam && sprintContributor(card, u))) &&
      card.state === "Working",
    "The accountable owner or shared contributor captures source for their working scheduled task.",
    409,
  );
  demand(
    b.cardVersion === card.version,
    "The task changed. Refresh before capturing its source.",
    409,
  );
  const [project, repository] = await Promise.all([
    models.TeamLab.findOne({ cohortId, teamId: t.teamId })
      .session(session)
      .lean(),
    models.TeamRepository.findOne({ _id: t.teamId, cohortId })
      .session(session)
      .lean(),
  ]);
  demand(
    project &&
      Number.isInteger(b.sourceVersion) &&
      b.sourceVersion === project.version,
    "Save the team Code Lab and supply its current source version before capturing.",
    409,
  );
  const files = sourceFiles(project.files),
    proof = deliveryProof(b, repository);
  const data = {
    taskId: card._id,
    by: u._id,
    sourceVersion: project.version,
    savedAt: project.updatedAt,
    files,
    proof,
  };
  const digest = checkpointDigest(data);
  const existing = await models.PilotDaily.findOne({
    cohortId,
    sprintId: s._id,
    teamId: t.teamId,
    state: "SOURCE_CHECKPOINT",
    "data.digest": digest,
  })
    .session(session)
    .lean();
  const id = existing?._id || randomUUID();
  if (!existing)
    await models.PilotDaily.create(
      [
        {
          _id: id,
          cohortId,
          sprintId: s._id,
          teamId: t.teamId,
          userId: u._id,
          state: "SOURCE_CHECKPOINT",
          createdAt: now,
          data: { ...data, digest },
        },
      ],
      { session },
    );
  if (card.data.deliveryCheckpoint?.id === id)
    return card.data.deliveryCheckpoint;
  card.data.deliveryHistory ||= [];
  if (card.data.deliveryCheckpoint)
    card.data.deliveryHistory.push(card.data.deliveryCheckpoint);
  card.data.deliveryCheckpoint = {
    id,
    digest,
    by: u._id,
    sourceVersion: project.version,
    commit: proof.commit,
    contributionUrl: proof.contributionUrl,
    repositoryVersion: proof.repositoryVersion,
    at: existing?.createdAt || now,
  };
  return card.data.deliveryCheckpoint;
}
export async function verifyDeliverySubmission(ctx, card) {
  if (!scheduledDelivery(ctx.t)) return;
  const checkpoint = card.data.deliveryCheckpoint;
  const row =
    checkpoint &&
    (await models.PilotDaily.findOne({
      _id: checkpoint.id,
      cohortId: ctx.cohortId,
      sprintId: ctx.s._id,
      teamId: ctx.t.teamId,
      state: "SOURCE_CHECKPOINT",
      "data.taskId": card._id,
    })
      .session(ctx.session)
      .lean());
  demand(
    row &&
      row.data.digest === checkpoint.digest &&
      checkpointDigest(row.data) === checkpoint.digest,
    "Capture the saved source, commit and actual test evidence before final submission.",
    409,
  );
  demand(
    row.data.by === ctx.u._id ||
      (card.data.sharedWithTeam && ctx.t.members.includes(row.data.by)),
    "Capture source attributed to the current submitter after an ownership change.",
    409,
  );
  const repository = await models.TeamRepository.findOne({
    _id: ctx.t.teamId,
    cohortId: ctx.cohortId,
  })
    .session(ctx.session)
    .lean();
  demand(
    repository &&
      repository.version === row.data.proof.repositoryVersion &&
      repository.url === row.data.proof.repositoryUrl,
    "The assigned repository changed. Capture a new source checkpoint for this submission.",
    409,
  );
  // Freeze the exact checkpoint into each submission; a later live save is irrelevant.
  card.data.deliverySubmission = {
    ...checkpoint,
    submittedBy: ctx.u._id,
    submittedAt: ctx.now,
  };
}
export async function verifyDeliveryReview(ctx, review, card) {
  if (!scheduledDelivery(ctx.t) || review.data.kind === "STAGE") return;
  if (ctx.b.decision !== "OK") return;
  const original =
    review.data.kind === "APPEAL" &&
    (await models.PilotReview.findOne({
      _id: review.data.originalReviewId,
      cohortId: ctx.cohortId,
      sprintId: ctx.s._id,
    })
      .session(ctx.session)
      .lean());
  if (original && original.data.kind !== "FINAL") return;
  const receipt =
    review.data.deliverySubmission || original?.data.deliverySubmission;
  demand(
    receipt && hash(receipt) === hash(card.data.deliverySubmission || null),
    "Review the frozen source checkpoint for this submission.",
    409,
  );
  demand(
    ctx.b.sourceVerified === true && ctx.b.runtimeVerified === true,
    "Independently verify the Git commit/source match, attribution and actual runtime/test results before accepting.",
    400,
  );
  const row = await models.PilotDaily.findOne({
    _id: receipt.id,
    cohortId: ctx.cohortId,
    sprintId: ctx.s._id,
    teamId: ctx.t.teamId,
    state: "SOURCE_CHECKPOINT",
  })
    .session(ctx.session)
    .lean();
  demand(
    row && checkpointDigest(row.data) === receipt.digest,
    "The frozen source proof is unavailable or changed.",
    409,
  );
  review.data.deliveryVerification = {
    checkpointId: receipt.id,
    digest: receipt.digest,
    sourceVerified: true,
    runtimeVerified: true,
    runtimeEvidence: cleanEvidence(ctx.b.runtimeEvidence),
    by: ctx.u._id,
    at: ctx.now,
    findings: text(ctx.b.reason, "Independent source/runtime findings"),
    method: "HUMAN_VERIFIED",
  };
}

export async function deliverySource(actor, id) {
  await connect();
  await requireExpedition(actor);
  const { user } = await scope(actor),
    cohortId = cohortOf(user);
  const row = await models.PilotDaily.findOne({
    _id: id,
    cohortId,
    state: "SOURCE_CHECKPOINT",
  }).lean();
  demand(row, "Source checkpoint not found.", 404);
  const sprint = await models.PilotSprint.findOne({
    _id: row.sprintId,
    cohortId,
  }).lean();
  const team = sprint?.data.teams.find((team) => team.teamId === row.teamId);
  demand(
    team &&
      (user.role === "CENTRE_COMMAND"
        ? permitted(user, "sprint:write") || permitted(user, "reports:read")
        : user.role === "MISSION_COMMANDER"
          ? team.commanderId === user._id
          : user.teamMembershipStatus !== "DISCONTINUED" &&
            user.teamId === team.teamId &&
            team.members.includes(user._id)),
    "Source checkpoint is outside your team scope.",
    403,
  );
  demand(
    checkpointDigest(row.data) === row.data.digest,
    "The source checkpoint integrity check failed.",
    409,
  );
  return { id: row._id, capturedAt: row.createdAt, ...row.data };
}

export async function recordAssessment(ctx) {
  const { s, t, u, b, cohortId, session, now } = ctx;
  demand(
    scheduledDelivery(t) &&
      assessmentRequirements(s.data.number).includes(b.kind),
    "Select the required assessment for this scheduled sprint.",
    400,
  );
  demand(
    u.role === "MISSION_COMMANDER" && u._id === t.commanderId,
    "The assigned MC records assessment evidence.",
    403,
  );
  await currentProgrammeStaff(ctx, u._id, u.role, "sprint:write");
  const data = {
    kind: b.kind,
    ...assessmentEvidence(b.kind, b),
    by: u._id,
    at: now,
  };
  const id = randomUUID(),
    digest = hash(data);
  await models.PilotDaily.create(
    [
      {
        _id: id,
        cohortId,
        sprintId: s._id,
        teamId: t.teamId,
        userId: u._id,
        state: "ASSESSMENT_EVIDENCE",
        createdAt: now,
        data: { ...data, digest },
      },
    ],
    { session },
  );
  t.assessmentEvidence ||= {};
  t.assessmentHistory ||= [];
  if (t.assessmentEvidence[b.kind])
    t.assessmentHistory.push({ kind: b.kind, ...t.assessmentEvidence[b.kind] });
  t.assessmentEvidence[b.kind] = {
    id,
    digest,
    by: u._id,
    at: now,
    status: "PENDING_CC_VERIFICATION",
    commit: data.commit,
    checks: data.checks?.length || 0,
    passed: data.checks?.filter((row) => row.outcome === "PASS").length || 0,
  };
  return { id, digest };
}
export async function verifyAssessment(ctx) {
  const { s, t, u, b, session, cohortId, now } = ctx;
  demand(
    scheduledDelivery(t) && u.role === "CENTRE_COMMAND",
    "CC independently verifies assessment evidence.",
    403,
  );
  const pointer = t.assessmentEvidence?.[b.kind];
  const row =
    pointer &&
    (await models.PilotDaily.findOne({
      _id: pointer.id,
      cohortId,
      sprintId: s._id,
      teamId: t.teamId,
      state: "ASSESSMENT_EVIDENCE",
    })
      .session(session)
      .lean());
  demand(
    row && b.evidenceId === row._id && pointer.digest === row.data.digest,
    "Assessment evidence changed. Review the current MC record.",
    409,
  );
  const { digest, ...data } = row.data;
  demand(
    hash(data) === digest,
    "Assessment evidence integrity check failed.",
    409,
  );
  demand(
    row.data.by === t.commanderId && row.data.by !== u._id,
    "A current independent MC recommendation is required.",
    403,
  );
  await currentProgrammeStaff(
    ctx,
    row.data.by,
    "MISSION_COMMANDER",
    "sprint:write",
  );
  demand(
    ["PASS", "FAIL", "BLOCKED"].includes(b.decision),
    "Record an explicit assessment finding.",
    400,
  );
  if (b.decision === "PASS")
    demand(
      !row.data.checks ||
        row.data.checks.every((check) => check.outcome === "PASS"),
      "Failed/blocked regressions cannot be approved as passing.",
      409,
    );
  if (b.decision === "PASS")
    demand(
      [
        row.data.rollbackVerified,
        row.data.protectedWindow,
        row.data.fictionalAccounts,
        row.data.privacyVerified,
      ].every((value) => value !== false),
      "Failed safety, privacy or protected-window checks cannot be approved as passing.",
      409,
    );
  pointer.history ||= [];
  if (pointer.verification) pointer.history.push(pointer.verification);
  pointer.status = b.decision;
  pointer.verification = {
    by: u._id,
    at: now,
    reason: text(b.reason, "Independent assessment findings"),
    digest,
  };
  return { kind: b.kind, status: b.decision, evidenceId: row._id };
}
export async function verifyAssessmentReadiness(ctx) {
  if (!scheduledDelivery(ctx.t)) return;
  const releaseCode = { 3: "OP-11", 4: "OP-13", 5: "OP-18" }[ctx.s.data.number];
  const release =
    releaseCode &&
    (await models.PilotTask.findOne({
      cohortId: ctx.cohortId,
      sprintId: ctx.s._id,
      teamId: ctx.t.teamId,
      "data.code": releaseCode,
    })
      .session(ctx.session)
      .lean());
  if (releaseCode)
    demand(
      release?.state === "Accepted" && release.data.deliverySubmission?.commit,
      "Accept the frozen, independently reviewed release source before assessment completion.",
      409,
    );
  for (const kind of assessmentRequirements(ctx.s.data.number)) {
    const record = ctx.t.assessmentEvidence?.[kind];
    demand(
      record?.commit === release.data.deliverySubmission.commit,
      "Assessment evidence must match the frozen accepted release commit.",
      409,
    );
    demand(
      record?.status === "PASS" &&
        record.verification?.digest === record.digest,
      `CC must verify current ${kind} evidence before key issuance.`,
      409,
    );
    const row = await models.PilotDaily.findOne({
      _id: record.id,
      cohortId: ctx.cohortId,
      sprintId: ctx.s._id,
      teamId: ctx.t.teamId,
      state: "ASSESSMENT_EVIDENCE",
    })
      .session(ctx.session)
      .lean();
    const { digest, ...data } = row?.data || {};
    demand(
      row &&
        digest === record.digest &&
        hash(data) === digest &&
        record.by === ctx.t.commanderId,
      "The assessment source or assigned MC changed. Obtain current independent verification.",
      409,
    );
    await currentProgrammeStaff(
      ctx,
      record.by,
      "MISSION_COMMANDER",
      "sprint:write",
    );
    await currentProgrammeStaff(
      ctx,
      record.verification.by,
      "CENTRE_COMMAND",
      "sprint:write",
    );
  }
}
export function publicDeliveryDaily(rows) {
  return rows.map((row) =>
    row.state === "SOURCE_CHECKPOINT"
      ? {
          ...row,
          data: {
            taskId: row.data.taskId,
            by: row.data.by,
            sourceVersion: row.data.sourceVersion,
            digest: row.data.digest,
            proof: row.data.proof,
          },
        }
      : row,
  );
}
export async function deliverySnapshot(s, teams) {
  const selected = teams.filter(scheduledDelivery);
  if (!selected.length) return [];
  const ids = selected.map((team) => team.teamId);
  const [projects, repos] = await Promise.all([
    models.TeamLab.find({ cohortId: s.cohortId, teamId: { $in: ids } })
      .select("teamId version updatedAt")
      .lean(),
    models.TeamRepository.find({ cohortId: s.cohortId, _id: { $in: ids } })
      .select("url version")
      .lean(),
  ]);
  return selected.map((team) => ({
    teamId: team.teamId,
    sourceVersion:
      projects.find((row) => row.teamId === team.teamId)?.version ?? null,
    repository: repos.find((row) => row._id === team.teamId) || null,
    requirements: assessmentRequirements(s.data.number),
    regressionCriteria: s.data.number === 5 ? regressionCriteria : [],
    assessments: Object.entries(team.assessmentEvidence || {}).map(
      ([kind, row]) => ({
        kind,
        id: row.id,
        status: row.status,
        checks: row.checks,
        passed: row.passed,
        commit: row.commit,
      }),
    ),
  }));
}
export async function verifyFinalWitness(ctx, demo, release) {
  if (!scheduledDelivery(ctx.t)) return null;
  const plan = await models.PilotPolicy.findOne({
    _id: ctx.s.data.finalFridayPlanId,
    cohortId: ctx.cohortId,
  })
    .session(ctx.session)
    .lean();
  const arena = plan?.data.value.arenas.find(
    (row) => `DEMO-0${row.arena}` === demo.data.code,
  );
  demand(
    arena?.assessor === ctx.u._id,
    "Only the assigned persona-arena assessor records this defence.",
    403,
  );
  await currentProgrammeStaff(ctx, ctx.u._id, ctx.u.role, "sprint:write");
  const observedAt = new Date(ctx.b.observedAt);
  const observedEndAt = new Date(
    +observedAt + Number(ctx.b.defenceMinutes) * 60000,
  );
  demand(
    typeof ctx.b.observedAt === "string" &&
      /(Z|[+-]\d\d:\d\d)$/.test(ctx.b.observedAt) &&
      Number.isFinite(+observedAt) &&
      observedAt >= new Date(plan.data.value.startAt) &&
      observedEndAt <= new Date(plan.data.value.endAt) &&
      observedEndAt <= ctx.now,
    "Record the actual observed time within the booked mandatory arena window.",
    400,
  );
  const other = await models.PilotDaily.find({
    cohortId: ctx.cohortId,
    sprintId: ctx.s._id,
    state: "FINAL_DEMO_WITNESS",
    _id: { $ne: `${demo._id}:final-witness` },
    $or: [{ userId: demo.userId }, { "data.by": ctx.u._id }],
  })
    .session(ctx.session)
    .lean();
  demand(
    !other.some(
      (row) =>
        row.data.observedAt &&
        Date.parse(row.data.observedAt) < +observedEndAt &&
        Date.parse(row.data.observedEndAt || row.data.observedAt) > +observedAt,
    ),
    "The player or assessor already has an overlapping recorded defence.",
    409,
  );
  if (ctx.b.decision === "PASS")
    demand(
      release.data.deliverySubmission?.commit &&
        ctx.s.data.approvedQuestions?.[ctx.t.teamId]?.commit?.toLowerCase() ===
          release.data.deliverySubmission.commit.toLowerCase(),
      "The approved defence questions must match the frozen final release commit.",
      409,
    );
  return {
    arena: arena.arena,
    assessorId: ctx.u._id,
    planId: plan._id,
    observedAt: observedAt.toISOString(),
    observedEndAt: observedEndAt.toISOString(),
  };
}
export async function verifyFinalStaffing(ctx) {
  if (!scheduledDelivery(ctx.t) || ctx.s.data.number !== 5) return;
  const plan = await models.PilotPolicy.findOne({
    _id: ctx.s.data.finalFridayPlanId,
    cohortId: ctx.cohortId,
  })
    .session(ctx.session)
    .lean();
  demand(
    plan?.data.value.arenas?.length === 5 &&
      new Set(plan.data.value.arenas.map((row) => row.assessor)).size === 5,
    "Publish five independently staffed mandatory arenas.",
    409,
  );
  for (const arena of plan.data.value.arenas) {
    const staff = await models.User.findById(arena.assessor)
      .session(ctx.session)
      .lean();
    demand(
      staff && ["MISSION_COMMANDER", "CENTRE_COMMAND"].includes(staff.role),
      "An arena assessor is unavailable.",
      409,
    );
    await currentProgrammeStaff(
      ctx,
      arena.assessor,
      staff.role,
      "sprint:write",
    );
    const witness = await models.PilotDaily.findOne({
      cohortId: ctx.cohortId,
      sprintId: ctx.s._id,
      teamId: ctx.t.teamId,
      state: "FINAL_DEMO_WITNESS",
      "data.code": `DEMO-0${arena.arena}`,
      "data.decision": "PASS",
      "data.planId": plan._id,
      "data.by": arena.assessor,
    })
      .session(ctx.session)
      .lean();
    demand(
      witness && witness.data.defenceMinutes >= 5,
      "Every current persona arena requires its assigned assessor's passing defence evidence.",
      409,
    );
  }
}
export function invalidateDeliveryGates(s, t, reason) {
  s.data.gates = s.data.gates.map((gate) =>
    gate.teamId === t.teamId && ["AC-5", "AC-6", "AC-7"].includes(gate.code)
      ? {
          ...gate,
          history: [...(gate.history || []), { ...gate, history: undefined }],
          decision: "REVIEW_REQUIRED",
          evidenceDigest: null,
          reason,
        }
      : gate,
  );
}
export async function protectedUat(ctx, userId, teamId = ctx.t?.teamId) {
  if (ctx.s.data.number !== 4) return false;
  const team = ctx.s.data.teams.find((row) => row.teamId === teamId);
  if (!scheduledDelivery(team)) return false;
  return Boolean(
    await models.PilotTask.exists({
      cohortId: ctx.cohortId,
      sprintId: ctx.s._id,
      teamId,
      userId,
      "data.uatSession.protectedUntil": { $gt: ctx.now.toISOString() },
    }).session(ctx.session),
  );
}
