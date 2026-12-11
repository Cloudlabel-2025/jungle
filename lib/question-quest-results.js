import { createHash, randomUUID } from "node:crypto";
import { models } from "./db.js";
import { cohortOf, permitted } from "./access-scope.js";
import { publishedTeamRoster } from "./phase-two-roster.js";
import { day } from "./pilot-calendar.js";
import { calendarDay } from "./working-calendar-rules.js";
import { questRequire as need, questText } from "./question-quest-rules.js";
import {
  weeklyQuestStandings,
  cumulativeQuestStandings,
} from "./question-quest-standings.js";
const CC = "CENTRE_COMMAND",
  MC = "MISSION_COMMANDER";
const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const plain = (value) => JSON.parse(JSON.stringify(value));
async function recordChampionship(ctx) {
  // Share the Week 6 write fence so simultaneous finalizations of different
  // weeks cannot both miss the transition to a fully finalized championship.
  await models.QuestWeek.updateOne(
    { cohortId: ctx.cohortId, week: 6 },
    { $inc: { version: 1 } },
    { session: ctx.session },
  );
  const weeks = await models.QuestWeek.find({
    cohortId: ctx.cohortId,
    "data.policy": "scheduled-quest-v1",
  })
    .sort({ week: 1 })
    .session(ctx.session);
  if (weeks.length !== 6 || weeks.some((w) => w.state !== "FINALIZED"))
    return null;
  const last = weeks.at(-1);
  last.data.championships ||= [];
  need(
    last.data.championships.length < 100,
    "Championship history is full. Contact CC.",
  );
  const revision = last.data.championships.length + 1;
  last.data.championships.push({
    revision,
    at: ctx.now.toISOString(),
    by: ctx.user._id,
    weekRevisions: weeks.map((w) => ({
      week: w.week,
      revision: w.data.finalizations.at(-1).revision,
    })),
    standings: cumulativeQuestStandings(
      weeks.map((w) => w.data.finalizations.at(-1).result),
    ),
  });
  last.markModified("data");
  await last.save({ session: ctx.session });
  return revision;
}
async function questions(ctx, w) {
  return models.QuestQuestion.find({
    cohortId: ctx.cohortId,
    week: w.week,
    entryKind: "COMPETITION",
  })
    .select("gamerId groupId slot data.award data.judgements")
    .sort({ _id: 1 })
    .session(ctx.session)
    .lean();
}
async function standings(ctx, w) {
  const rows = await questions(ctx, w);
  const users = await models.User.find({
    _id: { $in: w.data.groups.flatMap((g) => g.members) },
  })
    .select("_id name")
    .session(ctx.session)
    .lean();
  const result = weeklyQuestStandings(
    w.week,
    w.data.groups,
    rows,
    Object.fromEntries(users.map((u) => [u._id, u.name])),
  );
  const fingerprint = hash({
    roster: w.data.groups,
    rows: rows.map((q) => ({
      id: q._id,
      gamerId: q.gamerId,
      groupId: q.groupId,
      slot: q.slot,
      award: q.data.award || null,
    })),
  });
  return { result, fingerprint };
}
async function membership(ctx, w) {
  const program = await models.WeekOneProgram.findById(ctx.cohortId)
    .session(ctx.session)
    .lean();
  let current;
  if (w.week === 1) {
    const release = await models.WeekOneRelease.findById(ctx.cohortId)
      .session(ctx.session)
      .lean();
    current =
      w.data.reference?.kind === "RESEARCH_GROUPS"
        ? release?.days?.[0]?.content?.researchGroups
        : program?.data?.groups;
  } else current = publishedTeamRoster(program?.data)?.teams;
  need(
    current?.length,
    "The current roster source is unavailable. Resolve it before reviewing final results.",
  );
  const normalize = (groups) =>
    groups
      .map((g) => ({ id: g.id, members: [...g.members].sort() }))
      .sort((a, b) => a.id.localeCompare(b.id));
  const saved = normalize(w.data.groups),
    latest = normalize(current);
  return {
    changed: hash(saved) !== hash(latest),
    current: latest,
    fingerprint: hash(latest),
    pinned: saved,
  };
}
async function recipients(ctx, w) {
  const cohortWeeks = await models.QuestWeek.find({
    cohortId: ctx.cohortId,
    "data.policy": "scheduled-quest-v1",
  })
    .select("data.groups data.staffAssignments")
    .session(ctx.session)
    .lean();
  const ids = [
    ...new Set(
      cohortWeeks.flatMap((week) =>
        week.data.groups.flatMap((g) => [
          ...g.members,
          week.data.staffAssignments?.[g.id] || g.commanderId,
        ]),
      ),
    ),
  ];
  const users = await models.User.find({
    active: { $ne: false },
    $or: [{ _id: { $in: ids } }, { role: CC }],
  })
    .session(ctx.session)
    .lean();
  return users
    .filter((u) => cohortOf(u) === ctx.cohortId && permitted(u, "game:write"))
    .map((u) => u._id);
}
export const resultActions = new Set([
  "select-wall",
  "review-results",
  "finalize",
  "reopen-results",
]);
export async function questResultAction(
  ctx,
  w,
  action,
  body,
  { saveWeek, audit, groupAccess },
) {
  const expected = body.weekVersion ?? body.version;
  need(
    expected === w.version,
    "The Quest week changed. Refresh before publishing results.",
  );
  if (action === "select-wall") {
    need(
      ctx.user.role === MC,
      "Only the assigned MC selects Question of the Day.",
      403,
    );
    need(
      w.state === "OPEN",
      "Select Question of the Day during the open week.",
    );
    const date = day(ctx.now, w.data.calendar);
    need(
      date >= w.data.from &&
        date <= w.data.to &&
        calendarDay(w.data.calendar, date).working,
      "Select the wall question on a configured working date.",
    );
    const q = await models.QuestQuestion.findOne({
      _id: body.id,
      cohortId: ctx.cohortId,
      week: w.week,
      entryKind: "COMPETITION",
    })
      .session(ctx.session)
      .lean();
    need(
      q?.data?.award,
      "Judge a competition question before selecting it for the wall.",
    );
    await groupAccess(ctx, w, q.groupId);
    need(
      q.version === body.questionVersion,
      "The question changed. Refresh before selection.",
    );
    const existing = await models.QuestWall.findOne({
      cohortId: ctx.cohortId,
      week: w.week,
      dayKey: date,
    }).session(ctx.session);
    need(
      existing
        ? body.wallVersion === existing.version
        : body.wallVersion === undefined || body.wallVersion === null,
      "The daily selection changed. Review the existing selection before replacing it.",
    );
    const selection = {
      by: ctx.user._id,
      at: ctx.now.toISOString(),
      questionId: q._id,
      questionVersion: q.version,
      reason: questText(body.reason, "Selection/replacement reason"),
    };
    if (existing) {
      existing.data.history.push(existing.data.selection);
      existing.data.selection = selection;
      existing.questionId = q._id;
      existing.version++;
      need(
        existing.data.history.length <= 100,
        "Daily selection history is full.",
      );
      existing.markModified("data");
      await existing.save({ session: ctx.session });
    } else
      await models.QuestWall.create(
        [
          {
            _id: randomUUID(),
            cohortId: ctx.cohortId,
            week: w.week,
            dayKey: date,
            questionId: q._id,
            version: 0,
            data: { selection, history: [] },
          },
        ],
        { session: ctx.session },
      );
    await saveWeek(ctx, w);
    await audit(ctx, "WALL_SELECTED", {
      week: w.week,
      dayKey: date,
      id: q._id,
    });
    return { success: true };
  }
  need(
    ctx.user.role === CC,
    "Only CC reviews, finalizes or reopens Quest results.",
    403,
  );
  const reason = questText(body.reason, "Result decision reason");
  if (action === "reopen-results") {
    need(
      w.state === "FINALIZED" && w.data.finalizations?.length,
      "Only finalized results can be reopened.",
    );
    const ids = body.questionIds;
    need(
      Array.isArray(ids) &&
        ids.length > 0 &&
        ids.length <= 100 &&
        new Set(ids).size === ids.length &&
        ids.every((id) => typeof id === "string"),
      "Name 1–100 distinct affected competition entries.",
      400,
    );
    const count = await models.QuestQuestion.countDocuments({
      _id: { $in: ids },
      cohortId: ctx.cohortId,
      week: w.week,
      entryKind: "COMPETITION",
      "data.award": { $exists: true },
    }).session(ctx.session);
    need(
      count === ids.length,
      "Affected entries must be judged competition questions in this week.",
    );
    const last = w.data.finalizations.at(-1);
    w.state = "UNDER_REVIEW";
    w.data.resultReview = null;
    w.data.reopen = {
      questionIds: [...ids],
      reason,
      by: ctx.user._id,
      at: ctx.now.toISOString(),
      priorRevision: last.revision,
    };
    await saveWeek(ctx, w);
    await audit(ctx, "REOPENED", {
      week: w.week,
      revision: last.revision,
      questionIds: ids,
      reason,
      recipientIds: await recipients(ctx, w),
    });
    return { success: true };
  }
  need(
    ["CLOSED", "UNDER_REVIEW"].includes(w.state),
    "Close submissions before reviewing or finalizing results.",
  );
  const { result, fingerprint } = await standings(ctx, w),
    roster = await membership(ctx, w);
  need(
    result.pending === 0,
    "Judge all competition submissions before finalization review.",
  );
  if (action === "review-results") {
    need(
      !roster.changed || body.acceptPinnedRoster === true,
      "Membership changed. Explicitly review and retain the pinned award roster/denominators.",
    );
    w.data.resultReview = {
      by: ctx.user._id,
      at: ctx.now.toISOString(),
      reason,
      fingerprint,
      roster,
      acceptPinnedRoster: body.acceptPinnedRoster === true,
    };
    await saveWeek(ctx, w);
    await audit(ctx, "RESULTS_REVIEWED", {
      week: w.week,
      fingerprint,
      rosterChanged: roster.changed,
      reason,
    });
    return { success: true };
  }
  const review = w.data.resultReview;
  need(
    review?.by === ctx.user._id &&
      review.fingerprint === fingerprint &&
      review.roster.fingerprint === roster.fingerprint,
    "CC must review current awards and membership before finalizing. Obtain a fresh review if either changed.",
  );
  w.data.finalizations ||= [];
  need(
    w.data.finalizations.length < 100,
    "Finalization history is full. Contact CC.",
  );
  const { evidence, ...publicResult } = result;
  const revision = w.data.finalizations.length + 1;
  w.data.finalizations.push({
    revision,
    by: ctx.user._id,
    at: ctx.now.toISOString(),
    reason,
    fingerprint,
    result: publicResult,
    evidence,
    review: plain(review),
    ...(w.data.reopen ? { reopening: plain(w.data.reopen) } : {}),
  });
  w.state = "FINALIZED";
  w.data.reopen = null;
  w.data.resultReview = null;
  await saveWeek(ctx, w);
  const championshipRevision = await recordChampionship(ctx);
  await audit(ctx, "FINALIZED", {
    week: w.week,
    revision,
    championshipRevision,
    recipientIds: await recipients(ctx, w),
  });
  return { success: true, revision };
}
const publicDecision = (decision) => ({
  revision: decision.revision,
  at: decision.at,
  by: decision.by,
  result: decision.result,
});
export async function questPublicResults(ctx, w) {
  const weeks = await models.QuestWeek.find({
    cohortId: ctx.cohortId,
    "data.policy": "scheduled-quest-v1",
  })
    .sort({ week: 1 })
    .session(ctx.session)
    .lean();
  const live = [],
    confirmed = [];
  for (const week of weeks) {
    if (week.state === "PREPARED") continue;
    live.push((await standings(ctx, week)).result);
    const last = week.data.finalizations?.at(-1);
    if (last) confirmed.push(last.result);
  }
  const latest = weeks.find((x) => x.week === w.week);
  let membershipReview;
  if (
    ctx.user.role === CC &&
    ["CLOSED", "UNDER_REVIEW"].includes(latest?.state)
  ) {
    try {
      membershipReview = await membership(ctx, latest);
    } catch (error) {
      if (error.status !== 409) throw error;
      membershipReview = { unavailable: error.message };
    }
  }
  const current = live.find((x) => x.week === w.week);
  const wallRows = await models.QuestWall.find({
    cohortId: ctx.cohortId,
    week: w.week,
  })
    .sort({ dayKey: -1 })
    .session(ctx.session)
    .lean();
  const wall = [];
  for (const selection of wallRows) {
    const q = await models.QuestQuestion.findOne({
      _id: selection.questionId,
      cohortId: ctx.cohortId,
      week: w.week,
    })
      .select("gamerId groupId data.text data.award.points")
      .session(ctx.session)
      .lean();
    if (!q) continue;
    const author = await models.User.findById(q.gamerId)
      .select("name")
      .session(ctx.session)
      .lean();
    wall.push({
      dayKey: selection.dayKey,
      version: selection.version,
      questionId: q._id,
      text: q.data.text,
      author: { id: q.gamerId, name: author?.name || q.gamerId },
      group: {
        id: q.groupId,
        name: w.data.groups.find((g) => g.id === q.groupId)?.name || q.groupId,
      },
      points: q.data.award?.points || 0,
    });
  }
  return {
    weekly: current ? (({ evidence, ...result }) => result)(current) : null,
    wall,
    status: latest?.state,
    finalizations: (latest?.data?.finalizations || []).map(publicDecision),
    cumulative: {
      history: weeks.find((w) => w.week === 6)?.data?.championships || [],
      live: cumulativeQuestStandings(live),
      confirmed: cumulativeQuestStandings(confirmed),
      complete:
        weeks.length === 6 && weeks.every((w) => w.state === "FINALIZED"),
      underReview: weeks
        .filter((x) => x.state === "UNDER_REVIEW")
        .map((x) => x.week),
      finalizedWeeks: weeks
        .filter((x) => x.state === "FINALIZED")
        .map((x) => x.week),
    },
    ...(ctx.user.role === CC
      ? {
          review: latest?.data?.resultReview
            ? {
                at: latest.data.resultReview.at,
                by: latest.data.resultReview.by,
                rosterChanged: latest.data.resultReview.roster.changed,
              }
            : null,
          affectedQuestionIds: latest?.data?.reopen?.questionIds || [],
          membership: membershipReview,
        }
      : {}),
  };
}
export async function questNotices(user) {
  const rows = await models.WeekOneEvent.find({
    cohortId: cohortOf(user),
    kind: { $in: ["QUEST_REOPENED", "QUEST_FINALIZED"] },
    "details.recipientIds": user._id,
  })
    .select("_id kind createdAt details.week details.revision")
    .sort({ createdAt: -1, _id: -1 })
    .limit(50)
    .lean();
  return rows.map((row) => ({
    id: `quest:${row._id}`,
    week: row.details.week,
    revision: row.details.revision,
    underReview: row.kind === "QUEST_REOPENED",
    createdAt: row.createdAt,
  }));
}
