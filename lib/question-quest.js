import { randomUUID, createHash } from "node:crypto";
import { models, connect, transaction } from "./db.js";
import { cohortOf, permitted } from "./access-scope.js";
import { publishedTeamRoster } from "./phase-two-roster.js";
import { day } from "./pilot-calendar.js";
import { calendarDay } from "./working-calendar-rules.js";
import { scheduledBaseline } from "./day-one-policy.js";
import {
  resultActions,
  questResultAction,
  questPublicResults,
} from "./question-quest-results.js";
import {
  QUEST_POLICY,
  questRequire as need,
  questWeek,
  questText,
  baselineReady,
  questJudgement,
} from "./question-quest-rules.js";

const CC = "CENTRE_COMMAND",
  MC = "MISSION_COMMANDER",
  PLAYER = "GAMER";
const releasedSprintStates = [
  "PREVIEW",
  "ACTIVE",
  "CLIENT_REVIEW",
  "ACCEPTED",
  "CLOSED",
];
const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const copy = (value) => JSON.parse(JSON.stringify(value));
const key = (cohortId, week) => JSON.stringify([cohortId, week]);
async function identity(actor, session) {
  const user = await models.User.findOne({
    _id: actor?._id,
    active: { $ne: false },
  })
    .session(session)
    .lean();
  need(
    user && [CC, MC, PLAYER].includes(user.role) && !actor?.mustChangePassword,
    "Please sign in with current account access.",
    401,
  );
  need(
    cohortOf(user) === cohortOf(actor) &&
      user.role === actor.role &&
      (actor.authVersion ?? 1) === (user.authVersion ?? 1),
    "Account access changed. Refresh your workspace.",
    403,
  );
  need(
    permitted(user, "game:write"),
    "Question Quest is outside your assigned permissions.",
    403,
  );
  return user;
}
async function audit(ctx, kind, details) {
  await models.WeekOneEvent.create(
    [
      {
        _id: randomUUID(),
        cohortId: ctx.cohortId,
        actorId: ctx.user._id,
        kind: `QUEST_${kind}`,
        createdAt: ctx.now,
        details,
      },
    ],
    { session: ctx.session },
  );
}
async function baseline(ctx, userId = ctx.user._id) {
  return models.DayOneRecord.findOne({
    cohortId: ctx.cohortId,
    userId,
  }).session(ctx.session);
}
async function staff(ctx, id, role = MC) {
  const user = await models.User.findOne({
    _id: id,
    active: { $ne: false },
    role,
  })
    .session(ctx.session)
    .lean();
  need(
    user && cohortOf(user) === ctx.cohortId && permitted(user, "game:write"),
    "Assign current authorized staff in this cohort.",
    403,
  );
  return user;
}
// Read saved releases only. No programme, roster, deadline or assignment is written here.
async function source(ctx, week, body = {}) {
  const program = await models.WeekOneProgram.findById(ctx.cohortId)
    .session(ctx.session)
    .lean();
  need(
    program?.data?.progressionMode === "SCHEDULED",
    "Quest requires an explicitly scheduled six-week programme.",
  );
  let groups, calendar, from, to, reference;
  if (week === 1) {
    const release = await models.WeekOneRelease.findById(ctx.cohortId)
      .session(ctx.session)
      .lean();
    const first = release?.days?.[0];
    need(
      ["OPEN", "CLOSED"].includes(first?.state) && first.content,
      "Release the scheduled baseline before preparing Quest.",
    );
    const config = first.content;
    need(
      scheduledBaseline(config),
      "This released baseline has no supported independent Quest seal policy.",
    );
    const research = config.researchGroups;
    groups = research?.length
      ? research.map((g, i) => ({ ...g, id: g.id || `research-${i + 1}` }))
      : program.data.groups;
    need(
      groups?.length,
      "CC must save the temporary research/groups before preparing Quest.",
    );
    calendar = {
      ...program.data.settings?.calendar,
      timeZone: config.timeZone,
      weekdays: config.weekdays || program.data.settings?.calendar?.weekdays,
      holidays: config.holidays || program.data.settings?.calendar?.holidays,
    };
    from = config.day;
    to = new Date(Date.parse(`${from}T12:00:00Z`) + 6 * 86400000)
      .toISOString()
      .slice(0, 10);
    reference = {
      kind: research?.length ? "RESEARCH_GROUPS" : "TEMPORARY_GROUPS",
      releaseRevision: release.revision,
      configVersion: config.version,
      programVersion: program.version,
    };
  } else {
    const sprint = await models.PilotSprint.findOne({
      _id: body.sprintId,
      cohortId: ctx.cohortId,
      "data.number": week - 1,
    })
      .session(ctx.session)
      .lean();
    need(
      sprint && releasedSprintStates.includes(sprint.state),
      "Choose the saved, loaded sprint for this programme week.",
    );
    const roster = publishedTeamRoster(program.data);
    need(
      roster?.teams?.length,
      "Formal team publication is required before Quest Week 2 onward.",
    );
    groups = sprint.data.teams.map((t) => {
      const approved = roster.teams.find((g) => g.id === t.teamId);
      need(
        approved &&
          [...approved.members].sort().join() === [...t.members].sort().join(),
        "Review the saved sprint and approved roster before preparing Quest.",
      );
      return {
        id: t.teamId,
        name: approved.name || t.teamId,
        members: t.members,
        commanderId: t.commanderId,
      };
    });
    calendar = sprint.data.calendar;
    from = day(sprint.data.kickoffStart, calendar);
    to = day(sprint.data.dueAt, calendar);
    reference = {
      kind: "FORMAL_TEAMS",
      sprintId: sprint._id,
      sprintVersion: sprint.version,
      programVersion: program.version,
    };
  }
  need(
    calendar?.timeZone && from && to,
    "The released programme needs a saved calendar.",
  );
  const seen = new Set();
  groups = await Promise.all(
    groups.map(async (g) => {
      need(
        typeof g.id === "string" &&
          Array.isArray(g.members) &&
          g.members.length > 0,
        "Invalid saved group.",
      );
      for (const id of g.members) {
        need(!seen.has(id), "A player appears in more than one saved group.");
        seen.add(id);
        const member = await models.User.findOne({
          _id: id,
          active: { $ne: false },
          role: PLAYER,
        })
          .session(ctx.session)
          .lean();
        need(
          member && cohortOf(member) === ctx.cohortId,
          "Saved group contains an unavailable player.",
        );
      }
      const commanderId = week === 1 ? body.groupMCs?.[g.id] : g.commanderId;
      await staff(ctx, commanderId);
      return {
        id: g.id,
        name: g.name || g.id,
        members: [...g.members],
        commanderId,
      };
    }),
  );
  return {
    groups,
    calendar: copy(calendar),
    from,
    to,
    reference,
    sourceHash: digest({ groups, calendar, from, to, reference }),
  };
}
async function weekRecord(ctx, week) {
  const record = await models.QuestWeek.findOne({
    cohortId: ctx.cohortId,
    week,
  }).session(ctx.session);
  need(
    record?.data?.policy === QUEST_POLICY,
    "Question Quest has not been configured for this week.",
    404,
  );
  return record;
}
async function groupAccess(ctx, w, groupId) {
  const group = w.data.groups.find((g) => g.id === groupId);
  const commanderId = w.data.staffAssignments?.[groupId] || group?.commanderId;
  need(
    group &&
      (ctx.user.role === CC ||
        (ctx.user.role === MC && commanderId === ctx.user._id) ||
        (ctx.user.role === PLAYER && group.members.includes(ctx.user._id))),
    "Outside your private Question Quest scope.",
    403,
  );
  if (ctx.user.role === MC && w.week > 1) {
    const team = await models.Team.findOne({
      _id: group.id,
      commanderId: ctx.user._id,
    })
      .session(ctx.session)
      .lean();
    need(
      team && cohortOf(team) === ctx.cohortId,
      "Current formal-team staff assignment is required.",
      403,
    );
  }
  return group;
}
async function entryGate(ctx, w) {
  if (ctx.user.role !== PLAYER) return;
  need(
    ctx.user.teamMembershipStatus !== "DISCONTINUED",
    "Current programme membership is required.",
    403,
  );
  need(
    w.data.groups.some((g) => g.members.includes(ctx.user._id)),
    "You are outside this week's approved roster.",
    403,
  );
  const record = await baseline(ctx);
  need(
    record && baselineReady(record.data),
    "Seal the baseline and obtain CC usability verification before entering Quest.",
    403,
  );
  await staff(ctx, record.data.verification.actorId, CC);
  if (ctx.session) {
    // Serialize a Quest write with baseline sealing/verification changes without
    // moving its assessment version, timer, submission or historical result.
    const lock = await models.DayOneRecord.updateOne(
      { _id: record._id, version: record.version },
      { $inc: { questAccessRevision: 1 } },
      { session: ctx.session },
    );
    need(
      lock.matchedCount === 1,
      "Baseline access changed. Refresh before continuing.",
    );
  }
}
function writable(w, now) {
  const date = day(now, w.data.calendar);
  need(
    w.state === "OPEN" &&
      date >= w.data.from &&
      date <= w.data.to &&
      calendarDay(w.data.calendar, date).working,
    "This Quest week is not open on the configured working date.",
  );
}
async function saveWeek(ctx, w) {
  w.version++;
  w.markModified("data");
  await w.save({ session: ctx.session });
}
export async function questAction(actor, action, body = {}, now = new Date()) {
  await connect();
  // Lazy model registration/index initialization stays on the authorized tenant connection.
  await Promise.all([
    models.QuestWeek.init(),
    models.QuestQuestion.init(),
    models.QuestWall.init(),
  ]);
  try {
    return await transaction(async (session) => {
      const user = await identity(actor, session),
        ctx = { user, cohortId: cohortOf(user), session, now };
      if (action === "seal-baseline") {
        need(
          user.role === PLAYER,
          "Only the baseline's author can seal it.",
          403,
        );
        const program = await models.WeekOneProgram.findById(ctx.cohortId)
          .session(session)
          .lean();
        need(
          program?.data?.progressionMode === "SCHEDULED",
          "Quest sealing is scoped to scheduled six-week baselines.",
        );
        need(
          await models.QuestWeek.exists({
            cohortId: ctx.cohortId,
            "data.policy": QUEST_POLICY,
          }).session(session),
          "CC must configure Quest before a baseline can be sealed for it.",
        );
        const record = await baseline(ctx),
          revision = record?.data?.submissions?.at(-1);
        need(
          record && revision && scheduledBaseline(record.data.config),
          "Submit the scheduled independent baseline before sealing.",
        );
        if (record.data.questSeal?.revision === revision.id)
          return { success: true };
        need(
          body.version === record.version,
          "The baseline changed. Refresh before sealing.",
        );
        record.data.questSeal = {
          revision: revision.id,
          by: user._id,
          at: now.toISOString(),
        };
        record.version++;
        record.markModified("data");
        await record.save({ session });
        await audit(ctx, "BASELINE_SEALED", {
          userId: user._id,
          revision: revision.id,
        });
        return { success: true };
      }
      const week = questWeek(body.week);
      if (action === "prepare") {
        need(user.role === CC, "Only CC prepares Question Quest.", 403);
        const previous = await models.QuestWeek.findOne({
          cohortId: ctx.cohortId,
          week,
        }).session(session);
        need(
          !previous ||
            (previous.state === "PREPARED" &&
              previous.version === body.version),
          "This week's roster is already released or changed; it cannot be silently replaced.",
        );
        const snapshot = await source(ctx, week, body);
        if (previous) {
          const reason = questText(body.reason, "Preparation revision reason");
          await audit(ctx, "PREPARATION_REVISED", {
            week,
            previous: copy(previous.data),
            reason,
          });
          previous.data = {
            policy: QUEST_POLICY,
            ...snapshot,
            preparedBy: user._id,
            preparedAt: now.toISOString(),
          };
          await saveWeek(ctx, previous);
        } else
          await models.QuestWeek.create(
            [
              {
                _id: key(ctx.cohortId, week),
                cohortId: ctx.cohortId,
                week,
                state: "PREPARED",
                version: 0,
                data: {
                  policy: QUEST_POLICY,
                  ...snapshot,
                  preparedBy: user._id,
                  preparedAt: now.toISOString(),
                },
              },
            ],
            { session },
          );
        await audit(ctx, "PREPARED", { week, sourceHash: snapshot.sourceHash });
        return { success: true };
      }
      const w = await weekRecord(ctx, week);
      if (resultActions.has(action))
        return questResultAction(ctx, w, action, body, {
          saveWeek,
          audit,
          groupAccess,
        });
      if (action === "assign-mc") {
        need(
          user.role === CC && w.state !== "FINALIZED",
          "CC manages private-queue staffing before finalization.",
          403,
        );
        need(
          body.version === w.version,
          "The Quest week changed. Refresh before assigning staff.",
        );
        const group = w.data.groups.find((g) => g.id === body.groupId);
        need(group, "Choose a saved Quest group.", 404);
        await staff(ctx, body.commanderId);
        if (week > 1) {
          const team = await models.Team.findOne({
            _id: group.id,
            commanderId: body.commanderId,
          })
            .session(session)
            .lean();
          need(
            team && cohortOf(team) === ctx.cohortId,
            "Use the current authorized formal-team MC.",
            403,
          );
        }
        const previous =
          w.data.staffAssignments?.[group.id] || group.commanderId;
        w.data.staffAssignments = {
          ...w.data.staffAssignments,
          [group.id]: body.commanderId,
        };
        await saveWeek(ctx, w);
        await audit(ctx, "MC_ASSIGNED", {
          week,
          groupId: group.id,
          previous,
          commanderId: body.commanderId,
          reason: questText(body.reason, "Staff assignment reason"),
        });
        return { success: true };
      }
      if (["open", "close"].includes(action)) {
        need(
          user.role === CC,
          "Only CC releases or closes Question Quest.",
          403,
        );
        need(
          body.version === w.version,
          "The week changed. Refresh before releasing.",
        );
        if (action === "open") {
          need(w.state === "PREPARED", "Only a prepared week can open.");
          const latest = await source(ctx, week, {
            sprintId: w.data.reference.sprintId,
            groupMCs: Object.fromEntries(
              w.data.groups.map((g) => [
                g.id,
                w.data.staffAssignments?.[g.id] || g.commanderId,
              ]),
            ),
          });
          need(
            latest.sourceHash === w.data.sourceHash,
            "Programme/group source changed. Prepare a reviewed configuration before release.",
          );
          need(
            !(await models.QuestWeek.exists({
              cohortId: ctx.cohortId,
              state: "OPEN",
            }).session(session)),
            "Close the existing Quest week first.",
          );
          w.state = "OPEN";
          w.data.openedAt = now.toISOString();
          w.data.openedBy = user._id;
        } else {
          need(w.state === "OPEN", "Only an open week can close.");
          w.state = "CLOSED";
          w.data.closedAt = now.toISOString();
          w.data.closedBy = user._id;
        }
        await saveWeek(ctx, w);
        await audit(ctx, action.toUpperCase(), {
          week,
          reason: questText(body.reason, "Release/closure reason"),
        });
        return { success: true };
      }
      await entryGate(ctx, w);
      if (action === "submit") {
        need(
          user.role === PLAYER,
          "Only players author private Quest questions.",
          403,
        );
        const group = w.data.groups.find((g) => g.members.includes(user._id));
        await groupAccess(ctx, w, group?.id);
        const entryKind = body.entryKind;
        need(
          ["HELP", "COMPETITION"].includes(entryKind),
          "Choose help or competition.",
          400,
        );
        const text = questText(body.text, "Question", 10, 6000),
          requestId = questText(body.requestId, "Request identity", 8, 100);
        const payloadHash = digest({ week, entryKind, text });
        const previous = await models.QuestQuestion.findOne({
          cohortId: ctx.cohortId,
          gamerId: user._id,
          requestId,
        })
          .session(session)
          .lean();
        if (previous) {
          need(
            previous.payloadHash === payloadHash,
            "This request identity was already used for another question.",
          );
          return { success: true, id: previous._id };
        }
        writable(w, now);
        // Serialize quota decisions with week closure and competing submissions; transactional retries re-count.
        await saveWeek(ctx, w);
        let slot;
        if (entryKind === "COMPETITION") {
          const used = await models.QuestQuestion.countDocuments({
            cohortId: ctx.cohortId,
            week,
            gamerId: user._id,
            entryKind,
          }).session(session);
          need(
            used < 2,
            "Both weekly competition slots are used. You can still ask private help questions.",
          );
          slot = used + 1;
        }
        const recent = await models.QuestQuestion.countDocuments({
          cohortId: ctx.cohortId,
          gamerId: user._id,
          createdAt: { $gte: new Date(+now - 60000) },
        }).session(session);
        need(recent < 10, "Please wait before sending more questions.", 429);
        const id = randomUUID();
        await models.QuestQuestion.create(
          [
            {
              _id: id,
              cohortId: ctx.cohortId,
              week,
              gamerId: user._id,
              groupId: group.id,
              entryKind,
              ...(slot ? { slot } : {}),
              requestId,
              payloadHash,
              createdAt: now,
              version: 0,
              data: {
                text,
                rosterHash: w.data.sourceHash,
                replies: [],
                judgements: [],
              },
            },
          ],
          { session },
        );
        await audit(ctx, "SUBMITTED", {
          week,
          id,
          userId: user._id,
          entryKind,
          slot,
        });
        return { success: true, id };
      }
      need(
        ["judge", "correct", "reply"].includes(action),
        "Unknown Question Quest action.",
        400,
      );
      const q = await models.QuestQuestion.findOne({
        _id: body.id,
        cohortId: ctx.cohortId,
        week,
      }).session(session);
      need(q, "Question not found.", 404);
      await groupAccess(ctx, w, q.groupId);
      need(
        user.role !== PLAYER || q.gamerId === user._id,
        "Only the author can access this private question.",
        403,
      );
      need(
        w.state !== "FINALIZED",
        "Finalized results are locked. CC must reopen the named entries for an audited correction.",
      );
      if (w.state === "UNDER_REVIEW")
        need(
          action === "correct" && w.data.reopen?.questionIds.includes(q._id),
          "Reopened results allow only CC corrections to the named affected entries.",
        );
      need(
        q.version === body.version,
        "This question changed. Refresh before saving.",
      );
      if (action === "reply") {
        need(
          w.state === "OPEN" || w.state === "CLOSED",
          "This question is not open for follow-up.",
        );
        need(
          q.data.replies.length < 100,
          "This thread is full. Start a new private help question.",
        );
        const mode = body.mode || "TEXT";
        need(
          ["TEXT", "ONE_TO_ONE_NOTE"].includes(mode) &&
            (mode === "TEXT" || user.role !== PLAYER),
          "Only authorized staff can document a private 1:1.",
          403,
        );
        q.data.replies.push({
          id: randomUUID(),
          by: user._id,
          role: user.role,
          mode,
          at: now.toISOString(),
          text: questText(body.text, "Private reply", 1, 4000),
        });
      } else {
        need(
          q.entryKind === "COMPETITION",
          "Help questions do not consume competition slots or receive points.",
        );
        need(
          action === "judge" ? user.role === MC : user.role === CC,
          "MC judges; CC records corrections.",
          403,
        );
        need(
          action !== "judge" || !q.data.judgements.length,
          "Use an audited CC correction for an existing judgement.",
        );
        need(
          action !== "correct" || q.data.judgements.length > 0,
          "MC must judge the question before a CC correction.",
        );
        need(
          q.data.judgements.length < 100,
          "Judgement history is full. Contact CC.",
        );
        const judgement = {
          ...questJudgement(week, body),
          by: user._id,
          at: now.toISOString(),
          operation: action,
        };
        q.data.judgements.push(judgement);
        q.data.award = judgement;
        w.data.resultReview = null;
      }
      // Shares a write lock with closure/future finalization, without altering baseline evidence.
      await saveWeek(ctx, w);
      q.version++;
      q.markModified("data");
      await q.save({ session });
      await audit(ctx, action.toUpperCase(), {
        week,
        id: q._id,
        version: q.version,
      });
      return { success: true, id: q._id };
    });
  } catch (error) {
    if (error.code === 11000)
      throw Object.assign(
        new Error(
          "A concurrent Quest request was saved. Refresh and retry the same request.",
        ),
        { status: 409 },
      );
    throw error;
  }
}

export async function questSnapshot(actor, query = {}, now = new Date()) {
  await connect();
  const user = await identity(actor, null),
    ctx = { user, cohortId: cohortOf(user), session: null, now };
  const requested =
    query.week === undefined ? null : questWeek(Number(query.week));
  const all = await models.QuestWeek.find({ cohortId: ctx.cohortId })
    .select(
      "week state version data.policy data.groups data.staffAssignments data.calendar data.from data.to",
    )
    .sort({ week: 1 })
    .lean();
  const week =
    requested ||
    all.find((w) => w.state === "OPEN")?.week ||
    all.at(-1)?.week ||
    1;
  const selected = all.find((w) => w.week === week),
    cc = user.role === CC;
  const response = {
    week,
    weeks: all.map((w) => ({ week: w.week, state: w.state })),
    questions: [],
    state: selected?.state || "UNCONFIGURED",
    canPrepare: cc,
  };
  if (!selected && !cc) return response;
  // No question text, staff reply or coaching content before baseline clearance, including historical weeks.
  const own = user.role === PLAYER ? await baseline(ctx) : null;
  if (user.role === PLAYER) {
    response.baseline = {
      version: own?.version,
      submitted: Boolean(own?.data?.submissions?.length),
      sealed: Boolean(own?.data?.questSeal),
      ready: false,
    };
    try {
      if (selected) await entryGate(ctx, selected);
      else need(baselineReady(own?.data), "Baseline pending.");
      response.baseline.ready = true;
    } catch (error) {
      if (![403, 409].includes(error.status)) throw error;
      response.state = "BASELINE_PENDING";
      return response;
    }
  }
  if (!selected) {
    if (cc) {
      const program = await models.WeekOneProgram.findById(ctx.cohortId).lean();
      if (program?.data?.progressionMode !== "SCHEDULED") {
        response.canPrepare = false;
        return response;
      }
      const release = await models.WeekOneRelease.findById(ctx.cohortId).lean();
      const groups =
        release?.days?.[0]?.content?.researchGroups ||
        program?.data?.groups ||
        [];
      response.preparationGroups = groups.map((g, i) => ({
        id: g.id || `research-${i + 1}`,
        name: g.name || `Research group ${i + 1}`,
      }));
      response.commanders = await models.User.find({
        role: MC,
        active: { $ne: false },
        ...(ctx.cohortId === "alpha"
          ? {
              $or: [
                { cohortId: "alpha" },
                { cohortId: { $exists: false } },
                { cohortId: null },
              ],
            }
          : { cohortId: ctx.cohortId }),
      })
        .select("_id name")
        .lean();
      response.sprints = await models.PilotSprint.find({
        cohortId: ctx.cohortId,
        state: { $in: releasedSprintStates },
      })
        .select("_id data.number")
        .lean();
    }
    return response;
  }
  response.results = await questPublicResults(ctx, selected);
  response.version = selected.version;
  response.today = day(now, selected.data.calendar);
  response.timeZone = selected.data.calendar.timeZone;
  if (query.resultsOnly) return response;
  const groups = [];
  for (const group of selected.data.groups) {
    try {
      await groupAccess(ctx, selected, group.id);
      groups.push(group);
    } catch (error) {
      if (error.status !== 403) throw error;
    }
  }
  need(
    groups.length,
    "No private Quest group is assigned to you for this week.",
    403,
  );
  response.version = selected.version;
  response.groups = groups.map((g) => ({ id: g.id, name: g.name }));
  if (cc)
    response.commanders = await models.User.find({
      role: MC,
      active: { $ne: false },
      ...(ctx.cohortId === "alpha"
        ? {
            $or: [
              { cohortId: "alpha" },
              { cohortId: { $exists: false } },
              { cohortId: null },
            ],
          }
        : { cohortId: ctx.cohortId }),
    })
      .select("_id name")
      .lean();
  if (cc && selected.state === "PREPARED") {
    const saved = await models.QuestWeek.findOne({
      cohortId: ctx.cohortId,
      week,
    })
      .select("data.reference")
      .lean();
    response.groupMCs = Object.fromEntries(
      selected.data.groups.map((g) => [
        g.id,
        selected.data.staffAssignments?.[g.id] || g.commanderId,
      ]),
    );
    response.sprintId = saved.data.reference.sprintId;
  }
  response.timeZone = selected.data.calendar.timeZone;
  response.canSubmit =
    selected.state === "OPEN" &&
    day(now, selected.data.calendar) >= selected.data.from &&
    day(now, selected.data.calendar) <= selected.data.to &&
    calendarDay(selected.data.calendar, day(now, selected.data.calendar))
      .working;
  const filter = {
    cohortId: ctx.cohortId,
    week,
    groupId: { $in: groups.map((g) => g.id) },
    ...(user.role === PLAYER ? { gamerId: user._id } : {}),
  };
  if (query.before) {
    need(
      typeof query.before === "string" && /^[\w-]{1,100}$/.test(query.before),
      "Invalid question cursor.",
      400,
    );
    const cursor = await models.QuestQuestion.findOne({
      ...filter,
      _id: query.before,
    })
      .select("createdAt")
      .lean();
    need(cursor, "Cursor outside your scope.", 404);
    filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
    ];
  }
  const rows = await models.QuestQuestion.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(31)
    .lean();
  response.next = rows.length > 30 ? rows[29]._id : null;
  response.questions = rows.slice(0, 30).map((q) => ({
    id: q._id,
    week: q.week,
    gamerId: q.gamerId,
    groupId: q.groupId,
    entryKind: q.entryKind,
    slot: q.slot,
    version: q.version,
    createdAt: q.createdAt,
    text: q.data.text,
    replies: q.data.replies,
    award: q.data.award || null,
    judgements: q.data.judgements,
  }));
  if (user.role === PLAYER)
    response.slotsUsed = await models.QuestQuestion.countDocuments({
      cohortId: ctx.cohortId,
      week,
      gamerId: user._id,
      entryKind: "COMPETITION",
    });
  return response;
}
