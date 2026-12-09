import { connect, models } from "./db.js";
import { demand } from "./access-scope.js";
import { ticketScope } from "./support.js";

const closed = ["RESOLVED", "CLOSED"],
  pageSize = 100;
export async function staffHelpSnapshot(
  actor,
  { view = "open", page = 0 } = {},
  now = new Date(),
) {
  await connect();
  const user = await models.User.findOne({
    _id: actor?._id,
    active: { $ne: false },
  })
    .select("_id role cohortId")
    .lean();
  demand(
    user && ["CENTRE_COMMAND", "MISSION_COMMANDER"].includes(user.role),
    "Command access is required.",
    403,
  );
  demand(
    ["open", "resolved", "all"].includes(view),
    "Choose a help queue.",
    400,
  );
  demand(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    "Choose a valid page.",
    400,
  );
  const cohortId = user.cohortId || "alpha",
    privateScope = ticketScope(user),
    questionScope = { cohortId };
  const privateFilter = {
    ...privateScope,
    ...(view === "all"
      ? {}
      : { state: view === "resolved" ? { $in: closed } : { $nin: closed } }),
  };
  const questionFilter = {
    ...questionScope,
    ...(view === "all"
      ? {}
      : {
          "data.status": view === "resolved" ? "RESOLVED" : { $ne: "RESOLVED" },
        }),
  };
  const awaitingPrivate = {
    ...privateScope,
    state: { $in: ["NEW", "TRIAGED", "ASSIGNED", "IN_PROGRESS"] },
  };
  const [
    tickets,
    questions,
    privateTotal,
    questionTotal,
    pendingPrivate,
    pendingQuestions,
    unassigned,
    overdue,
    operators,
    latestPrivate,
    latestQuestion,
  ] = await Promise.all([
    models.HelpTicket.aggregate([
      { $match: privateFilter },
      {
        $project: {
          createdBy: 1,
          assignedTo: 1,
          description: 1,
          state: 1,
          category: 1,
          createdAt: 1,
          updatedAt: 1,
          dueAt: 1,
          firstResponseAt: 1,
          breachedAt: 1,
          escalated: 1,
        },
      },
      {
        $addFields: {
          _helpPending: {
            $cond: [
              {
                $in: ["$state", ["NEW", "TRIAGED", "ASSIGNED", "IN_PROGRESS"]],
              },
              1,
              0,
            ],
          },
        },
      },
      { $sort: { _helpPending: -1, escalated: -1, createdAt: 1, _id: 1 } },
      { $skip: page * pageSize },
      { $limit: pageSize },
    ]),
    models.WeekOneTicket.aggregate([
      { $match: questionFilter },
      {
        $project: {
          userId: 1,
          category: 1,
          day: 1,
          "data.question": 1,
          "data.status": 1,
          "data.replies": 1,
          "data.createdAt": 1,
          "data.assignedTo": 1,
        },
      },
      {
        $addFields: {
          _helpPending: {
            $cond: [{ $in: ["$data.status", ["OPEN", "ESCALATED"]] }, 1, 0],
          },
        },
      },
      { $sort: { _helpPending: -1, "data.createdAt": 1, _id: 1 } },
      { $skip: page * pageSize },
      { $limit: pageSize },
    ]),
    models.HelpTicket.countDocuments(privateFilter),
    models.WeekOneTicket.countDocuments(questionFilter),
    models.HelpTicket.countDocuments(awaitingPrivate),
    models.WeekOneTicket.countDocuments({
      ...questionScope,
      "data.status": { $in: ["OPEN", "ESCALATED"] },
    }),
    user.role === "CENTRE_COMMAND"
      ? models.HelpTicket.countDocuments({
          ...privateScope,
          state: { $nin: closed },
          assignedTo: null,
        })
      : 0,
    models.HelpTicket.countDocuments({
      ...awaitingPrivate,
      firstResponseAt: null,
      $or: [{ breachedAt: { $ne: null } }, { dueAt: { $lt: now } }],
    }),
    models.User.find({
      role: { $in: ["CENTRE_COMMAND", "MISSION_COMMANDER"] },
      active: { $ne: false },
      ...(cohortId === "alpha"
        ? {
            $or: [
              { cohortId },
              { cohortId: { $exists: false } },
              { cohortId: null },
            ],
          }
        : { cohortId }),
    })
      .select("_id name role")
      .lean(),
    models.HelpTicket.findOne(awaitingPrivate)
      .select("createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .lean(),
    models.WeekOneTicket.findOne({
      ...questionScope,
      "data.status": { $in: ["OPEN", "ESCALATED"] },
    })
      .select("data.createdAt")
      .sort({ "data.createdAt": -1, _id: -1 })
      .lean(),
  ]);
  const events = await models.SupportEvent.find({
    cohortId,
    ticketId: { $in: tickets.map((t) => t._id) },
    kind: "SUBSTANTIVE_RESPONSE",
  })
    .select("_id ticketId actorId details.guidance createdAt")
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  const names = await models.User.find({
    _id: {
      $in: [
        ...new Set([
          ...tickets.map((t) => t.createdBy),
          ...tickets.map((t) => t.assignedTo).filter(Boolean),
          ...questions.map((t) => t.userId),
          ...events.map((e) => e.actorId),
          ...questions.flatMap((t) =>
            (t.data?.replies || []).map((r) => r.actorId),
          ),
        ]),
      ],
    },
  })
    .select("_id name")
    .lean();
  const name = (id) =>
    names.find((p) => p._id === id)?.name ||
    operators.find((p) => p._id === id)?.name ||
    "Player";
  const rows = [
    ...tickets.map((t) => ({
      key: `ticket:${t._id}`,
      id: t._id,
      kind: "ticket",
      name: name(t.createdBy),
      text: t.description,
      status: t.state,
      category: t.category,
      assignedTo: t.assignedTo,
      ownerName: t.assignedTo ? name(t.assignedTo) : "Unassigned",
      createdAt: t.createdAt,
      pending: ["NEW", "TRIAGED", "ASSIGNED", "IN_PROGRESS"].includes(t.state),
      overdue:
        !t.firstResponseAt &&
        !closed.includes(t.state) &&
        Boolean(t.breachedAt || (t.dueAt && new Date(t.dueAt) < now)),
      escalated: Boolean(t.escalated),
      replies: events
        .filter((e) => e.ticketId === t._id)
        .map((e) => ({
          id: e._id,
          text: e.details?.guidance,
          by: name(e.actorId),
          at: e.createdAt,
        })),
    })),
    ...questions.map((t) => ({
      key: `question:${t._id}`,
      id: t._id,
      kind: "question",
      name: name(t.userId),
      text: t.data?.question,
      status: t.data?.status,
      category: t.category,
      ownerName:
        t.data?.assignedTo === "CC" ? "Centre Command" : "Mission Commander",
      createdAt: t.data?.createdAt,
      pending: ["OPEN", "ESCALATED"].includes(t.data?.status),
      escalated: t.data?.status === "ESCALATED",
      replies: (t.data?.replies || []).map((r) => ({
        id: r.id,
        text: r.text,
        by: name(r.actorId),
        at: r.at,
      })),
    })),
  ].sort(
    (a, b) =>
      Number(b.pending) - Number(a.pending) ||
      Number(b.overdue) - Number(a.overdue) ||
      Number(b.escalated) - Number(a.escalated) ||
      new Date(a.createdAt) - new Date(b.createdAt) ||
      a.key.localeCompare(b.key),
  );
  const latestAt = Math.max(
    +new Date(latestPrivate?.createdAt) || 0,
    +new Date(latestQuestion?.data?.createdAt) || 0,
  );
  return {
    latestRequestAt: latestAt ? new Date(latestAt).toISOString() : null,
    rows,
    operators,
    userId: user._id,
    role: user.role,
    cohortId,
    counts: { pending: pendingPrivate + pendingQuestions, unassigned, overdue },
    total: privateTotal + questionTotal,
    page,
    pages: Math.max(
      1,
      Math.ceil(Math.max(privateTotal, questionTotal) / pageSize),
    ),
    serverTime: now.toISOString(),
  };
}
