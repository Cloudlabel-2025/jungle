import { collegeContext } from "./college-context.js";
import { models, connect, transaction } from "./db.js";
import { rosterDigest } from "./recovery.js";
import { flightApiAllowed } from "./flight-rules.js";
import { experienceLevel } from "./rewards.js";
import { sprintRoleAssignments } from "./role-rotation.js";
import { cohortFilter } from "./access-scope.js";
import {phaseTwoRoster,releasedToPhaseTwo,publishedTeamRoster} from "./phase-two-roster.js";
import { scheduledTeam, technicalRoles, technicalRole } from "./scheduled-team-rules.js";

export async function playerStage(user, session = null, known = null) {
  if (user.role !== "GAMER") return { stage: "STAFF", flight: false };
  await connect();
  const cohortId = user.cohortId || "alpha";
  if(session||known?.cohortId!==cohortId)known=null;
  const queries = [
    known ? known.cohort : models.Cohort.findById(cohortId).select("currentWeek").session(session).lean(),
    known ? known.release : models.WeekOneRelease.findById(cohortId).select("_id").session(session).lean(),
    known ? known.program : models.WeekOneProgram.findById(cohortId)
      .select("data.locked data.correction data.publications data.recovery data.flightGraduation.entries data.flightGraduation.releases data.flightGraduation.policy data.teamMembershipOverrides")
      .session(session).lean(),
    models.FlightOpening.findById(JSON.stringify([cohortId, user._id]))
      .session(session)
      .lean(),
    models.CrashArrival.findById(JSON.stringify([cohortId, user._id]))
      .session(session)
      .lean(),
  ];
  // MongoDB sessions must not run parallel operations inside a transaction.
  const records = [];
  if (session) {
    for (const query of queries) records.push(await query);
  } else records.push(...(await Promise.all(queries)));
  const [cohort, release, program, receipt, arrival] = records;
  const p = program?.data,
    pub = p?.publications?.at(-1),
    r = p?.recovery;
  const team = r?.published?.teams?.find(
    (t) => Array.isArray(t?.members) && t.members.includes(user._id),
  );
  const eligible = Boolean(releasedToPhaseTwo(p,user._id)||(
    p?.locked &&
    !p.correction &&
    pub &&
    team &&
    Array.isArray(r.participants) &&
    r.published.eligibleDigest === rosterDigest(r, pub)),
  );
  // Existing post-foundation accounts retain their stage. Players who boarded
  // this story must complete its transition before revealing/selecting a character.
  const crashReady = Boolean(eligible && receipt && !arrival);
  const flight = Boolean(
    ((release || program || cohort?.currentWeek === 1) && !eligible) ||
    crashReady,
  );
  return {
    stage: crashReady ? "CRASH" : flight ? "FLIGHT" : "EXPEDITION",
    flight,
    crashReady,
    crashComplete: Boolean(arrival),
    characterSelectionRequired: Boolean(
      !flight && arrival && !arrival.characterSelectedAt,
    ),
    introComplete: Boolean(receipt),
    introCompletedAt: receipt?.completedAt || null,
    ...(flight
      ? {
          reason:
            "Complete Week 1 and wait for approved results and final team publication.",
        }
      : {}),
  };
}
export function flightIdentity(user, story) {
  return {
    ...user,
    level: experienceLevel(user.xp),
    ...(story.flight || story.characterSelectionRequired
      ? {
          characterHidden: true,
          characterKey: null,
          characterVariant: null,
          avatar: null,
        }
      : { characterHidden: false }),
    ...(story.flight
      ? {
          teamId: null,
          teamRole: null,
          teamRoleCode: null,
          teamRoleCodes: [],
          assignment: null,
          roleRotation: null,
        }
      : {}),
    story,
  };
}
export async function publicPlayer(user) {
  if (user?.mustChangePassword) return { _id: user._id, name: user.name, role: user.role, mustChangePassword: true, ...(collegeContext() ? { collegeId: collegeContext().college._id } : {}) };
  if (!user) return null;
  if(user.role==="DISCUSSION_ONLY")return {_id:user._id,name:user.name,role:user.role,cohortId:user.cohortId,authVersion:user.authVersion,
    ...(collegeContext()?{collegeId:collegeContext().college._id}:{})};
  const story = await playerStage(user);
  const current = await syncExpeditionRole(user, story);
  return { ...flightIdentity(current, story), ...(collegeContext() ? { collegeId: collegeContext().college._id } : {}) };
}

export async function syncExpeditionRole(user, story, session = null, releasedSprint = null) {
  if (user.role !== "GAMER" || user.active === false || story.flight || !user.teamId) return user;
  const cohortId = user.cohortId || "alpha";
  const sprint = releasedSprint || await models.PilotSprint.findOne({ cohortId, state: { $ne: "DRAFT" } })
    .sort({ "data.number": -1 }).session(session).lean();
  const sprintNumber = sprint?.data.number || 1;
  if (user.roleRotation?.sprintNumber > sprintNumber) return user;
  let group = sprint?.data.teams.find(team => team.members.includes(user._id));
  if (scheduledTeam(group) && !group.kickoff) return user;
  if (!group) {
    const programme = await models.WeekOneProgram.findById(cohortId).session(session).lean();
    const source = publishedTeamRoster(programme?.data)?.teams.find(team => team.members.includes(user._id));
    if (source) group = { teamId: source.id, members: source.members };
  }
  if (!group && user.teamId) {
    // Existing post-flight teams without a recovery publication get a stable
    // first rotation; subsequent sprint releases use the published seat order.
    const members = await models.User.find({ ...cohortFilter(user), teamId: user.teamId, role: "GAMER", active: { $ne: false } })
      .sort({ _id: 1 }).select("_id").session(session).lean();
    group = { teamId: user.teamId, members: members.map(row => row._id) };
  }
  if (!group) return user;
  const activeMembers=await models.User.find({$and:[cohortFilter(user)],teamId:user.teamId,role:"GAMER",active:{$ne:false}}).select("_id").session(session).lean();
  const liveIds=new Set(activeMembers.map(p=>p._id));
  group={...group,members:group.members.filter(id=>liveIds.has(id))};
  const savedRole = (scheduledTeam(group) ? group.roleAssignments || technicalRoles(group.members, sprintNumber) : sprintRoleAssignments(group.members, sprintNumber)).find(row => row.userId === user._id);
  if (!savedRole) return user;
  const technical = scheduledTeam(group) ? technicalRole(savedRole) : savedRole;
  const role = { ...technical, roleCodes: [...technical.roleCodes], responsibilityLabels: [...technical.responsibilityLabels] };
  if (scheduledTeam(group) && group.leaderId === user._id) {
    role.roleCodes = [...role.roleCodes, "TEAM_LEAD"];
    role.responsibilityLabels = [...role.responsibilityLabels, "Temporary Team Leader"];
  }
  const roleRotation = { teamId: group.teamId, baseIndex: role.baseIndex, sprintNumber };
  if (user.teamRoleCode !== role.code || JSON.stringify(user.teamRoleCodes)!==JSON.stringify(role.roleCodes) || user.roleRotation?.sprintNumber !== sprintNumber ||
      user.roleRotation?.teamId !== group.teamId || user.roleRotation?.baseIndex !== role.baseIndex) {
    await models.User.updateOne({ _id: user._id, role: "GAMER", $or: [
      { "roleRotation.sprintNumber": { $exists: false } }, { "roleRotation.sprintNumber": { $lte: sprintNumber } },
    ] },
      { $set: { teamRoleCode: role.code, teamRoleCodes:role.roleCodes,assignment: role.responsibilityLabels.join(" · "), roleRotation } }, { session });
  }
  return { ...user, teamRoleCode: role.code, teamRoleCodes:role.roleCodes,assignment: role.responsibilityLabels.join(" · "), roleRotation };
}
export async function requireExpedition(user, session = null, { allowPendingArrival = false } = {}) {
  const story = await playerStage(user, session);
  // An approved teammate can receive saved team assignments before watching
  // their personal arrival. Their own gameplay still uses the strict check.
  if (story.flight && !(allowPendingArrival && story.crashReady))
    throw Object.assign(
      new Error(
        "This activity opens after Week 1 clearance and approved final-team publication. Return to your flight learning.",
      ),
      { status: 403 },
    );
}
export async function guardFlightApi(user, route, method) {
  // Some routes (including state) are allowed at every flight/intro stage.
  // Their own handlers still enforce current account and record permissions.
  if (flightApiAllowed(route, method, false) && flightApiAllowed(route, method, true)) return;
  const story = await playerStage(user);
  if (story.flight && !flightApiAllowed(route, method, story.introComplete))
    throw Object.assign(
      new Error(
        story.introComplete
          ? "This module is not available during your Week 1 flight."
          : "Begin your helicopter journey before starting learning activities.",
      ),
      { status: 403 },
    );
}
export async function completeFlightIntro(user, body) {
  if (user.role !== "GAMER" || user.active === false)
    throw Object.assign(new Error("An active Player account is required."), {
      status: 403,
    });
  if (Object.keys(body).length)
    throw Object.assign(
      new Error("No identity or stage overrides are accepted."),
      { status: 400 },
    );
  const story = await playerStage(user);
  if (!story.flight)
    throw Object.assign(
      new Error("The flight opening is not active for this account."),
      { status: 409 },
    );
  try {
    await models.FlightOpening.updateOne(
      { _id: JSON.stringify([user.cohortId || "alpha", user._id]) },
      {
        $setOnInsert: {
          userId: user._id,
          cohortId: user.cohortId || "alpha",
          completedAt: new Date(),
        },
      },
      { upsert: true, writeConcern: { w: "majority" } },
    );
  } catch (error) {
    // Simultaneous first welcomes may race on the same unique personal receipt.
    if (error.code !== 11000) throw error;
  }
  return { success: true };
}

export async function completeCrashArrival(user, body) {
  if (user.role !== "GAMER" || user.active === false)
    throw Object.assign(new Error("An active Player account is required."), {
      status: 403,
    });
  if (Object.keys(body).length)
    throw Object.assign(
      new Error("No identity or stage overrides are accepted."),
      { status: 400 },
    );
  return transaction(async (session) => {
    const current = await models.User.findById(user._id)
      .session(session)
      .lean();
    if (!current || current.active === false || current.role !== "GAMER")
      throw Object.assign(new Error("An active Player account is required."), {
        status: 403,
      });
    const story = await playerStage(current, session);
    if (story.crashComplete && !story.flight) {
      await syncExpeditionRole(current, story, session);
      return { success: true };
    }
    if (!story.crashReady)
      throw Object.assign(
        new Error("This story transition is not available yet."),
        { status: 403 },
      );
    await models.CrashArrival.updateOne(
      { _id: JSON.stringify([current.cohortId || "alpha", current._id]) },
      {
        $setOnInsert: {
          userId: current._id,
          cohortId: current.cohortId || "alpha",
          completedAt: new Date(),
        },
      },
      { upsert: true, session },
    );
    await syncExpeditionRole(current, { ...story, flight: false }, session);
    return { success: true };
  });
}
