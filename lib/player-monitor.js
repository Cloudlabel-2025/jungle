import { randomUUID } from "node:crypto";
import { models, connect } from "./db.js";
import { scope, demand, permitted, cohortOf } from "./access-scope.js";
import { requireExpedition } from "./player-stage.js";
import { collegeContext } from "./college-context.js";
import { avatarFor } from "./avatar.js";
import { formerAcademyContributors } from "./academy-contributors.js";
import { foundationTaskPosition } from "./academy-foundation.js";
import {
  HELP_STATES,
  presenceState,
  monitorConfiguration,
  monitorRoom,
  recordingDays,
} from "./player-monitor-rules.js";

const date = () => new Date();
const lease = (seconds = 45) => new Date(Date.now() + seconds * 1000);
const staff = (user) =>
  ["CENTRE_COMMAND", "MISSION_COMMANDER"].includes(user.role);
async function access(actor) {
  await connect();
  const a = await scope(actor);
  if (a.user.globalCCId)
    await (
      await import("./platform-auth.js")
    ).requirePlatformAdmin(a.user.globalCCId);
  demand(!a.user.mustChangePassword, "Use your permanent password.", 401);
  demand(staff(a.user) || a.user.role === "GAMER");
  if (a.user.role === "GAMER") await requireExpedition(a.user);
  else
    demand(
      permitted(a.user, "reports:read") || permitted(a.user, "sprint:write"),
    );
  return a;
}
async function audit(a, action, sessionId) {
  await models.MonitorAudit.create({
    _id: randomUUID(),
    actorId: a.user._id,
    action,
    sessionId,
    createdAt: date(),
  });
}
async function target(a, userId) {
  const user = await models.User.findOne({
    $and: [
      a.tenant,
      {
        _id: userId,
        role: "GAMER",
        active: { $ne: false },
        teamId: { $in: a.teamIds },
      },
    ],
  })
    .select("_id name teamId cohortId")
    .lean();
  demand(user, "Player is outside your current team scope.");
  return user;
}
async function sessionFor(a, id, ownerOnly = false) {
  demand(
    typeof id === "string" && id.length <= 100,
    "Choose a sharing session.",
    400,
  );
  const session = await models.MonitorSession.findById(id).lean();
  demand(
    session && session.expiresAt > date() && session.state !== "ENDED",
    "This sharing session has ended.",
    410,
  );
  const player = await target(a, session.userId);
  demand(
    session.teamId === player.teamId && session.cohortId === cohortOf(a.user),
    "The player's team has changed. Request a new view.",
    410,
  );
  if (ownerOnly || a.user.role === "GAMER")
    demand(session.userId === a.user._id);
  return session;
}
// Re-evaluate the current memberships and permissions, never trust a room token
// or yesterday's team roster as authorization. Media calls are outside game transactions.
export async function reconcileMonitorSession(session) {
  const media = await import("./player-monitor-media.js");
  const owner = await models.User.findOne({
    _id: session.userId,
    active: { $ne: false },
    teamId: session.teamId,
  }).lean();
  const presence = await models.MonitorPresence.findById(session.userId).lean();
  if (
    (collegeContext()?.college?.status &&
      collegeContext().college.status !== "ACTIVE") ||
    !owner ||
    owner.mustChangePassword ||
    !presence ||
    presence.teamId !== session.teamId ||
    presenceState(presence) === "OFFLINE" ||
    session.expiresAt <= date()
  ) {
    await endSession(session);
    return false;
  }
  const viewers = await models.MonitorViewer.find({
    sessionId: session._id,
  }).lean();
  for (const viewer of viewers) {
    let valid = viewer.expiresAt > date();
    if (valid)
      try {
        const a = await access({ _id: viewer.userId });
        valid =
          staff(a.user) &&
          a.teamIds.includes(session.teamId) &&
          cohortOf(a.user) === session.cohortId;
      } catch {
        valid = false;
      }
    if (!valid) {
      await media.removeMonitorViewer(session.room, viewer.identity);
      await models.MonitorViewer.deleteOne({ _id: viewer._id });
    }
  }
  return true;
}
async function endSession(session) {
  await models.MonitorSession.updateOne(
    { _id: session._id },
    {
      $set: {
        state: "ENDED",
        open: false,
        endedAt: date(),
        updatedAt: date(),
        cleanupPending: true,
      },
    },
  );
  const media = await import("./player-monitor-media.js");
  await media.stopMonitorRoom(session.room);
  await models.MonitorSession.updateOne(
    { _id: session._id },
    { $set: { cleanupPending: false } },
  );
  await models.MonitorViewer.deleteMany({ sessionId: session._id });
}

export async function monitorMaintenance() {
  await connect();
  const sessions = await models.MonitorSession.find({
    $or: [{ state: { $ne: "ENDED" } }, { cleanupPending: true }],
  })
    .limit(100)
    .lean();
  let ended = 0,
    deleted = 0,
    failed = 0;
  for (const session of sessions)
    try {
      if (
        session.state === "ENDED" ||
        session.expiresAt <= date() ||
        (session.state === "CONNECTING" &&
          Date.now() - new Date(session.updatedAt).getTime() > 60000)
      ) {
        await endSession(session);
        ended++;
      } else if (
        session.state === "SHARING" &&
        !(await reconcileMonitorSession(session))
      )
        ended++;
    } catch {
      failed++;
    }
  const media = await import("./player-monitor-media.js");
  for (const row of await models.MonitorRecording.find({
    expiresAt: { $lte: date() },
    state: { $ne: "DELETED" },
  })
    .limit(100)
    .lean())
    try {
      await media.deleteMonitorRecording(row.objectKey);
      await models.MonitorRecording.updateOne(
        { _id: row._id },
        { $set: { state: "DELETED" }, $unset: { objectKey: 1 } },
      );
      deleted++;
    } catch {
      failed++;
    }
  return { ended, deleted, failed };
}

export async function monitorWebhook(event) {
  await connect();
  const roomName = event.room?.name || event.egressInfo?.roomName;
  if (!roomName) return;
  const session = await models.MonitorSession.findOne({
    room: roomName,
  }).lean();
  const media = await import("./player-monitor-media.js");
  if (event.event === "egress_ended" && session) {
    await models.MonitorRecording.updateOne(
      { sessionId: session._id, egressId: event.egressInfo?.egressId },
      { $set: { state: media.monitorEgressStatus(event.egressInfo.status) } },
    );
    return;
  }
  if (!session || session.state === "ENDED" || session.expiresAt <= date()) {
    if (event.event === "participant_joined")
      await media.stopMonitorRoom(roomName);
    return;
  }
  if (event.event === "participant_joined") {
    // A signed provider webhook identifies its own egress participant; it is
    // the server-created recorder, never a browser viewer with a room token.
    if (event.participant?.kind === 2 && session.recordingConsent) return;
    const identity = event.participant?.identity;
    const owner = identity === `player:${session.userId}`;
    const viewer = owner
      ? null
      : await models.MonitorViewer.findOne({
          sessionId: session._id,
          identity,
          expiresAt: { $gt: date() },
        }).lean();
    if (!owner && !viewer) {
      await media.removeMonitorViewer(roomName, identity);
      return;
    }
    if (owner && !["CONNECTING", "SHARING"].includes(session.state)) {
      await media.removeMonitorViewer(roomName, identity);
      return;
    }
    await reconcileMonitorSession(session);
  }
  if (event.event === "room_finished") {
    await models.MonitorSession.updateOne(
      { _id: session._id },
      {
        $set: {
          state: "ENDED",
          open: false,
          endedAt: date(),
          cleanupPending: false,
        },
      },
    );
    await models.MonitorViewer.deleteMany({ sessionId: session._id });
  }
}

export async function monitorRoster(actor) {
  const a = await access(actor);
  const gamers = await models.User.find({
    $and: [
      a.tenant,
      { role: "GAMER", active: { $ne: false }, teamId: { $in: a.teamIds } },
    ],
  })
    .select("_id name teamId avatar characterVariant")
    .lean();
  const ids = gamers.map((g) => g._id);
  const filter = {
    userId: { $in: ids },
    teamId: { $in: a.teamIds },
    cohortId: cohortOf(a.user),
  };
  const [presence, works, rewards, sessions, projects] = await Promise.all([
    models.MonitorPresence.find(filter).lean(),
    models.AcademyWork.find({
      teamId: { $in: a.teamIds },
      cohortId: cohortOf(a.user),
      archivedAt: { $exists: false },
      core: true,
    })
      .select(
        "_id userId originalUserId enrollmentId teamId level slot taskIndex missionRole state expectedCoreTasks core assignmentVersion ownershipHistory",
      )
      .lean(),
    models.AcademyReward.find({
      userId: { $in: ids },
      teamId: { $in: a.teamIds },
    })
      .select("userId level bestStars")
      .lean(),
    staff(a.user)
      ? models.MonitorSession.find({
          ...filter,
          state: { $ne: "ENDED" },
          expiresAt: { $gt: date() },
        })
          .sort({ createdAt: -1 })
          .lean()
      : [],
    models.AcademyProject.find({
      cohortId: cohortOf(a.user),
      teamId: { $in: a.teamIds },
    })
      .select("contributions")
      .lean(),
  ]);
  const rows = gamers.map((g) => {
    const p = presence.find((p) => p.userId === g._id && p.teamId === g.teamId);
    const tasks = works.filter(
      (w) => w.userId === g._id && w.teamId === g.teamId,
    );
    const current =
      tasks.find((w) => w._id === p?.workId) ||
      tasks
        .filter((w) => w.state !== "ACCEPTED")
        .sort(
          (x, y) =>
            x.level - y.level || (x.taskIndex || 0) - (y.taskIndex || 0),
        )[0] ||
      tasks.at(-1);
    const levelTasks = tasks.filter((w) => w.level === current?.level);
    const sharing = sessions.find(
      (s) => s.userId === g._id && s.teamId === g.teamId,
    );
    return {
      id: g._id,
      name: g.name,
      avatar: avatarFor(g),
      teamId: g.teamId,
      team: a.teams.find((t) => t._id === g.teamId)?.name,
      status: presenceState(p),
      lastActiveAt: p?.activeAt || null,
      help: p?.help || "NONE",
      page: p?.page || null,
      level: current?.level || 1,
      task: current ? foundationTaskPosition(current, works).taskNumber : null,
      role: current?.missionRole || null,
      completed: levelTasks.filter((w) => w.state === "ACCEPTED").length,
      total: levelTasks.length || 5,
      stars: rewards
        .filter((r) => r.userId === g._id)
        .reduce((n, r) => n + (r.bestStars || 0), 0),
      published: projects.reduce(
        (count, project) =>
          count +
          Object.values(project.contributions || {}).filter(
            (c) => c.userId === g._id,
          ).length,
        0,
      ),
      ...(staff(a.user)
        ? {
            session: sharing ? { id: sharing._id, state: sharing.state } : null,
          }
        : {}),
    };
  });
  return {
    players: rows,
    formerContributors: await formerAcademyContributors(works, ids),
    serverTime: date().toISOString(),
    configuration: monitorConfiguration(),
    staff: staff(a.user),
  };
}

export async function monitorPulse(actor, body) {
  const a = await access(actor);
  demand(a.user.role === "GAMER");
  await target(a, a.user._id);
  const now = date();
  let workId;
  if (typeof body.workId === "string" && body.workId.length <= 200) {
    const work = await models.AcademyWork.findOne({
      _id: body.workId,
      userId: a.user._id,
      teamId: a.user.teamId,
      archivedAt: { $exists: false },
    })
      .select("_id state level kind")
      .lean();
    demand(work, "This task is no longer assigned to you.", 409);
    workId = work._id;
    if (work.kind === "FOUNDATION" && [1,2].includes(work.level)) {
      const running=work.state==="WORKING"&&body.visible===true&&body.active===true&&body.page==="CODE_LAB";
      const delta={$subtract:[now,"$lastPulseAt"]};
      await models.AcademyTaskTime.updateOne({_id:`${workId}:${a.user._id}`},[{$set:{
        cohortId:cohortOf(a.user),teamId:a.user.teamId,workId,userId:a.user._id,
        activeMs:{$add:[{$ifNull:["$activeMs",0]},{$cond:[{$and:[{$eq:["$running",true]},running,{$gt:[delta,0]},{$lte:[delta,60000]}]},delta,0]}]},
        lastPulseAt:now,running,
      }}],{upsert:true});
    }
  }
  const previous = await models.MonitorPresence.findById(a.user._id).lean();
  const values = {
    cohortId: cohortOf(a.user),
    teamId: a.user.teamId,
    userId: a.user._id,
    heartbeatAt: now,
    visible: body.visible === true,
    page: body.page === "CODE_LAB" ? "CODE_LAB" : "MAP",
    expiresAt: lease(86400),
    activeAt: body.active === true ? now : previous?.activeAt || new Date(0),
    help: HELP_STATES.includes(body.help)
      ? body.help
      : previous?.help || "NONE",
  };
  if (workId) values.workId = workId;
  await models.MonitorPresence.updateOne(
    { _id: a.user._id },
    { $set: values },
    { upsert: true },
  );
  const sessions = await models.MonitorSession.find({
    userId: a.user._id,
    state: { $ne: "ENDED" },
    expiresAt: { $gt: now },
  })
    .sort({ createdAt: -1 })
    .lean();
  for (const session of sessions) {
    if (
      session.teamId !== a.user.teamId ||
      session.cohortId !== cohortOf(a.user)
    )
      await endSession(session);
    else if (session.state === "SHARING")
      await reconcileMonitorSession(session);
  }
  const current = await models.MonitorSession.findOne({
    userId: a.user._id,
    state: { $ne: "ENDED" },
    expiresAt: { $gt: date() },
  })
    .sort({ createdAt: -1 })
    .lean();
  const viewers = current
    ? await models.MonitorViewer.find({
        sessionId: current._id,
        expiresAt: { $gt: date() },
      })
        .select("name")
        .lean()
    : [];
  return {
    configuration: monitorConfiguration(),
    session: current
      ? {
          id: current._id,
          state: current.state,
          requestedName: current.requestedName,
          recording: !!current.egressId,
        }
      : null,
    viewers: viewers.map((v) => v.name),
  };
}

export async function monitorAction(actor, body) {
  const a = await access(actor);
  if (body.action === "request" || body.action === "start") {
    const selfStart = body.action === "start";
    demand(selfStart ? a.user.role === "GAMER" : staff(a.user));
    demand(
      !selfStart || !body.userId || body.userId === a.user._id,
      "Start only your own gameplay stream.",
      403,
    );
    demand(
      monitorConfiguration().live,
      "LiveKit Cloud is not configured yet.",
      503,
    );
    const player = await target(a, selfStart ? a.user._id : body.userId);
    if (selfStart)
      await models.MonitorPresence.updateOne(
        { _id: player._id },
        {
          $set: {
            userId: player._id,
            teamId: player.teamId,
            cohortId: cohortOf(a.user),
            heartbeatAt: date(),
            activeAt: date(),
            visible: true,
            expiresAt: lease(86400),
            page: body.page === "CODE_LAB" ? "CODE_LAB" : "MAP",
          },
          $setOnInsert: { help: "NONE" },
        },
        { upsert: true },
      );
    demand(
      presenceState(
        await models.MonitorPresence.findById(player._id).lean(),
      ) !== "OFFLINE",
      "The player is offline. Try when they return.",
      409,
    );
    const existing = await models.MonitorSession.findOne({
      userId: player._id,
      open: true,
    }).lean();
    if (
      existing &&
      existing.teamId === player.teamId &&
      existing.cohortId === cohortOf(a.user) &&
      existing.state !== "ENDED" &&
      existing.expiresAt > date()
    ) {
      demand(
        !selfStart || existing.state === "REQUESTED",
        "You are already sharing in another game tab. Stop that stream before starting a new one.",
        409,
      );
      return { sessionId: existing._id };
    }
    if (existing) await endSession(existing);
    const id = randomUUID();
    let created;
    const values = {
      _id: id,
      userId: player._id,
      teamId: player.teamId,
      cohortId: cohortOf(a.user),
      room: monitorRoom(collegeContext()?.college?._id, id),
      state: "REQUESTED",
      requestedBy: a.user._id,
      requestedName: a.user.name,
      createdAt: date(),
      updatedAt: date(),
      expiresAt: lease(120),
      open: true,
    };
    try {
      created = await models.MonitorSession.findOneAndUpdate(
        { userId: player._id, open: true },
        { $setOnInsert: values },
        { upsert: true, new: true },
      ).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;
      created = await models.MonitorSession.findOne({
        userId: player._id,
        open: true,
      }).lean();
      if (!created) throw error;
    }
    demand(
      !selfStart || created.state === "REQUESTED",
      "A gameplay stream is already connecting or active.",
      409,
    );
    if (created._id === id)
      await audit(a, selfStart ? "START_LIVE_SESSION" : "REQUEST_VIEW", id);
    return { sessionId: created._id };
  }
  const session = await sessionFor(
    a,
    body.sessionId,
    ["share", "published", "stop", "decline"].includes(body.action),
  );
  const media = await import("./player-monitor-media.js");
  if (body.action === "share") {
    demand(
      a.user.role === "GAMER" && session.state === "REQUESTED",
      "Request a new sharing session.",
      409,
    );
    demand(body.consent === true, "Screen sharing needs your consent.", 400);
    const recordingConsent = body.recording === true;
    demand(
      !recordingConsent || monitorConfiguration().recording,
      "Recording storage is not configured.",
      503,
    );
    const claimed = await models.MonitorSession.updateOne(
      { _id: session._id, state: "REQUESTED" },
      {
        $set: {
          state: "CONNECTING",
          recordingConsent,
          updatedAt: date(),
          expiresAt: lease(14400),
        },
      },
    );
    demand(
      claimed.modifiedCount === 1,
      "This sharing request has already been handled.",
      409,
    );
    try {
      await media.createMonitorRoom(session.room);
    } catch (error) {
      await endSession(session);
      throw error;
    }
    await audit(
      a,
      recordingConsent ? "CONSENT_SCREEN_AND_RECORDING" : "CONSENT_SCREEN",
      session._id,
    );
    return media.monitorToken(
      session.room,
      `player:${a.user._id}`,
      a.user.name,
      true,
    );
  }
  if (body.action === "published") {
    demand(a.user.role === "GAMER" && session.state === "CONNECTING");
    const trackId = await media.monitorScreenTrack(
      session.room,
      `player:${a.user._id}`,
    );
    demand(trackId, "Share your game tab before starting a live view.", 409);
    await models.MonitorSession.updateOne(
      { _id: session._id, state: "CONNECTING" },
      { $set: { state: "SHARING", sharingAt: date(), updatedAt: date() } },
    );
    if (session.recordingConsent) {
      const id = randomUUID(),
        objectKey = `vow-monitor/${collegeContext()?.college?._id || "local"}/${id}.mp4`;
      const expiresAt = new Date(Date.now() + recordingDays() * 86400000);
      await models.MonitorRecording.create({
        _id: id,
        sessionId: session._id,
        cohortId: session.cohortId,
        teamId: session.teamId,
        userId: session.userId,
        objectKey,
        state: "STARTING",
        createdAt: date(),
        expiresAt,
      });
      try {
        const egressId = await media.recordMonitorScreen(
          session.room,
          trackId,
          objectKey,
        );
        await models.MonitorRecording.updateOne(
          { _id: id },
          { $set: { egressId, state: "RECORDING" } },
        );
        await models.MonitorSession.updateOne(
          { _id: session._id },
          { $set: { egressId } },
        );
      } catch (error) {
        await models.MonitorRecording.updateOne(
          { _id: id },
          { $set: { state: "FAILED" } },
        );
        await endSession(session);
        throw error;
      }
    }
    return { sharing: true };
  }
  if (body.action === "stop" || body.action === "decline") {
    await endSession(session);
    await audit(a, "STOP_SHARING", session._id);
    return { ended: true };
  }
  demand(staff(a.user));
  if (body.action === "join") {
    demand(
      session.state === "SHARING" && (await reconcileMonitorSession(session)),
      "Waiting for the player to share their game tab.",
      409,
    );
    demand(
      (await models.MonitorViewer.countDocuments({
        userId: a.user._id,
        expiresAt: { $gt: date() },
      })) < 4,
      "Close a live view before opening another (maximum four).",
      409,
    );
    const identity = `viewer:${randomUUID()}`,
      id = randomUUID();
    await models.MonitorViewer.create({
      _id: id,
      sessionId: session._id,
      userId: a.user._id,
      name: a.user.name,
      identity,
      expiresAt: lease(),
    });
    await audit(a, "JOIN_VIEW", session._id);
    return {
      ...(await media.monitorToken(session.room, identity, a.user.name, false)),
      viewerId: id,
    };
  }
  if (body.action === "viewer-pulse" || body.action === "leave") {
    const viewer = await models.MonitorViewer.findOne({
      _id: body.viewerId,
      sessionId: session._id,
      userId: a.user._id,
      expiresAt: { $gt: date() },
    }).lean();
    demand(viewer, "Your viewing permission expired. Reopen Live view.", 410);
    if (body.action === "leave") {
      await media.removeMonitorViewer(session.room, viewer.identity);
      await models.MonitorViewer.deleteOne({ _id: viewer._id });
      return { left: true };
    }
    demand(
      session.state === "SHARING" && (await reconcileMonitorSession(session)),
      "Screen sharing has ended.",
      410,
    );
    await models.MonitorViewer.updateOne(
      { _id: viewer._id },
      { $set: { expiresAt: lease() } },
    );
    return { valid: true };
  }
  demand(false, "Unknown monitor action.", 400);
}

export async function monitorRecordings(actor, userId, recordingId) {
  const a = await access(actor);
  demand(staff(a.user));
  await target(a, userId);
  const filter = {
    userId,
    teamId: { $in: a.teamIds },
    cohortId: cohortOf(a.user),
    expiresAt: { $gt: date() },
  };
  const media = await import("./player-monitor-media.js");
  if (recordingId) {
    const row = await models.MonitorRecording.findOne({
      ...filter,
      _id: recordingId,
    }).lean();
    demand(row, "This recording is unavailable or expired.", 404);
    const state =
      row.state === "READY"
        ? "READY"
        : await media.monitorRecordingState(row.egressId);
    demand(
      state === "READY",
      "This recording is still processing or could not be completed.",
      409,
    );
    await audit(a, "REPLAY", row.sessionId);
    return { url: await media.monitorReplayUrl(row.objectKey), expiresIn: 60 };
  }
  const rows = await models.MonitorRecording.find(filter)
    .select("_id createdAt expiresAt state egressId")
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  return {
    recordings: await Promise.all(
      rows.map(async (row) => {
        const state =
          row.state === "READY"
            ? "READY"
            : row.egressId
              ? await media.monitorRecordingState(row.egressId)
              : row.state;
        if (state === "READY" && row.state !== "READY")
          await models.MonitorRecording.updateOne(
            { _id: row._id },
            { $set: { state } },
          );
        return {
          id: row._id,
          createdAt: row.createdAt,
          expiresAt: row.expiresAt,
          state,
        };
      }),
    ),
  };
}
