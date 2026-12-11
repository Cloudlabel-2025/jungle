import { randomUUID, createHash } from "node:crypto";
import { models, connect, transaction } from "./db.js";
import { cohortOf, permitted } from "./access-scope.js";
import { DISCUSSION_ONLY, discussionOnly } from "./discussion-identity.js";
import {
  questRequire as need,
  questWeek,
  questText,
  baselineReady,
  QUEST_POLICY,
} from "./question-quest-rules.js";
import { publishedTeamRoster } from "./phase-two-roster.js";
import { hashPassword } from "./password.js";
import { day, intervals } from "./pilot-calendar.js";
import { calendarDay } from "./working-calendar-rules.js";

const CC = "CENTRE_COMMAND",
  MC = "MISSION_COMMANDER",
  PLAYER = "GAMER";
async function verifierIds(cohortId, session) {
  const users = await models.User.find({ role: CC, active: { $ne: false } })
    .select("_id cohortId permissions")
    .session(session)
    .lean();
  return new Set(
    users
      .filter((u) => cohortOf(u) === cohortId && permitted(u, "game:write"))
      .map((u) => u._id),
  );
}
export const discussionChannel = (cohortId, week, groupId) =>
  `quest-room:${createHash("sha256")
    .update(JSON.stringify([cohortId, week, groupId]))
    .digest("hex")}`;
async function identity(actor, session) {
  const user = await models.User.findOne({
    _id: actor?._id,
    active: { $ne: false },
  })
    .session(session)
    .lean();
  need(
    user &&
      [CC, MC, PLAYER, DISCUSSION_ONLY].includes(user.role) &&
      user.role === actor.role &&
      cohortOf(user) === cohortOf(actor) &&
      (user.authVersion ?? 1) === (actor.authVersion ?? 1) &&
      !actor.mustChangePassword,
    "Current authenticated account access is required.",
    401,
  );
  if (discussionOnly(user)) {
    const credential = await models.Credential.findById(user._id)
      .session(session)
      .lean();
    need(
      credential?.mustChangePassword === false,
      "Set your permanent password before joining discussion.",
      403,
    );
  } else if (user.role !== PLAYER)
    need(
      permitted(user, "game:write") && permitted(user, "reports:read"),
      "Discussion is outside your delegated permissions.",
      403,
    );
  return user;
}
async function weekFor(cohortId, week, session) {
  const filter = {
    cohortId,
    "data.policy": QUEST_POLICY,
    state: { $in: ["OPEN", "CLOSED", "FINALIZED", "UNDER_REVIEW"] },
  };
  if (week !== undefined && week !== null && week !== "")
    filter.week = questWeek(Number(week));
  const row = await models.QuestWeek.findOne(filter)
    .sort({ week: -1 })
    .session(session)
    .lean();
  need(
    row,
    "CC must release a scheduled Quest week before opening its group discussions.",
    404,
  );
  return row;
}
async function assertBaseline(user, session, write = false) {
  need(
    user.teamMembershipStatus !== "DISCONTINUED",
    "Current programme membership is required.",
    403,
  );
  const record = await models.DayOneRecord.findOne({
    cohortId: cohortOf(user),
    userId: user._id,
  })
    .session(session)
    .lean();
  need(
    baselineReady(record?.data),
    "Seal the independent baseline and obtain CC usability verification before viewing coaching discussions.",
    403,
  );
  const verifier = await models.User.findOne({
    _id: record.data.verification.actorId,
    role: CC,
    active: { $ne: false },
  })
    .session(session)
    .lean();
  need(
    verifier &&
      cohortOf(verifier) === cohortOf(user) &&
      permitted(verifier, "game:write"),
    "Current CC baseline usability verification is required.",
    403,
  );
  if (write && session)
    await models.DayOneRecord.updateOne(
      { _id: record._id },
      { $inc: { questAccessRevision: 1 } },
      { session },
    );
}
export async function discussionAccess(
  actor,
  week,
  { session = null, write = false } = {},
) {
  const user = await identity(actor, session),
    cohortId = cohortOf(user),
    w = await weekFor(cohortId, week, session);
  if (user.role === PLAYER) await assertBaseline(user, session, write);
  const grants = discussionOnly(user)
    ? await models.DiscussionGrant.find({
        cohortId,
        userId: user._id,
        week: w.week,
        active: true,
      })
        .session(session)
        .lean()
    : [];
  const program = await models.WeekOneProgram.findById(cohortId)
    .session(session)
    .lean();
  let current;
  if (w.week === 1) {
    if (w.data.reference?.kind === "RESEARCH_GROUPS") {
      const release = await models.WeekOneRelease.findById(cohortId)
        .session(session)
        .lean();
      current = release?.days?.[0]?.content?.researchGroups;
    } else current = program?.data?.groups;
  } else current = publishedTeamRoster(program?.data)?.teams;
  const teams = [];
  for (const g of w.data.groups) {
    const live = current?.find((t) => t.id === g.id);
    let allowed = user.role === CC;
    if (user.role === PLAYER)
      allowed = Boolean(
        g.members.includes(user._id) && live?.members.includes(user._id),
      );
    if (user.role === MC) {
      allowed = (w.data.staffAssignments?.[g.id] || g.commanderId) === user._id;
      if (allowed && w.week > 1) {
        const team = await models.Team.findOne({
          _id: g.id,
          commanderId: user._id,
        })
          .session(session)
          .lean();
        allowed = Boolean(team && cohortOf(team) === cohortId);
      }
    }
    if (discussionOnly(user))
      allowed = Boolean(live && grants.some((grant) => grant.groupId === g.id));
    if (allowed)
      teams.push({
        _id: discussionChannel(cohortId, w.week, g.id),
        name: g.name,
        groupId: g.id,
        week: w.week,
      });
  }
  need(
    teams.length,
    "No current group discussion is assigned to this account.",
    403,
  );
  return {
    user,
    cohortId,
    questDiscussion: true,
    week: w.week,
    w,
    teams,
    teamIds: teams.map((t) => t._id),
  };
}
async function audit(ctx, kind, details) {
  await models.WeekOneEvent.create(
    [
      {
        _id: randomUUID(),
        cohortId: ctx.cohortId,
        actorId: ctx.user._id,
        kind: `DISCUSSION_${kind}`,
        createdAt: ctx.now,
        details,
      },
    ],
    { session: ctx.session },
  );
}
async function lock(ctx) {
  await models.Cohort.updateOne(
    { _id: ctx.cohortId },
    { $inc: { accessRevision: 1 } },
    { session: ctx.session },
  );
}
async function save(ctx, w) {
  w.version++;
  w.markModified("data");
  await w.save({ session: ctx.session });
}
export async function discussionAction(
  actor,
  action,
  body = {},
  now = new Date(),
) {
  await connect();
  await models.DiscussionGrant.init();
  // Password hashing stays outside retryable transactions; no plaintext is stored or audited.
  const passwordHash =
    action === "create-lecturer"
      ? await hashPassword(body.initialPassword)
      : null;
  return transaction(async (session) => {
    const user = await identity(actor, session),
      ctx = { user, cohortId: cohortOf(user), session, now };
    need(
      [CC, MC].includes(user.role),
      "CC or the assigned MC manages discussion coordination.",
      403,
    );
    if (action === "create-lecturer") {
      need(
        user.role === CC,
        "Only CC creates discussion-only lecturer accounts.",
        403,
      );
      const email = questText(body.email, "Email", 5, 160).toLowerCase();
      need(
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        "Enter a valid email address.",
        400,
      );
      need(
        !(await models.User.exists({ email }).session(session)),
        "This email already has an account. Existing roles are never converted automatically.",
      );
      const id = randomUUID();
      await models.User.create(
        [
          {
            _id: id,
            cohortId: ctx.cohortId,
            name: questText(body.name, "Lecturer name", 2, 100),
            email,
            role: DISCUSSION_ONLY,
            permissions: [],
            rewardVersion: 2,
          },
        ],
        { session },
      );
      await models.Credential.create(
        [{ _id: id, passwordHash, mustChangePassword: true }],
        { session },
      );
      await audit(ctx, "LECTURER_CREATED", { userId: id });
      return { success: true, id };
    }
    const week = questWeek(body.week),
      w = await models.QuestWeek.findOne({
        cohortId: ctx.cohortId,
        week,
        "data.policy": QUEST_POLICY,
      }).session(session);
    need(
      w && w.state !== "PREPARED",
      "Release this Quest week before coordinating discussions.",
    );
    if (["grant", "revoke"].includes(action)) {
      need(
        user.role === CC,
        "Only CC grants or revokes lecturer group access.",
        403,
      );
      const guest = await models.User.findOne({
        _id: body.userId,
        role: DISCUSSION_ONLY,
        active: { $ne: false },
      })
        .session(session)
        .lean();
      need(
        guest && cohortOf(guest) === ctx.cohortId,
        "Choose a discussion-only account in this cohort.",
        403,
      );
      need(
        w.data.groups.some((g) => g.id === body.groupId),
        "Choose a saved group in this week.",
        404,
      );
      await lock(ctx);
      let grant = await models.DiscussionGrant.findOne({
        cohortId: ctx.cohortId,
        userId: guest._id,
        week,
        groupId: body.groupId,
      }).session(session);
      need(
        grant ? body.version === grant.version : body.version === 0,
        "This grant changed. Refresh before deciding.",
      );
      const before = grant
        ? { active: grant.active, version: grant.version }
        : null;
      if (!grant)
        grant = new models.DiscussionGrant({
          _id: randomUUID(),
          cohortId: ctx.cohortId,
          userId: guest._id,
          week,
          groupId: body.groupId,
          version: 0,
        });
      grant.active = action === "grant";
      grant.version++;
      grant.updatedBy = user._id;
      grant.updatedAt = now;
      await grant.save({ session });
      await audit(ctx, action.toUpperCase(), {
        userId: guest._id,
        week,
        groupId: body.groupId,
        before,
        active: grant.active,
        reason: questText(body.reason, "Access decision reason"),
      });
      return { success: true };
    }
    const access = await discussionAccess(user, week, { session }),
      assignedIds = access.teams.map((t) => t.groupId);
    const reason = questText(body.reason, "Coordination note", 10, 2000);
    if (action === "catch-up") {
      need(
        w.data.groups.some(
          (g) => assignedIds.includes(g.id) && g.members.includes(body.userId),
        ),
        "The player must be in your authorized discussion group.",
        403,
      );
      const at = new Date(body.plannedAt);
      need(
        Number.isFinite(+at) && at >= now,
        "Choose a future catch-up time.",
        400,
      );
      const record = await models.DayOneRecord.findOne({
        cohortId: ctx.cohortId,
        userId: body.userId,
      })
        .session(session)
        .lean();
      need(
        !record?.data?.deadline || at >= new Date(record.data.deadline),
        "Protect the player's existing baseline deadline before scheduling catch-up.",
      );
      w.data.discussionCatchups ||= {};
      const previous = w.data.discussionCatchups[body.userId];
      need(
        body.version === w.version,
        "The discussion plan changed. Refresh before saving.",
      );
      w.data.discussionCatchups[body.userId] = {
        by: user._id,
        plannedAt: at.toISOString(),
        reason,
      };
      await save(ctx, w);
      await audit(ctx, "CATCHUP_PLANNED", {
        week,
        userId: body.userId,
        previous,
        plannedAt: at.toISOString(),
        reason,
      });
      return { success: true };
    }
    need(
      ["schedule-hour", "start-hour", "complete-hour"].includes(action),
      "Unknown discussion action.",
      400,
    );
    need(
      body.version === w.version,
      "The Question Hour plan changed. Refresh before saving.",
    );
    w.data.questionHours ||= {};
    if (action === "schedule-hour") {
      need(
        user.role === CC,
        "Only CC schedules or revises Question Hour.",
        403,
      );
      const start = new Date(body.startAt);
      need(
        Number.isFinite(+start) && start >= now,
        "Choose a future Question Hour start.",
        400,
      );
      const date = day(start, w.data.calendar),
        end = new Date(+start + 15 * 60000);
      const local = Object.fromEntries(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: w.data.calendar.timeZone,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
        })
          .formatToParts(start)
          .map((p) => [p.type, p.value]),
      );
      const startMinute =
        Number(local.hour) * 60 +
        Number(local.minute) +
        Number(local.second) / 60 +
        start.getUTCMilliseconds() / 60000;
      need(
        intervals(w.data.calendar).some(
          (span) =>
            startMinute >= span.startMinute &&
            startMinute + 15 <= span.endMinute,
        ),
        "Reserve the full 15-minute session within a saved working interval.",
      );
      need(
        date >= w.data.from &&
          date <= w.data.to &&
          calendarDay(w.data.calendar, date).working &&
          date === day(end, w.data.calendar),
        "Use a working date inside the saved Quest week.",
      );
      const facilitator = await models.User.findOne({
        _id: body.facilitatorId,
        role: MC,
        active: { $ne: false },
      })
        .session(session)
        .lean();
      need(
        facilitator &&
          cohortOf(facilitator) === ctx.cohortId &&
          permitted(facilitator, "game:write") &&
          w.data.groups.some(
            (g) =>
              (w.data.staffAssignments?.[g.id] || g.commanderId) ===
              facilitator._id,
          ),
        "Assign a current MC from this week's authorized groups.",
        403,
      );
      if (week === 1) {
        const release = await models.WeekOneRelease.findById(ctx.cohortId)
            .session(session)
            .lean(),
          config = release?.days?.[0]?.content;
        const endOfBaseline =
          Date.parse(config?.officialStart) +
          (config?.durationMinutes || 90) * 60000;
        need(
          Number.isFinite(endOfBaseline) && +start >= endOfBaseline,
          "The first Question Hour must follow the independent baseline window.",
        );
      }
      const previous = w.data.questionHours[date];
      need(
        !previous || previous.state === "SCHEDULED",
        "Started/completed sessions remain historical; do not overwrite them.",
      );
      w.data.questionHours[date] = {
        state: "SCHEDULED",
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        facilitatorId: facilitator._id,
        by: user._id,
        reason,
      };
      await save(ctx, w);
      await audit(ctx, "HOUR_SCHEDULED", {
        week,
        date,
        previous,
        plan: w.data.questionHours[date],
      });
      return { success: true };
    }
    const date = questText(body.date, "Session date", 10, 10),
      hour = w.data.questionHours[date];
    need(
      user.role === MC && hour?.facilitatorId === user._id,
      "Only the assigned MC facilitates this Question Hour.",
      403,
    );
    if (action === "start-hour") {
      need(
        hour.state === "SCHEDULED" &&
          now >= new Date(hour.startAt) &&
          now < new Date(hour.endAt),
        "Start the session within its scheduled 15-minute window.",
      );
      const wall = await models.QuestWall.findOne({
        cohortId: ctx.cohortId,
        week,
        dayKey: date,
      })
        .session(session)
        .lean();
      need(
        wall,
        "MC must select the Question of the Day before starting Question Hour.",
      );
      const learners = await models.User.find({
        _id: { $in: w.data.groups.flatMap((g) => g.members) },
        role: PLAYER,
        active: { $ne: false },
      })
        .session(session)
        .lean();
      const baselines = await models.DayOneRecord.find({
        cohortId: ctx.cohortId,
        userId: { $in: learners.map((p) => p._id) },
      })
        .session(session)
        .lean();
      const currentVerifiers = await verifierIds(ctx.cohortId, session);
      for (const learner of learners) {
        const baseline = baselines.find((r) => r.userId === learner._id);
        if (
          baselineReady(baseline?.data) &&
          currentVerifiers.has(baseline.data.verification.actorId)
        )
          continue;
        const plan = w.data.discussionCatchups?.[learner._id];
        need(
          plan &&
            Date.parse(plan.plannedAt) >= Date.parse(hour.endAt) &&
            (!baseline?.data?.deadline ||
              Date.parse(plan.plannedAt) >= Date.parse(baseline.data.deadline)),
          "Every baseline-pending player needs a protected catch-up plan after the session and their saved baseline window.",
        );
      }
      hour.state = "STARTED";
      hour.startedAt = now.toISOString();
      hour.selectedQuestionId = wall.questionId;
    } else {
      need(
        hour.state === "STARTED",
        "Start the scheduled session before recording its completion.",
      );
      const endedAt = new Date(body.endedAt);
      need(
        Number.isFinite(+endedAt) &&
          endedAt <= now &&
          endedAt >= new Date(hour.startedAt) &&
          endedAt <= new Date(hour.endAt) &&
          +endedAt - Date.parse(hour.startedAt) <= 15 * 60000,
        "Record an observed end within the protected 15-minute session.",
      );
      hour.state = "COMPLETED";
      hour.endedAt = endedAt.toISOString();
      hour.completedBy = user._id;
      hour.recordedAt = now.toISOString();
      hour.summary = reason;
    }
    await save(ctx, w);
    await audit(
      ctx,
      action === "start-hour" ? "HOUR_STARTED" : "HOUR_COMPLETED",
      { week, date, reason },
    );
    return { success: true };
  });
}
export async function discussionSnapshot(actor, week) {
  await connect();
  const user = await identity(actor, null),
    cohortId = cohortOf(user);
  let access;
  try {
    access = await discussionAccess(user, week);
  } catch (error) {
    if (error.status === 404 && !discussionOnly(user))
      return { state: "UNCONFIGURED", rooms: [] };
    if (user.role === PLAYER && error.status === 403) {
      const w = await weekFor(cohortId, week, null),
        plan = w.data.discussionCatchups?.[user._id];
      return {
        state: "BASELINE_PENDING",
        rooms: [],
        message: error.message,
        ...(plan ? { catchUp: { plannedAt: plan.plannedAt } } : {}),
      };
    }
    throw error;
  }
  const w = access.w,
    cc = user.role === CC,
    staff = [CC, MC].includes(user.role);
  const result = {
    state: "READY",
    week: w.week,
    version: w.version,
    timeZone: w.data.calendar.timeZone,
    rooms: access.teams,
    weeks: (
      await models.QuestWeek.find({
        cohortId,
        "data.policy": QUEST_POLICY,
        state: { $ne: "PREPARED" },
      })
        .select("week")
        .sort({ week: 1 })
        .lean()
    ).map((w) => w.week),
    questionHours: Object.entries(w.data.questionHours || {}).map(
      ([date, h]) => ({
        date,
        state: h.state,
        startAt: h.startAt,
        endAt: h.endAt,
        facilitatorId: h.facilitatorId,
        ...(h.state === "COMPLETED" ? { summary: h.summary } : {}),
        ...(staff ? { startedAt: h.startedAt } : {}),
      }),
    ),
    ...(user.role === PLAYER
      ? {
          catchUp: w.data.discussionCatchups?.[user._id]
            ? { plannedAt: w.data.discussionCatchups[user._id].plannedAt }
            : null,
        }
      : {}),
  };
  if (staff) {
    const ids = w.data.groups
      .filter((g) => access.teams.some((t) => t.groupId === g.id))
      .flatMap((g) => g.members);
    const people = await models.User.find({ _id: { $in: ids }, role: PLAYER })
      .select("_id name")
      .lean();
    const records = await models.DayOneRecord.find({
      cohortId,
      userId: { $in: ids },
    })
      .select("userId data.submissions.id data.questSeal data.verification")
      .lean();
    const currentVerifiers = await verifierIds(cohortId, null);
    result.players = people.map((p) => ({
      id: p._id,
      name: p.name,
      baselineReady:
        baselineReady(records.find((r) => r.userId === p._id)?.data) &&
        currentVerifiers.has(
          records.find((r) => r.userId === p._id)?.data?.verification?.actorId,
        ),
      catchUp: w.data.discussionCatchups?.[p._id] || null,
    }));
    result.facilitators = await models.User.find({
      _id: {
        $in: w.data.groups.map(
          (g) => w.data.staffAssignments?.[g.id] || g.commanderId,
        ),
      },
      role: MC,
      active: { $ne: false },
    })
      .select("_id name")
      .lean();
  }
  if (cc) {
    result.lecturers = await models.User.find({
      role: DISCUSSION_ONLY,
      cohortId,
      active: { $ne: false },
    })
      .select("_id name email")
      .lean();
    result.grants = await models.DiscussionGrant.find({
      cohortId,
      week: w.week,
    })
      .select("userId groupId version active")
      .lean();
  }
  return result;
}
