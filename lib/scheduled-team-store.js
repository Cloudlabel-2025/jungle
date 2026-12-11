import { randomInt, randomUUID } from "node:crypto";
import { models } from "./db.js";
import { hash, day, text, working } from "./pilot-rules.js";
import { demand, cohortFilter } from "./access-scope.js";
import { calendarDay, validCalendarDate } from "./working-calendar-rules.js";
import { currentProgrammeStaff } from "./programme-authority.js";
import { SCHEDULED_TEAM_POLICY, scheduledTeam, sharedSupportAllowance, chooseUnservedLeader, previewDate } from "./scheduled-team-rules.js";

export function formationApproval(team, actor, body, at, permission = "game:write") {
  const size = team.members.length;
  const dailyCredits = size < 3 ? Number(body.dailyCredits) : sharedSupportAllowance(size);
  if (size < 3) {
    text(body.reference, "Separate CC small-team exception / institution reference");
    demand(body.dailyCredits !== undefined && Number.isSafeInteger(dailyCredits) && dailyCredits >= 0 && dailyCredits <= 100,
      "Specify the approved daily support allowance for this exception.", 400);
  }
  return { by: actor._id, at, permission, membersDigest: hash(team.members), dailyCredits,
    supportPlan: text(body.supportPlan, "Team support plan"), reason: text(body.reason, "CC team policy decision"),
    ...(size < 3 ? { exception: true, reference: body.reference } : {}) };
}

export async function verifyFormation(ctx, team, permission = "sprint:write") {
  if (team.members.length === 5) return;
  const approval = team.formationApproval;
  demand(approval && approval.membersDigest === hash(team.members) &&
    (team.members.length >= 3 || approval.exception),
    "CC must approve the current small-team support plan and any 1/2-player exception.", 409);
  await currentProgrammeStaff(ctx, approval.by, "CENTRE_COMMAND", approval.permission || permission);
}

export function approveSchedule(ctx) {
  const { b, s, u, now } = ctx;
  demand(validCalendarDate(b.loadDate) && validCalendarDate(b.activationDate) && b.loadDate <= b.activationDate,
    "Provide valid preview and activation dates in the cohort timezone.", 400);
  demand(b.activationDate === day(s.data.kickoffStart, s.data.calendar) && b.activationDate === day(s.data.kickoffEnd, s.data.calendar),
    "The approved activation date must match both saved kickoff times.", 400);
  return { loadDate: b.loadDate, activationDate: b.activationDate, by: u._id, at: now,
    reason: text(b.reason, "Schedule exception reason"), reference: text(b.reference, "Institution-approved schedule reference") };
}

export async function verifySchedule(ctx, operation) {
  const { s, now, session, cohortId } = ctx, calendar = s.data.calendar;
  const activationDate = day(s.data.kickoffStart, calendar), endDate = day(s.data.kickoffEnd, calendar);
  const exception = s.data.scheduleException;
  demand(activationDate === endDate, "Kickoff must start and finish on the approved activation date.", 409);
  const monday = new Date(`${activationDate}T12:00:00Z`).getUTCDay() === 1;
  if (!monday || exception) {
    demand(exception?.activationDate === activationDate, "A reasoned CC schedule exception is required for non-Monday activation.", 409);
    await currentProgrammeStaff({ cohortId, session }, exception.by, "CENTRE_COMMAND", "sprint:write");
  }
  const sunday = new Date(`${activationDate}T12:00:00Z`).getUTCDay() === 0;
  demand(!sunday || (calendarDay(calendar, activationDate).source === "OVERRIDE" && calendarDay(calendar, activationDate).working),
    "Sunday activation requires an approved institutional working-date override.", 409);
  if (operation === "load") {
    demand(day(now, calendar) === (exception?.loadDate || previewDate(activationDate)) && now < new Date(s.data.kickoffStart),
      "Load the Saturday preview before kickoff, or obtain a CC schedule exception for the current date.", 409);
  } else {
    demand(day(now, calendar) === activationDate && now >= new Date(s.data.kickoffEnd) && calendarDay(calendar, activationDate).working,
      "Activate after the approved kickoff on the scheduled working date.", 409);
  }
}

export async function selectLeader(ctx) {
  const members = await models.User.find({ ...cohortFilter({ cohortId: ctx.cohortId }), _id: { $in: ctx.t.members }, role: "GAMER", active: { $ne: false } })
    .select("_id teamId").session(ctx.session).lean();
  demand(members.length === ctx.t.members.length && members.every(member => member.teamId === ctx.t.teamId),
    "The active roster or assignments changed. CC must reconcile before activation.", 409);
  const prior = await models.PilotSprint.find({ cohortId: ctx.cohortId, "data.number": { $lt: ctx.s.data.number }, state: { $ne: "DRAFT" } })
    .sort({ "data.number": 1 }).session(ctx.session).lean();
  const history = prior.flatMap(sprint => {
    const team = sprint.data.teams.find(row => row.teamId === ctx.t.teamId);
    return team?.leadershipHistory || (team?.kickoff && team.leaderId ? [{ leaderId: team.leaderId }] : []);
  });
  const draw = { ...chooseUnservedLeader(ctx.t.members, history, randomInt), id: randomUUID(), by: ctx.u._id, at: ctx.now };
  ctx.t.leaderId = draw.leaderId;
  ctx.t.leadershipHistory = [{ ...draw, kind: "MONDAY_DRAW" }];
  return draw;
}

export async function createScheduledRoster(ctx, proposal, teams) {
  const ids = teams.flatMap(team => team.members);
  const users = await models.User.find({ ...cohortFilter({ cohortId: ctx.cohortId }), _id: { $in: ids }, role: "GAMER", active: { $ne: false } })
    .select("_id teamId").session(ctx.session).lean();
  demand(users.length === ids.length && users.every(user => !user.teamId),
    "Existing team assignments are preserved. An explicit transition is required before forming replacement crews.", 409);
  const commanderId = proposal.review.by;
  await currentProgrammeStaff(ctx, commanderId, "MISSION_COMMANDER");
  const existing = await models.Team.countDocuments({ ...cohortFilter({ cohortId: ctx.cohortId }), commanderId }).session(ctx.session);
  demand(existing + teams.length <= 5, "An MC may coordinate at most five formal teams. Resolve allocation before publication.", 409);
  const result = teams.map((team, index) => ({ ...team, sourceProposalTeamId: team.id,
    id: `crew:${proposal.id}:${index + 1}`, name: `Crew ${index + 1}`, commanderId }));
  for (const team of result) {
    await models.Team.create([{ _id: team.id, cohortId: ctx.cohortId, name: team.name, code: team.id, commanderId }], { session: ctx.session });
    await models.User.updateMany({ ...cohortFilter({ cohortId: ctx.cohortId }), _id: { $in: team.members }, role: "GAMER", active: { $ne: false } },
      { $set: { teamId: team.id } }, { session: ctx.session });
  }
  return result;
}

export async function recordSupport(ctx) {
  const { s, t, b, u, cohortId, session, now } = ctx;
  demand(scheduledTeam(t) && t.kickoff && working(now, s.data.calendar) && !["DRAFT", "CLOSED", "ACCEPTED"].includes(s.state),
    "Shared support opens only during active scheduled-team working time.", 409);
  demand(["CENTRE_COMMAND", "MISSION_COMMANDER"].includes(u.role), "Assigned staff record delivered support.");
  await currentProgrammeStaff(ctx, u._id, u.role, "sprint:write");
  await verifyFormation(ctx, t);
  const date = day(now, s.data.calendar), allowance = t.members.length < 3 ? t.formationApproval?.dailyCredits || 0 : sharedSupportAllowance(t.members.length);
  const rows = await models.PilotDaily.find({ cohortId, sprintId: s._id, teamId: t.teamId, state: "SHARED_SUPPORT", "data.day": date }).session(session).lean();
  demand(rows.length < allowance, "This team's daily shared support allowance is used; unused credits do not carry forward.", 409);
  const row = { _id: `${s._id}:support:${t.teamId}:${date}:${b.requestId}`, cohortId, sprintId: s._id,
    teamId: t.teamId, userId: u._id, state: "SHARED_SUPPORT", createdAt: now,
    data: { day: date, allowance, evidence: text(b.evidence, "Delivered support evidence"), reason: text(b.reason, "Support record reason") } };
  await models.PilotDaily.create([row], { session });
  return row;
}

export async function supportSnapshot(sprint, teams, now) {
  if (!teams.some(scheduledTeam)) return [];
  const date = day(now, sprint.data.calendar);
  const rows = await models.PilotDaily.find({ cohortId: sprint.cohortId, sprintId: sprint._id,
    teamId: { $in: teams.filter(scheduledTeam).map(team => team.teamId) }, state: "SHARED_SUPPORT", "data.day": date }).lean();
  return teams.filter(scheduledTeam).map(team => {
    const allowance = team.members.length < 3 ? team.formationApproval?.dailyCredits || 0 : sharedSupportAllowance(team.members.length);
    const used = rows.filter(row => row.teamId === team.teamId).length;
    return { teamId: team.teamId, day: date, allowance, used, remaining: Math.max(0, allowance - used),
      approved: team.members.length === 5 || team.formationApproval?.membersDigest === hash(team.members),
      active: Boolean(team.kickoff && working(now, sprint.data.calendar) && !["CLOSED", "ACCEPTED"].includes(sprint.state)) };
  });
}

export async function replacementDecision(ctx) {
  const { t, u, b, cohortId, session, now } = ctx;
  demand(scheduledTeam(t) && t.kickoff && !["CLOSED", "ACCEPTED"].includes(ctx.s.state), "Activate the scheduled team before a leadership replacement.", 409);
  t.replacementRequests ||= [];
  if (ctx.action === "leader-replacement-request") {
    demand(u.role === "MISSION_COMMANDER" && t.commanderId === u._id, "The assigned MC recommends a replacement.");
    demand(!t.replacementRequests.some(row => row.status === "PENDING"), "Resolve the pending replacement first.", 409);
    await currentProgrammeStaff(ctx, u._id, "MISSION_COMMANDER", "sprint:write");
    const player = await models.User.findOne({ _id: b.candidateId, ...cohortFilter({ cohortId }), role: "GAMER", active: { $ne: false } }).session(session).lean();
    demand(player && t.members.includes(player._id) && player._id !== t.leaderId, "Choose another active member of this team.", 400);
    const request = { id: randomUUID(), from: t.leaderId, to: player._id, membersDigest: hash(t.members),
      proposedBy: u._id, at: now, reason: text(b.reason, "Replacement recommendation"), status: "PENDING" };
    t.replacementRequests.push(request);
    return { changed: false, request };
  }
  demand(u.role === "CENTRE_COMMAND", "CC decides leadership replacements.");
  const request = t.replacementRequests.find(row => row.id === b.replacementId && row.status === "PENDING");
  demand(request && request.from === t.leaderId && request.membersDigest === hash(t.members), "The leadership or roster changed. Obtain a new MC recommendation.", 409);
  await currentProgrammeStaff(ctx, request.proposedBy, "MISSION_COMMANDER", "sprint:write");
  demand(request.proposedBy === t.commanderId, "The assigned MC changed. Obtain a new recommendation.", 409);
  demand(typeof b.approve === "boolean", "Choose an explicit replacement decision.", 400);
  if (b.approve) {
    demand(await models.User.exists({ _id: request.to, ...cohortFilter({ cohortId }), role: "GAMER", active: { $ne: false } }).session(session), "The proposed leader is no longer active.", 409);
    t.leaderId = request.to;
    t.leadershipHistory ||= [];
    t.leadershipHistory.push({ leaderId: request.to, from: request.from, cycle: t.leadershipHistory.at(-1)?.cycle || 1,
      kind: "CC_REPLACEMENT", by: u._id, at: now, reason: text(b.reason, "CC replacement decision"), requestId: request.id });
    const reviews = await models.PilotReview.find({ cohortId, sprintId: ctx.s._id, teamId: t.teamId,
      state: "PENDING", "data.kind": "STAGE" }).session(session);
    for (const review of reviews) {
      const card = await models.PilotTask.findById(review.data.taskId).session(session).lean();
      const reviewerId = review.userId === t.leaderId || card?.data.coGamerId === t.leaderId || card?.data.sharedWithTeam ? t.commanderId : t.leaderId;
      review.data.routingHistory ||= [];
      review.data.routingHistory.push({ from: review.data.reviewerId, to: reviewerId, by: u._id, at: now, reason: b.reason });
      review.data.reviewerId = reviewerId; review.data.reviewerRole = null;
      review.markModified("data"); await review.save({ session });
    }
  }
  request.status = b.approve ? "APPROVED" : "REJECTED";
  request.decision = { by: u._id, at: now, reason: text(b.reason, "CC replacement decision") };
  return { changed: b.approve, request };
}
