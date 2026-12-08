import { models } from "./db.js";
import { demand } from "./access-scope.js";
import { academyLevelResult } from "./academy-results.js";
import {
  academyRewardAccount,
  creditAcademyReward,
} from "./academy-rewards-store.js";
export const STAFF_REVIEW_POLICY = "staff-level-review-v1";

export async function activateStaffReviewPolicy(
  enrollment,
  works,
  members,
  session,
) {
  if (enrollment.staffReviewPolicy) return;
  const exempt = enrollment.definition.levels
    .filter((l) => academyLevelResult(works, l.number).complete)
    .map((l) => l.number);
  enrollment.staffReviewPolicy = STAFF_REVIEW_POLICY;
  enrollment.staffReviewExemptLevels = exempt;
  await models.AcademyEnrollment.updateOne(
    { _id: enrollment._id },
    {
      $set: {
        staffReviewPolicy: STAFF_REVIEW_POLICY,
        staffReviewExemptLevels: exempt,
      },
      $inc: { version: 1 },
    },
    { session },
  );
  const ids = members.map((p) => p._id);
  for (const work of works)
    work.staffApprovalRequired =
      !exempt.includes(work.level) && ids.includes(work.userId);
  await models.AcademyWork.updateMany(
    {
      enrollmentId: enrollment._id,
      archivedAt: { $exists: false },
      level: { $nin: exempt },
      userId: { $in: ids },
    },
    { $set: { staffApprovalRequired: true } },
    { session },
  );
  enrollment.version = (enrollment.version || 0) + 1;
}

export async function reviewAcademyLevel(
  a,
  body,
  enrollment,
  works,
  session,
  now,
) {
  demand(
    ["CENTRE_COMMAND", "MISSION_COMMANDER"].includes(a.u.role),
    "Only CC or the assigned MC can approve a level.",
    403,
  );
  demand(
    a.members.some((p) => p._id === body.userId),
    "Review an active member of this team.",
    403,
  );
  const attempt = body.attempt ?? 0;
  demand(
    Number.isInteger(attempt) && attempt >= 0,
    "Choose a valid attempt.",
    400,
  );
  const rows = works.filter(
    (w) =>
      w.level === body.level &&
      w.userId === body.userId &&
      (w.retryAttempt || 0) === attempt,
  );
  demand(
    rows.length && rows.some((w) => w.staffApprovalRequired),
    "This level does not need a new overall review.",
    409,
  );
  demand(
    body.workVersions &&
      typeof body.workVersions === "object" &&
      !Array.isArray(body.workVersions) &&
      Object.keys(body.workVersions).length === rows.length &&
      rows.every((w) => body.workVersions[w._id] === (w.version || 0)),
    "The player's level changed. Refresh and review the latest work.",
    409,
  );
  demand(
    ["ACCEPT", "RETURN"].includes(body.decision),
    "Approve the level or return selected tasks.",
    400,
  );
  demand(
    typeof body.reason === "string" &&
      body.reason.trim().length >= 10 &&
      body.reason.length <= 4000,
    "Provide review feedback (10–4,000 characters).",
    400,
  );
  const account = await academyRewardAccount(
    a,
    body.userId,
    body.level,
    works,
    session,
  );
  if (body.decision === "ACCEPT") {
    demand(
      rows.every((w) => w.state === "ACCEPTED"),
      "All assigned tasks must pass and be accepted before overall approval.",
      409,
    );
    demand(
      Number.isInteger(body.stars) && body.stars >= 1 && body.stars <= 3,
      "Choose 1, 2 or 3 overall stars.",
      400,
    );
    demand(
      Array.isArray(body.checks) &&
        body.checks.length === rows.length &&
        new Set(body.checks).size === rows.length &&
        rows.every((w) => body.checks.includes(w._id)),
      "Verify every task and learning explanation before approving.",
      400,
    );
    demand(
      rows.every((w) => {
        const message = w.evidence?.explanation || w.evidence?.summary;
        return typeof message === "string" && message.trim().length >= 30;
      }),
      "Every task needs the player's learning explanation before approval.",
      409,
    );
    demand(
      !rows.every((w) => w.levelReview?.decision === "ACCEPT"),
      "This attempt is already approved.",
      409,
    );
    const review = {
      decision: "ACCEPT",
      stars: body.stars,
      reason: body.reason.trim(),
      by: a.u._id,
      at: now,
    };
    for (const work of rows) {
      work.levelReview = review;
      work.staffApprovalRequired = true;
      await models.AcademyWork.updateOne(
        { _id: work._id },
        {
          $set: { levelReview: review, staffApprovalRequired: true },
          $inc: { version: 1 },
        },
        { session },
      );
    }
    const reward = await creditAcademyReward(
      a,
      account,
      works,
      attempt,
      session,
      now,
    );
    return { approved: true, reward, review };
  }
  demand(
    Array.isArray(body.workIds) &&
      body.workIds.length > 0 &&
      new Set(body.workIds).size === body.workIds.length &&
      body.workIds.every((id) => rows.some((w) => w._id === id)),
    "Select tasks from this player's level for correction.",
    400,
  );
  demand(
    !rows.every((w) => w.levelReview?.decision === "ACCEPT"),
    "An already approved attempt cannot be returned. Use a new retry for further assessment.",
    409,
  );
  for (const work of rows) {
    const returned = body.workIds.includes(work._id);
    await models.AcademyWork.updateOne(
      { _id: work._id },
      {
        $unset: { levelReview: 1 },
        $set: {
          ...(returned
            ? {
                state: "WORKING",
                review: {
                  decision: "RETURN",
                  reason: body.reason.trim(),
                  by: a.u._id,
                  at: now,
                },
              }
            : {}),
        },
        $inc: { version: 1 },
      },
      { session },
    );
  }
  return { returned: true };
}
