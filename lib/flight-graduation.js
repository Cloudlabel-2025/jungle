import { randomUUID } from "node:crypto";
import { models } from "./db.js";
import { effectiveLevelOne } from "./level-one-rules.js";
import {
  effectiveFlightLevel,
  scoreFlightLevel,
} from "./week-one-level-rules.js";
import { completionBased } from "./flight-progression.js";
import { generateRecoveryTeams } from "./recovery-rules.js";
import {
  rosterQuery,
  fingerprint,
  event,
  copy,
  reason,
} from "./week-one-store.js";
import { fail } from "./day-one-rules.js";
import { permitted } from "./access-scope.js";

export function graduationRows({
  roster,
  originals,
  levels,
  attempts,
  state = {},
}) {
  return roster.map((user) => {
    const original = originals.find((r) => r.userId === user._id),
      own = attempts.filter((a) => a.userId === user._id);
    const results = [1, 2, 3, 4, 5].map((day) => {
      const row = levels.find((r) => r.userId === user._id && r.day === day);
      const result =
        day === 1
          ? effectiveLevelOne(original?.data.levelOne)
          : effectiveFlightLevel(row?.data) || scoreFlightLevel(day, own);
      const replay =
        day === 1
          ? original?.data.levelOne?.replayPending
          : row?.data.replayPending;
      const legacyComplete =
        day === 1 &&
        !original?.data.levelOne &&
        original?.data.submissions?.length &&
        original?.data.verification?.status === "VERIFIED";
      return {
        day,
        completed: Boolean((result?.completed || legacyComplete) && !replay),
        stars: result?.completed ? result.stars || 0 : 0,
        source: result?.source || "SYSTEM",
        evidence:
          day === 1
            ? [
                original?.data.submissions?.at(-1)?.id || null,
                original?.data.claimCheck?.at || null,
              ]
            : own
                .filter((a) => a.day === day)
                .map((a) => [
                  a.activityId,
                  a.data.submissions?.at(-1)?.id || null,
                ])
                .sort(),
      };
    });
    const hold = state.holds?.[user._id] || null,
      released = state.entries?.[user._id] || null;
    const completed = results.every((r) => r.completed),
      digest = fingerprint({ userId: user._id, results, hold });
    const review = state.reviews?.findLast((r) => r.rows[user._id] === digest);
    return {
      userId: user._id,
      name: user.name,
      results,
      completedLevels: results.filter((r) => r.completed).length,
      totalStars: results.reduce((n, r) => n + r.stars, 0),
      digest,
      hold,
      released,
      review: review
        ? {
            id: review.id,
            by: review.by,
            name: review.name,
            role: review.role || "MISSION_COMMANDER",
            at: review.at,
          }
        : null,
      status: released
        ? "RELEASED"
        : hold
          ? "HELD"
          : !completed
            ? "INCOMPLETE"
            : review
              ? "REVIEWED"
              : "READY",
    };
  });
}
export async function loadGraduation(ctx, known = {}) {
  const roster =
    known.roster ||
    (await models.User.find(rosterQuery(ctx.cohortId))
      .session(ctx.session || null)
      .select("_id name")
      .sort({ _id: 1 })
      .lean());
  // Do not parallelise commands sharing a MongoDB transaction session.
  const originals =
    known.originals ||
    (await models.DayOneRecord.find({ cohortId: ctx.cohortId })
      .session(ctx.session || null)
      .select(
        "userId data.levelOne.automatic.completed data.levelOne.automatic.stars data.levelOne.automatic.source data.levelOne.override.completed data.levelOne.override.stars data.levelOne.override.source data.levelOne.replayPending data.submissions.id data.claimCheck.at data.verification.status",
      )
      .lean());
  const levels =
    known.levels ||
    (await models.WeekOneLevel.find({ cohortId: ctx.cohortId })
      .session(ctx.session || null)
      .select(
        "userId day data.automatic.completed data.automatic.stars data.automatic.source data.override.completed data.override.stars data.override.source data.practice data.replayPending data.history.result.completed data.history.result.stars",
      )
      .lean());
  const attempts =
    known.attempts ||
    (await models.WeekOneAttempt.find({ cohortId: ctx.cohortId })
      .session(ctx.session || null)
      .lean());
  const commanders = await models.User.find({
    ...rosterQuery(ctx.cohortId),
    role: { $in: ["MISSION_COMMANDER", "CENTRE_COMMAND"] },
  })
    .session(ctx.session || null)
    .select("_id role")
    .lean();
  const state = ctx.p.flightGraduation || {};
  return graduationRows({
    roster,
    originals,
    levels,
    attempts,
    state: {
      ...state,
      reviews: state.reviews?.filter((r) =>
        commanders.some(
          (staff) =>
            staff._id === r.by &&
            staff.role === (r.role || "MISSION_COMMANDER"),
        ),
      ),
    },
  });
}
const planDigest = (rows) =>
  fingerprint(rows.map((r) => [r.userId, r.digest]).sort());
export function graduationProjection(p, rows, user) {
  const g = p.flightGraduation || {},
    publication = g.publications?.at(-1) || null;
  const ready = rows.filter((r) => r.status === "READY"),
    reviewed = rows.filter((r) => r.status === "REVIEWED");
  const eligible = [...ready, ...reviewed];
  const published =
    publication && !g.releases?.some((r) => r.publicationId === publication.id);
  const current =
    published &&
    publication.rows.every((row) =>
      rows.some(
        (r) =>
          r.userId === row.userId &&
          r.digest === row.digest &&
          r.status === "REVIEWED",
      ),
    );
  return {
    enabled: completionBased(p),
    policy: "FIVE_LEVEL_COMPLETION",
    rows,
    counts: {
      total: rows.length,
      ready: ready.length,
      reviewed: reviewed.length,
      needsAttention: rows.filter((r) =>
        ["HELD", "INCOMPLETE"].includes(r.status),
      ).length,
      released: rows.filter((r) => r.released).length,
    },
    reviewDigest: planDigest(ready),
    approvalDigest: planDigest(eligible),
    canApprove:
      ["MISSION_COMMANDER", "CENTRE_COMMAND"].includes(user.role) &&
      permitted(user, "game:write") &&
      eligible.length >= 3,
    eligibleCount: eligible.length,
    publishDigest: planDigest(reviewed),
    publication: publication
      ? { ...publication, current: Boolean(current), released: !published }
      : null,
    releases: g.releases || [],
    canReview: user.role === "MISSION_COMMANDER" && ready.length > 0,
    canPublish:
      user.role === "CENTRE_COMMAND" &&
      reviewed.length >= 3 &&
      !(current && publication.rows.length === reviewed.length),
    canRelease: user.role === "CENTRE_COMMAND" && Boolean(current),
  };
}
export async function graduationAction(ctx, internal = null) {
  if (!completionBased(ctx.p))
    fail(
      "Open completion-based flight learning before using cohort release.",
      409,
    );
  const actor =
    internal?.actor ||
    (await models.User.findOne({
      _id: ctx.user._id,
      ...rosterQuery(ctx.cohortId),
      role: { $in: ["MISSION_COMMANDER", "CENTRE_COMMAND"] },
    })
      .session(ctx.session)
      .lean());
  if (!actor || !permitted(actor, "game:write"))
    fail("You cannot approve this cohort's release.", 403);
  const roles =
    ctx.action === "flight-review-cohort"
      ? ["MISSION_COMMANDER"]
      : ["flight-hold", "flight-approve-phase-two"].includes(ctx.action)
        ? ["MISSION_COMMANDER", "CENTRE_COMMAND"]
        : ["CENTRE_COMMAND"];
  if (!internal?.combined && !roles.includes(actor.role))
    fail("Your current role cannot perform this approval.", 403);
  const g = (ctx.p.flightGraduation ||= {
    policy: "FIVE_LEVEL_COMPLETION",
    reviews: [],
    publications: [],
    releases: [],
    holds: {},
    entries: {},
  });
  for (const key of ["reviews", "publications", "releases"]) g[key] ||= [];
  g.holds ||= {};
  g.entries ||= {};
  const rows = internal?.rows || (await loadGraduation(ctx)),
    b = ctx.body;
  if (ctx.action === "flight-approve-phase-two") {
    if (
      typeof b.requestId !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        b.requestId,
      )
    )
      fail("A valid approval request ID is required.");
    g.approvals ||= {};
    const existing = g.approvals[b.requestId];
    if (existing) {
      if (existing.by !== actor._id || existing.digest !== b.digest)
        fail(
          "This approval request was already used. Refresh the cohort results.",
          409,
        );
      return { ...existing.result, alreadyReleased: true };
    }
    const eligible = rows.filter((r) =>
      ["READY", "REVIEWED"].includes(r.status),
    );
    if (eligible.length < 3)
      fail(
        "At least three players must complete all five levels without a staff hold to form a jungle crew.",
        409,
      );
    if (b.digest !== planDigest(eligible))
      fail(
        "Cohort results changed. Check the updated summary before approving Phase 2.",
        409,
      );
    const why = reason(b),
      ready = eligible.filter((r) => r.status === "READY");
    if (ready.length)
      await graduationAction(
        {
          ...ctx,
          action: "flight-review-cohort",
          body: { reviewed: true, digest: planDigest(ready), reason: why },
        },
        { actor, rows, combined: true },
      );
    const review = g.reviews.at(-1);
    const approvedRows = rows.map((r) =>
      ready.some((p) => p.userId === r.userId)
        ? {
            ...r,
            status: "REVIEWED",
            review: {
              id: review.id,
              by: review.by,
              name: review.name,
              role: review.role,
              at: review.at,
            },
          }
        : r,
    );
    await graduationAction(
      {
        ...ctx,
        action: "flight-publish-results",
        body: {
          digest: planDigest(
            approvedRows.filter((r) => r.status === "REVIEWED"),
          ),
          reason: why,
        },
      },
      { actor, rows: approvedRows, combined: true },
    );
    const result = await graduationAction(
      {
        ...ctx,
        action: "flight-release-phase-two",
        body: { publicationId: g.publications.at(-1).id, reason: why },
      },
      { actor, rows: approvedRows, combined: true },
    );
    const receipt = { ...result, count: eligible.length };
    g.approvals[b.requestId] = {
      by: actor._id,
      digest: b.digest,
      result: receipt,
    };
    await event(ctx, "FLIGHT_APPROVED_AND_RELEASED", {
      ...receipt,
      by: actor._id,
      role: actor.role,
      reason: why,
    });
    return receipt;
  }
  if (ctx.action === "flight-hold") {
    const row = rows.find((r) => r.userId === b.userId);
    if (!row) fail("Player not found in this cohort.", 404);
    if (row.released)
      fail(
        "This player is already released. Use an audited team amendment to change jungle access.",
        409,
      );
    const why = reason(b);
    if (b.hold === true)
      g.holds[row.userId] = {
        reason: why,
        by: actor._id,
        name: actor.name,
        at: ctx.at,
      };
    else if (b.hold === false) delete g.holds[row.userId];
    else fail("Choose whether to hold this player.");
    await event(ctx, "FLIGHT_RELEASE_HOLD", {
      userId: row.userId,
      hold: b.hold,
      reason: why,
    });
    return;
  }
  if (ctx.action === "flight-review-cohort") {
    const ready = rows.filter((r) => r.status === "READY");
    if (!ready.length)
      fail("There are no new completed players to review.", 409);
    if (b.reviewed !== true)
      fail("Confirm you reviewed the cohort results and attention list.");
    if (b.digest !== planDigest(ready))
      fail(
        "Cohort results changed. Review the updated summary before confirming.",
        409,
      );
    const review = {
      id: randomUUID(),
      rows: Object.fromEntries(ready.map((r) => [r.userId, r.digest])),
      by: actor._id,
      name: actor.name,
      role: actor.role,
      at: ctx.at,
      reason: reason(b),
    };
    g.reviews.push(review);
    await event(ctx, "FLIGHT_COHORT_REVIEWED", {
      ...review,
      count: ready.length,
    });
    return;
  }
  if (ctx.action === "flight-publish-results") {
    const reviewed = rows.filter((r) => r.status === "REVIEWED");
    if (reviewed.length < 3)
      fail(
        "At least three completed, MC-reviewed players are needed for a new jungle crew.",
        409,
      );
    if (b.digest !== planDigest(reviewed))
      fail(
        "Reviewed results changed. Refresh the cohort summary before publishing.",
        409,
      );
    const pubId = randomUUID();
    const teams = generateRecoveryTeams(
      reviewed.map((r) => ({ userId: r.userId, score: r.totalStars })),
      pubId,
    ).map((t, i) => ({
      ...t,
      id: `wild-${pubId.slice(0, 8)}-${i + 1}`,
      name: `Wild crew ${g.releases.flatMap((r) => r.teams).length + i + 1}`,
      commanderId: reviewed.find((r) => t.members.includes(r.userId)).review.by,
    }));
    const commanders = await models.User.find({
      ...rosterQuery(ctx.cohortId),
      role: "MISSION_COMMANDER",
    })
      .session(ctx.session)
      .select("_id name")
      .sort({ _id: 1 })
      .lean();
    const loads = Object.fromEntries(
      commanders.map((mc) => [
        mc._id,
        g.releases
          .flatMap((r) => r.teams)
          .filter((t) => t.commanderId === mc._id).length,
      ]),
    );
    for (const team of teams) {
      const commander =
        commanders.find(
          (mc) => mc._id === team.commanderId && loads[mc._id] < 5,
        ) || commanders.find((mc) => loads[mc._id] < 5);
      if (!commander)
        fail(
          "Each MC can lead up to five crews. Add another active MC before publishing more crews.",
          409,
        );
      team.commanderId = commander._id;
      team.commanderName = commander.name;
      loads[commander._id]++;
    }
    const publication = {
      id: pubId,
      version: g.publications.length + 1,
      rows: copy(reviewed),
      teams,
      by: actor._id,
      name: actor.name,
      at: ctx.at,
      reason: reason(b),
      policy: g.policy,
    };
    g.publications.push(publication);
    await event(ctx, "FLIGHT_RESULTS_PUBLISHED", {
      publicationId: pubId,
      version: publication.version,
      count: reviewed.length,
      policy: g.policy,
    });
    return;
  }
  if (ctx.action === "flight-release-phase-two") {
    const pub = g.publications.at(-1);
    if (!pub || b.publicationId !== pub.id)
      fail("Publish the current cohort results before releasing Phase 2.", 409);
    const existing = g.releases.find((r) => r.publicationId === pub.id);
    if (existing) return { releaseId: existing.id, alreadyReleased: true };
    if (
      !pub.rows.every((row) =>
        rows.some(
          (r) =>
            r.userId === row.userId &&
            r.digest === row.digest &&
            r.status === "REVIEWED",
        ),
      )
    )
      fail(
        "Published results changed. Review and publish the updated players before release.",
        409,
      );
    const commanders = [...new Set(pub.teams.map((t) => t.commanderId))];
    const active = await models.User.countDocuments({
      ...rosterQuery(ctx.cohortId),
      _id: { $in: commanders },
      role: "MISSION_COMMANDER",
    }).session(ctx.session);
    if (active !== commanders.length)
      fail(
        "A reviewing MC is no longer active in this cohort. Review the affected players again.",
        409,
      );
    const release = {
      id: randomUUID(),
      publicationId: pub.id,
      version: pub.version,
      teams: copy(pub.teams),
      by: actor._id,
      name: actor.name,
      at: ctx.at,
      reason: reason(b),
    };
    for (const team of release.teams) {
      await models.Team.create(
        [
          {
            _id: team.id,
            cohortId: ctx.cohortId,
            name: team.name,
            code: `WILD-${team.id.slice(-8)}`,
            commanderId: team.commanderId,
            color: "#b5d68a",
          },
        ],
        { session: ctx.session },
      );
      const assigned = await models.User.updateMany(
        { _id: { $in: team.members }, ...rosterQuery(ctx.cohortId) },
        {
          $set: { teamId: team.id },
          $unset: { teamRoleCode: 1, assignment: 1, roleRotation: 1 },
        },
        { session: ctx.session },
      );
      if (assigned.matchedCount !== team.members.length)
        fail(
          "The active roster changed. Publish the updated crews before release.",
          409,
        );
      for (const id of team.members)
        g.entries[id] = {
          teamId: team.id,
          publicationId: pub.id,
          releasedAt: ctx.at,
          by: actor._id,
        };
    }
    g.releases.push(release);
    await event(ctx, "PHASE_TWO_RELEASED", release);
    return { releaseId: release.id };
  }
  fail("Unknown flight release action.", 404);
}
