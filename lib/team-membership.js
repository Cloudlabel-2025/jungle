import { createHash, randomUUID } from "node:crypto";
import { connect, models, transaction } from "./db.js";
import { scope, permitted, demand, cohortFilter } from "./access-scope.js";
import { guideOwnsTeam } from "./management-actor.js";
import { sprintRoleAssignments } from "./role-rotation.js";
import { scheduledTeam, technicalRoles } from "./scheduled-team-rules.js";
import { playerStage } from "./player-stage.js";
import { publishedTeamRoster } from "./phase-two-roster.js";
import { hash as rosterHash } from "./pilot-rules.js";
import { planAcademyHandoff } from "./academy-handoff.js";
import { createTeamHandoffNotice } from "./team-handoff-notices.js";

const fingerprint = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export async function prepareTeamMembership() {
  await models.TeamMembershipEvent.init();
}

// The caller supplies a freshly authorised actor inside the selected college context.
export async function membershipInSession(
  actor,
  body,
  session,
  now = new Date(),
) {
  demand(
    body &&
      Object.keys(body).every((k) =>
        [
          "teamId",
          "userId",
          "cohortId",
          "action",
          "reason",
          "preview",
          "token",
          "deadlines",
        ].includes(k),
      ),
    "Provide only membership change fields.",
    400,
  );
  demand(
    ["CENTRE_COMMAND", "MISSION_COMMANDER"].includes(actor.role) &&
      permitted(actor, "roster:write"),
    "Roster management permission is required.",
    403,
  );
  demand(
    ["DISCONTINUE", "RESTORE"].includes(body.action) &&
      typeof body.teamId === "string" &&
      typeof body.userId === "string" &&
      typeof body.preview === "boolean",
    "Choose a player and membership action.",
    400,
  );
  demand(
    typeof body.reason === "string" &&
      body.reason.trim().length >= 5 &&
      body.reason.length <= 1000,
    "Enter a reason (5–1000 characters).",
    400,
  );
  const team = await models.Team.findById(body.teamId).session(session).lean();
  demand(team, "Team not found.", 404);
  const cohortId = team.cohortId || "alpha";
  demand(
    !body.cohortId || body.cohortId === cohortId,
    "This team belongs to a different cohort.",
    403,
  );
  if (actor.role === "MISSION_COMMANDER")
    demand(
      guideOwnsTeam(actor, team),
      "Manage players only in your assigned teams.",
      403,
    );
  else if (actor.cohortId)
    demand(
      actor.cohortId === cohortId,
      "This team belongs to a different cohort.",
      403,
    );
  const person = await models.User.findOne({
    _id: body.userId,
    role: "GAMER",
    $and: [cohortFilter({ cohortId })],
  })
    .session(session)
    .lean();
  demand(person, "Player not found in this cohort.", 404);
  const removing = body.action === "DISCONTINUE";
  demand(
    removing
      ? person.teamId === team._id
      : !person.teamId && person.previousTeamId === team._id,
    "Membership changed. Refresh the player list.",
    409,
  );
  if (!removing)
    demand(
      person.active !== false,
      "Activate this college account before restoring team membership.",
      409,
    );
  const current = await models.User.find({
    teamId: team._id,
    role: "GAMER",
    active: { $ne: false },
    $and: [cohortFilter({ cohortId })],
  })
    .sort({ _id: 1 })
    .session(session)
    .lean();
  const remaining = removing
    ? current.filter((p) => p._id !== person._id)
    : [...current, person];
  demand(
    remaining.length <= 5,
    "A team can have at most five active members.",
    409,
  );
  const ids = remaining.map((p) => p._id);
  const academyWorks = await models.AcademyWork.find({teamId:team._id,cohortId,level:{$in:[1,2,3]},archivedAt:{$exists:false}}).session(session).lean();
  const academyTimes = await models.AcademyTaskTime.find({teamId:team._id,cohortId,workId:{$in:academyWorks.filter(w=>w.state==="ACCEPTED"&&!w.retryAttempt).map(w=>w._id)}}).select("workId userId activeMs").session(session).lean();
  const academyHandoff = planAcademyHandoff(remaining,academyWorks,academyTimes);
  const tasks = await models.Task.find({
    teamId: team._id,
    status: { $ne: "Done" },
  })
    .sort({ _id: 1 })
    .session(session)
    .lean();
  const sprints = await models.PilotSprint.find({
    cohortId,
    "data.teams.teamId": team._id,
    state: { $ne: "CLOSED" },
  })
    .sort({ _id: 1 })
    .session(session)
    .lean();
  const sprintIds = sprints.map((s) => s._id);
  const seatOrder =
    [...sprints]
      .sort((a, b) => (b.data.number || 0) - (a.data.number || 0))[0]
      ?.data.teams.find((t) => t.teamId === team._id)?.members || [];
  ids.sort((a, b) => {
    const seat = (id) => (seatOrder.includes(id) ? seatOrder.indexOf(id) : 999);
    return seat(a) - seat(b) || a.localeCompare(b);
  });
  const cards = await models.PilotTask.find({
    teamId: team._id,
    sprintId: { $in: sprintIds },
    state: { $ne: "Accepted" },
  })
    .sort({ _id: 1 })
    .session(session)
    .lean();
  const reviews = await models.PilotReview.find({
    cohortId,
    teamId: team._id,
    state: "PENDING",
  })
    .sort({ _id: 1 })
    .session(session)
    .lean();
  const programme = await models.WeekOneProgram.findById(cohortId)
    .session(session)
    .lean();
  const latest = await models.PilotSprint.findOne({
    cohortId,
    "data.teams.teamId": team._id,
    state: { $ne: "DRAFT" },
  })
    .sort({ "data.number": -1 })
    .select("data.number data.teams")
    .session(session)
    .lean();
  const number = latest?.data.number || 1;
  const latestGroup = latest?.data.teams.find(group => group.teamId === team._id);
  const scheduledGroups = sprints.map(sprint => sprint.data.teams.find(group => group.teamId === team._id)).filter(scheduledTeam);
  const scheduledMembership = scheduledTeam(latestGroup) || scheduledGroups.length > 0;
  if (scheduledMembership) {
    demand(body.preview || actor.role === "CENTRE_COMMAND", "CC must approve changes to a formal scheduled roster; MC may preview the recommendation.", 403);
    demand(!removing || !ids.length || !scheduledGroups.some(group => group.kickoff && group.leaderId === person._id),
      "Complete the MC recommendation and CC TL replacement before removing the active leader.", 409);
  }
  if (!seatOrder.length) {
    const fallback =
      latest?.data.teams.find((t) => t.teamId === team._id)?.members ||
      publishedTeamRoster(programme?.data)?.teams.find((t) => t.id === team._id)
        ?.members ||
      [];
    ids.sort((a, b) => {
      const seat = (id) => (fallback.includes(id) ? fallback.indexOf(id) : 999);
      return seat(a) - seat(b) || a.localeCompare(b);
    });
  }
  const assignments = scheduledMembership ? technicalRoles(ids, number).map(role => role.userId === latestGroup?.leaderId && latestGroup?.kickoff ? {
    ...role, roleCodes: [...role.roleCodes, "TEAM_LEAD"], responsibilityLabels: [...role.responsibilityLabels, "Temporary Team Leader"],
  } : role) : sprintRoleAssignments(ids, number);
  const projectAttempts = await models.ProjectAttempt.find({
    _id: {
      $in: [...new Set(tasks.map((t) => t.projectAttemptId).filter(Boolean))],
    },
  })
    .select("dueAt version status")
    .sort({ _id: 1 })
    .session(session)
    .lean();
  const moves = [...academyHandoff.moves];
  let turn = 0;
  for (const task of tasks.filter(
    (t) =>
      t.status !== "Review" &&
      (!ids.includes(t.assigneeId) || t.membershipPaused),
  ))
    moves.push({
      kind: "PROJECT",
      id: task._id,
      title: task.title,
      from: task.assigneeId,
      to: ids.length ? ids[turn++ % ids.length] : null,
      currentDueAt: task.dueAt,
      sharedWith: [...ids],
    });
  for (const card of cards.filter(
    (c) =>
      c.state !== "In Review" &&
      (!ids.includes(c.userId) || c.data?.membershipPaused),
  ))
    moves.push({
      kind: "SPRINT",
      id: card._id,
      title: card.data?.title || card.data?.code || card._id,
      from: card.userId,
      to: ids.length ? ids[turn++ % ids.length] : null,
      currentDueAt: card.data.dueAt,
      sharedWith: [...ids],
    });
  demand(
    body.deadlines === undefined ||
      (body.deadlines &&
        typeof body.deadlines === "object" &&
        !Array.isArray(body.deadlines)),
    "Provide task deadline extensions as an object.",
    400,
  );
  for (const move of moves) {
    move.canExtend = Boolean(
      move.kind !== "ACADEMY" &&
      Number.isFinite(Date.parse(move.currentDueAt)) &&
      move.to &&
      permitted(actor, move.kind === "SPRINT" ? "sprint:write" : "game:write"),
    );
    // A reviewed membership handoff may need extra time after the original window.
    // Both authorised CC and the assigned MC can extend this task, never its parent attempt.
    move.maxDueAt = null;
    move.newDueAt = move.currentDueAt;
  }
  for (const [key, value] of Object.entries(body.deadlines || {})) {
    const move = moves.find((m) => `${m.kind}:${m.id}` === key);
    demand(move, "Extend only unfinished tasks in this handoff.", 400);
    demand(
      move.canExtend,
      "You do not have permission to extend this task.",
      403,
    );
    demand(
      typeof value === "string" &&
        /(Z|[+-]\d\d:\d\d)$/.test(value) &&
        Number.isFinite(Date.parse(value)),
      "Use a valid task deadline with an explicit timezone.",
      400,
    );
    demand(
      Date.parse(value) > +now &&
        Date.parse(value) > +new Date(move.currentDueAt),
      "The new deadline must be in the future and later than the current deadline.",
      400,
    );
    move.newDueAt = new Date(value).toISOString();
  }
  const token = fingerprint({
    actor: actor.id || actor._id,
    body: [
      body.action,
      body.teamId,
      body.userId,
      body.reason,
      moves.map((m) => [m.kind, m.id, m.newDueAt]),
    ],
    team,
    number,
    person: [
      person._id,
      person.teamId,
      person.managementVersion,
      person.active,
      person.authVersion,
    ],
    current: current.map((p) => [
      p._id,
      p.teamId,
      p.active,
      p.managementVersion,
    ]),
    tasks,
    cards,
    sprints,
    reviews,
    projectAttempts,
    academyWorks,
    academyTimes,
    roster: publishedTeamRoster(programme?.data),
  });
  const result = {
    preview: body.preview,
    token,
    action: body.action,
    playerName: person.name,
    teamName: team.name,
    activeCount: ids.length,
    paused: !ids.length,
    serverTime: now.toISOString(),
    deadlineTimeZone: "Asia/Kolkata",
    moves,
    academyRankings: academyHandoff.rankings,
    assignments: assignments.map((a) => ({
      ...a,
      name: remaining.find((p) => p._id === a.userId)?.name,
    })),
    preservedSubmissions:
      tasks.filter((t) => t.status === "Review").length +
      cards.filter((c) => c.state === "In Review").length +
      academyWorks.filter(w=>w.state==="REVIEW").length,
  };
  if (body.preview) return result;
  demand(
    body.token === token,
    "The roster or saved work changed. Preview this change again.",
    409,
  );
  // Share both fences with game/project publication; competing writes retry atomically.
  await models.Cohort.updateOne(
    { _id: cohortId },
    { $inc: { rosterVersion: 1, accessRevision: 1 } },
    { session },
  );
  await models.Team.updateOne(
    { _id: team._id },
    { $inc: { version: 1 }, $set: { membershipPaused: !ids.length } },
    { session },
  );
  const at = now.toISOString(),
    history = {
      action: body.action,
      teamId: team._id,
      teamName: team.name,
      actorId: actor.id || actor._id,
      actorName:
        actor.name ||
        (actor.role === "CENTRE_COMMAND"
          ? "Centre Command"
          : "Mission Commander"),
      reason: body.reason.trim(),
      at,
    };
  for (const move of academyHandoff.moves) {
    await models.AcademyWork.updateOne({_id:move.id}, {
      $set:{membershipPaused:!move.to,...(move.to?{userId:move.to}:{}),updatedAt:now},
      $unset:{levelReview:1},
      $inc:{version:1},
      $push:{ownershipHistory:{from:move.from,to:move.to,at,by:history.actorId,reason:history.reason,ranking:move.ranking}},
    },{session});
    const work=academyWorks.find(w=>w._id===move.id);
    await models.AcademyEvent.create([{_id:randomUUID(),enrollmentId:work.enrollmentId,teamId:team._id,workId:work._id,
      actorId:history.actorId,kind:"PERFORMANCE_HANDOFF",createdAt:now,details:{from:move.from,to:move.to,reason:history.reason,ranking:move.ranking}}],{session});
  }
  if (academyHandoff.moves.length) await models.AcademyEnrollment.updateMany({teamId:team._id,cohortId},{$inc:{version:1}},{session});
  if(removing) await models.AcademyWork.updateMany({teamId:team._id,cohortId,userId:person._id},{$set:{staffApprovalRequired:false}},{session});
  const overrides = {
    ...programme?.data?.teamMembershipOverrides,
    [team._id]: { members: ids, at, actorId: history.actorId },
  };
  const nextRoster = publishedTeamRoster({
    ...programme?.data,
    teamMembershipOverrides: overrides,
  });
  const rosterDigest = nextRoster ? rosterHash(nextRoster) : null;
  await models.User.updateOne(
    { _id: person._id },
    {
      $set: {
        ...(removing ? { active: false, authVersion: (person.authVersion || 1) + 1 } : {}),
        teamMembershipStatus: removing ? "DISCONTINUED" : "ACTIVE",
        previousTeamId: team._id,
        previousTeamName: team.name,
        ...(!removing ? { teamId: team._id } : {}),
      },
      ...(removing
        ? {
            $unset: {
              teamId: 1,
              teamRoleCode: 1,
              teamRoleCodes: 1,
              roleRotation: 1,
              assignment: 1,
            },
          }
        : {}),
      $inc: { managementVersion: 1, effortLock: 1 },
      $push: { teamMembershipHistory: history },
    },
    { session },
  );
  for (const move of moves) {
    if (move.kind === "ACADEMY") continue;
    const change = {
      from: move.from,
      to: move.to,
      at,
      by: actor.id || actor._id,
      reason: body.reason.trim(),
      sharedWith: move.sharedWith,
      beforeDueAt: move.currentDueAt,
      afterDueAt: move.newDueAt,
    };
    const extended = +new Date(move.newDueAt) > +new Date(move.currentDueAt);
    const dueChange = {
      before: move.currentDueAt,
      after: move.newDueAt,
      at,
      by: actor.id || actor._id,
      reason: "Extra time approved for the team handoff",
      source: "TEAM_HANDOFF",
    };
    if (move.kind === "PROJECT") {
      const task = tasks.find((t) => t._id === move.id);
      await models.Task.updateOne(
        { _id: move.id },
        {
          $set: {
            membershipPaused: !move.to,
            sharedWithTeam: true,
            collaboratorIds: move.sharedWith,
            ...(extended ? { dueAt: new Date(move.newDueAt) } : {}),
            ...(move.to
              ? {
                  assigneeId: move.to,
                  deadlineChecked: extended
                    ? false
                    : task.deadlineChecked || now >= new Date(task.dueAt),
                }
              : {}),
          },
          $push: {
            ownershipHistory: change,
            ...(extended ? { dueHistory: dueChange } : {}),
          },
          $inc: { workVersion: 1 },
        },
        { session },
      );
    } else
      await models.PilotTask.updateOne(
        { _id: move.id },
        {
          $set: {
            "data.membershipPaused": !move.to,
            "data.sharedWithTeam": true,
            "data.collaboratorIds": move.sharedWith,
            ...(extended ? { "data.dueAt": move.newDueAt } : {}),
            ...(move.to ? { userId: move.to } : {}),
          },
          $inc: { version: 1 },
          $push: {
            "data.ownershipHistory": change,
            ...(extended ? { "data.dueHistory": dueChange } : {}),
          },
        },
        { session },
      );
  }
  for (const card of cards.filter(
    (c) =>
      !["In Review", "Accepted"].includes(c.state) &&
      c.data?.coGamerId &&
      !ids.includes(c.data.coGamerId),
  ))
    await models.PilotTask.updateOne(
      { _id: card._id },
      {
        $unset: { "data.coGamerId": 1 },
        $inc: { version: 1 },
        $push: {
          "data.ownershipHistory": {
            from: card.data.coGamerId,
            at,
            reason: body.reason,
            role: "CO_CONTRIBUTOR",
          },
        },
      },
      { session },
    );
  for (const sprint of sprints) {
    const data = sprint.data,
      group = data.teams.find((t) => t.teamId === team._id),
      before = structuredClone(group);
    if (rosterDigest) data.rosterDigest = rosterDigest;
    group.formerMembers = [
      ...new Set([
        ...(group.formerMembers || []),
        ...group.members.filter((id) => !ids.includes(id)),
      ]),
    ];
    group.members = ids;
    group.membershipPaused = !ids.length;
    group.roleAssignments = scheduledTeam(group) ? technicalRoles(ids, data.number) : sprintRoleAssignments(ids, data.number);
    group.owners ||= {};
    if (!ids.includes(group.leaderId)) {
      if (scheduledTeam(group)) {
        if (group.leaderId) {
          group.leadershipHistory ||= [];
          group.leadershipHistory.push({ leaderId: group.leaderId, kind: "MEMBERSHIP_SERVICE_END", by: history.actorId, at,
            cycle: group.leadershipHistory.at(-1)?.cycle || 1, reason: body.reason });
        }
        group.leaderId = null;
      } else group.leaderId =
        group.roleAssignments.find((a) => a.roleCodes.includes("TEAM_LEAD"))
          ?.userId || null;
    }
    for (const move of moves.filter(
      (m) =>
        m.kind === "SPRINT" &&
        cards.find((c) => c._id === m.id)?.sprintId === sprint._id,
    )) {
      const card = cards.find((c) => c._id === move.id);
      if (move.to && card.data?.code) group.owners[card.data.code] = move.to;
    }
    data.membershipHistory = [
      ...(data.membershipHistory || []),
      { ...history, before, after: structuredClone(group) },
    ];
    await models.PilotSprint.updateOne(
      { _id: sprint._id },
      { $set: { data }, $inc: { version: 1 } },
      { session },
    );
  }
  // Historical releases remain immutable; only future/live roster resolution uses this overlay.
  if (programme) {
    await models.WeekOneProgram.updateOne(
      { _id: cohortId },
      { $set: { "data.teamMembershipOverrides": overrides } },
      { session },
    );
  }
  if (rosterDigest)
    await models.PilotSprint.updateMany(
      { cohortId, state: { $ne: "CLOSED" }, _id: { $nin: sprintIds } },
      { $set: { "data.rosterDigest": rosterDigest }, $inc: { version: 1 } },
      { session },
    );
  for (const assignment of assignments) {
    if (scheduledGroups.some(group => !group.kickoff)) continue;
    const member = remaining.find((p) => p._id === assignment.userId);
    if (!(await playerStage({ ...member, teamId: team._id }, session)).flight)
      await models.User.updateOne(
        { _id: member._id },
        {
          $set: {
            teamRoleCode: assignment.code,
            teamRoleCodes: assignment.roleCodes,
            assignment: assignment.responsibilityLabels.join(" · "),
            roleRotation: {
              teamId: team._id,
              baseIndex: assignment.baseIndex,
              sprintNumber: number,
            },
          },
        },
        { session },
      );
  }
  const reviewer = ids.length
    ? sprints[0]?.data.teams.find((t) => t.teamId === team._id)?.commanderId ||
      team.commanderId
    : team.commanderId;
  const previousIds = new Set([
    person._id,
    ...sprints.flatMap(
      (s) =>
        s.data.teams.find((t) => t.teamId === team._id)?.formerMembers || [],
    ),
    ...current.map((p) => p._id),
  ]);
  for (const review of reviews.filter(
    (r) =>
      previousIds.has(r.data?.reviewerId) && !ids.includes(r.data.reviewerId),
  ))
    if (reviewer)
      await models.PilotReview.updateOne(
        { _id: review._id },
        {
          $set: {
            "data.reviewerId": reviewer,
            "data.reviewerRole":
              reviewer === review.userId ? "CENTRE_COMMAND" : null,
          },
          $inc: { version: 1 },
        },
        { session },
      );
  await models.TeamMembershipEvent.create(
    [
      {
        _id: randomUUID(),
        cohortId,
        teamId: team._id,
        userId: person._id,
        actorId: history.actorId,
        action: body.action,
        reason: body.reason.trim(),
        createdAt: now,
        details: { ...result, preview: undefined, token: undefined,
          ...(removing ? {teamNotice: createTeamHandoffNotice(person, team, remaining, moves)} : {}),
        },
      },
    ],
    { session },
  );
  return { ...result, success: true };
}
export async function teamMembershipChange(actor, body, now = new Date()) {
  await connect();
  await prepareTeamMembership();
  return transaction(async (session) => {
    const access = await scope(actor, session);
    return membershipInSession(access.user, body, session, now);
  });
}
