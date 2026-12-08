import { academySnapshot, academyAction } from "../lib/academy.js";

// The caller has already submitted (or explicitly synthesised) accepted work.
// Exercise the real overall staff approval rather than bypassing its gate.
export async function approveFixtureLevel(
  actor,
  teamId,
  level,
  stars = 3,
  attempt = 0,
  userId = null,
) {
  let snapshot = await academySnapshot(actor, teamId);
  const people = userId
    ? snapshot.members.filter((p) => p._id === userId)
    : snapshot.members;
  const results = [];
  for (const player of people) {
    const own = snapshot.works.filter(
      (w) =>
        w.userId === player._id &&
        w.level === level &&
        (w.retryAttempt || 0) === attempt,
    );
    if (
      !own.length ||
      !own.some((w) => w.staffApprovalRequired) ||
      own.every((w) => w.levelReview?.decision === "ACCEPT")
    )
      continue;
    results.push(
      await academyAction(actor, {
        teamId,
        action: "REVIEW_LEVEL",
        level,
        userId: player._id,
        attempt,
        version: snapshot.enrollmentVersion,
        decision: "ACCEPT",
        stars,
        checks: own.map((w) => w._id),
        workVersions: Object.fromEntries(
          own.map((w) => [w._id, w.version || 0]),
        ),
        reason:
          "Synthetic staff reviewed each saved task and the player's learning explanation.",
      }),
    );
    snapshot = await academySnapshot(actor, teamId);
  }
  return results;
}
