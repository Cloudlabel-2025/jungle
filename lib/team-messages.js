import { createHash, randomUUID } from "node:crypto";
import { models, connect, transaction } from "./db.js";
import { scope, cohortOf, demand, permitted } from "./access-scope.js";
import { requireExpedition } from "./player-stage.js";
import {discussionAccess} from "./group-discussion.js";
import mongoose from "mongoose";
import { collegeContext } from "./college-context.js";

// Avoid repeating whole transactions while this worker's sends contend on the
// same cohort lock. The database lock and fresh authorization remain inside
// every transaction, including sends from other workers and legacy callers.
const messageTurns = new WeakMap();
async function messageTurn(cohortId, work) {
  const connection = collegeContext()?.connection || mongoose.connection;
  let cohorts = messageTurns.get(connection);
  if (!cohorts) messageTurns.set(connection, (cohorts = new Map()));
  let queue = cohorts.get(cohortId);
  if (!queue) cohorts.set(cohortId, (queue = { tail: Promise.resolve(), count: 0 }));
  demand(queue.count < 128, "Comms are busy. Keep your draft and try again.", 503);
  queue.count++;
  const previous = queue.tail;
  let release;
  queue.tail = new Promise((resolve) => { release = resolve; });
  await previous;
  try { return await work(); }
  finally {
    queue.count--;
    release();
    if (!queue.count) cohorts.delete(cohortId);
  }
}

const digest = (value) => createHash("sha256").update(value).digest("hex");
async function access(actor, session, write = false, week) {
  if(week!==undefined&&week!==null&&week!=="")return discussionAccess(actor,week,{session,write});
  const a = await scope(actor, session);
  demand(
    ["GAMER", "CENTRE_COMMAND", "MISSION_COMMANDER"].includes(a.user.role),
  );
  if (a.user.role === "GAMER") await requireExpedition(a.user, session);
  else
    demand(
      permitted(a.user, write ? "game:write" : "reports:read"),
      "Team messaging is outside your delegated permissions.",
    );
  return a;
}
function audience(a, body) {
  const all = body.audience === "ALL";
  demand(
    body.audience === undefined || ["TEAM", "ALL"].includes(body.audience),
    "Choose a team or all teams.",
    400,
  );
  if(a.questDiscussion) {
    demand(!all||["CENTRE_COMMAND","MISSION_COMMANDER"].includes(a.user.role),"Discussion-only accounts and players cannot broadcast to all groups.");
    const selected=body.teamId||(a.teamIds.length===1?a.teamIds[0]:null);
    demand(all||a.teamIds.includes(selected),"Choose a currently authorized group room.");
    return {all,ids:all?a.teamIds:[selected]};
  }
  if (a.user.role === "GAMER") {
    demand(
      !all && (!body.teamId || body.teamId === a.user.teamId),
      "Players can message only their own team.",
    );
    demand(
      a.teamIds.includes(a.user.teamId),
      "An active team is required.",
      409,
    );
    return { all: false, ids: [a.user.teamId] };
  }
  if (all) return { all, ids: a.teamIds };
  demand(
    typeof body.teamId === "string" && a.teamIds.includes(body.teamId),
    "Choose a team within your college and management scope.",
  );
  return { all: false, ids: [body.teamId] };
}
function channelFilter(user, teamIds, questDiscussion=false) {
  if(questDiscussion)return {cohortId:cohortOf(user),channelKind:"QUEST_GROUP",teamId:{$in:teamIds}};
  return {
    channelKind:{$ne:"QUEST_GROUP"},
    teamId: { $in: teamIds },
    $or: [
      { cohortId: cohortOf(user) },
      { cohortId: { $exists: false } },
      { cohortId: null },
    ],
  };
}
export async function teamMessagesSnapshot(actor, query = {}) {
  await connect();
  const a = await access(actor,null,false,query.discussionWeek),
    target = audience(a, query);
  const filter = channelFilter(a.user, target.ids,a.questDiscussion);
  if (query.before) {
    demand(
      typeof query.before === "string" && query.before.length <= 600,
      "Invalid message cursor.",
      400,
    );
    let cursor;
    try {
      cursor = JSON.parse(Buffer.from(query.before, "base64url").toString());
    } catch {}
    demand(
      query.before.length <= 600 &&
        cursor &&
        typeof cursor.id === "string" &&
        cursor.id.length <= 200 &&
        Number.isFinite(Date.parse(cursor.at)),
      "Invalid message cursor.",
      400,
    );
    filter.$and = [
      {
        $or: [
          { createdAt: { $lt: new Date(cursor.at) } },
          { createdAt: new Date(cursor.at), _id: { $lt: cursor.id } },
        ],
      },
    ];
  }
  const rows = await models.Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(101)
    .lean();
  const more = rows.length > 100;
  if (more) rows.pop();
  const last = rows.at(-1);
  return {
    teams: a.teams.map((t) => ({ _id: t._id, name: t.name })),
    audience: target.all ? "ALL" : "TEAM",
    teamId: target.all ? null : target.ids[0],
    canSend:
      target.ids.length > 0 &&
      (a.user.role === "GAMER" || (a.questDiscussion&&a.user.role==="DISCUSSION_ONLY") || permitted(a.user, "game:write")),
    messages: rows
      .reverse()
      .map(
        ({
          _id,
          teamId,
          senderId,
          senderName,
          senderRole,
          message,
          isBlocker,
          resolvedAt,
          createdAt,
          broadcastId,
          requestId,
          audience,
        }) => ({
          _id,
          teamId,
          senderId,
          senderName,
          senderRole,
          message,
          isBlocker,
          resolvedAt,
          createdAt,
          broadcastId,
          requestId,
          audience,
        }),
      ),
    nextCursor:
      more && last
        ? Buffer.from(
            JSON.stringify({ at: last.createdAt, id: last._id }),
          ).toString("base64url")
        : null,
  };
}

export async function sendTeamMessage(
  actor,
  body,
  { session = null, now = new Date() } = {},
) {
  demand(
    body && typeof body === "object" && !Array.isArray(body),
    "Send a JSON message object.",
    400,
  );
  await connect();
  const send = async (session) => {
      const a = await access(actor, session, true,body.discussionWeek),
      target = audience(a, body);
    demand(
      target.ids.length,
      "There are no teams available to receive this message.",
      409,
    );
    demand(
      typeof body.message === "string" &&
        body.message.trim().length > 0 &&
        body.message.trim().length <= 2000,
      "Write a message between 1 and 2,000 characters.",
      400,
    );
    demand(
      body.requestId === undefined ||
        (typeof body.requestId === "string" &&
          /^[a-zA-Z0-9_-]{8,100}$/.test(body.requestId)),
      "Invalid message request ID.",
      400,
    );
    demand(
      a.user.role === "GAMER" || !body.isBlocker,
      "Only players can raise a team blocker.",
      400,
    );
    const message = body.message.trim(),
      isBlocker = body.isBlocker === true;
    const cohortId = cohortOf(a.user),
      canonical = {
        audience: target.all ? "ALL" : "TEAM",
        teamId: target.all ? null : target.ids[0],
        message,
        isBlocker,
        ...(a.questDiscussion?{channelKind:"QUEST_GROUP",week:a.week}:{}),
      };
    const payloadHash = digest(JSON.stringify(canonical));
    // Serialize same-cohort sends, including repeated legacy requests without a key.
    await models.Cohort.updateOne(
      { _id: cohortId },
      { $inc: { accessRevision: 1 } },
      { session },
    );
    const requestId = body.requestId || randomUUID();
    const dispatchId = `chat:${digest(JSON.stringify([cohortId, a.user._id, requestId]))}`;
    const previous = await models.MessageDispatch.findById(dispatchId)
      .session(session)
      .lean();
    if (previous) {
      demand(
        previous.payloadHash === payloadHash,
        "This send request was already used for a different message.",
        409,
      );
      demand(
        previous.teamIds.every((id) => a.teamIds.includes(id)),
        "Access to the original message recipients has changed.",
      );
      return {
        success: true,
        duplicate: true,
        broadcastId: dispatchId,
        delivered: previous.teamIds.length,
      };
    }
    // Old cached clients have no key. Collapse only their immediate identical resends.
    if (!body.requestId && !target.all) {
      const prior = await models.Message.findOne({
        ...channelFilter(a.user, target.ids,a.questDiscussion),
        senderId: a.user._id,
        message,
        isBlocker,
        createdAt: { $gte: new Date(+now - 5000) },
      })
        .session(session)
        .lean();
      if (prior)
        return {
          success: true,
          duplicate: true,
          broadcastId: prior.broadcastId || prior._id,
          delivered: 1,
        };
    }
    const recent = await models.MessageDispatch.countDocuments({
      cohortId,
      senderId: a.user._id,
      createdAt: { $gte: new Date(+now - 60000) },
    }).session(session);
    const legacy = await models.Message.countDocuments({
      ...channelFilter(a.user, a.teamIds,a.questDiscussion),
      senderId: a.user._id,
      requestId: { $exists: false },
      createdAt: { $gte: new Date(+now - 60000) },
    }).session(session);
    demand(
      recent + legacy < 20,
      "Comms rate limit: try again in a minute.",
      429,
    );
    await models.MessageDispatch.create(
      [
        {
          _id: dispatchId,
          cohortId,
          senderId: a.user._id,
          payloadHash,
          teamIds: target.ids,
          createdAt: now,
        },
      ],
      { session },
    );
    await models.Message.create(
      target.ids.map((teamId) => ({
        _id: `${dispatchId}:${digest(teamId).slice(0, 20)}`,
        cohortId,
        teamId,
        ...(a.questDiscussion?{channelKind:"QUEST_GROUP",questWeek:a.week,groupId:a.teams.find(t=>t._id===teamId).groupId}:{}),
        requestId,
        broadcastId: dispatchId,
        audience: canonical.audience,
        senderId: a.user._id,
        senderName: a.user.name,
        senderRole: a.user.role,
        message,
        isBlocker,
        createdAt: now,
      })),
      { session, ordered: true },
    );
    return {
      success: true,
      broadcastId: dispatchId,
      delivered: target.ids.length,
    };
  };
  return session ? send(session) : messageTurn(cohortOf(actor), () => transaction(send));
}
