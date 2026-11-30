import { randomUUID } from "node:crypto";
import { models, connect, transaction } from "./db.js";
import { scope, cohortOf, permitted, demand } from "./access-scope.js";
import { localParts } from "./day-one-rules.js";
import {
  validateShift,
  validCalendarDate,
  attendanceDate,
  shiftDayWindow,
} from "./attendance-shift-rules.js";

async function accessFor(actor, session = null, write = false) {
  const access = await scope(actor, session);
  demand(
    ["CENTRE_COMMAND", "MISSION_COMMANDER"].includes(access.user.role),
    "Staff access is required.",
    403,
  );
  if (write)
    demand(
      permitted(access.user, "game:write"),
      "Attendance setup editing is not permitted.",
      403,
    );
  return access;
}
export async function attendanceSetup(actor, now = new Date()) {
  await connect();
  const access = await accessFor(actor),
    cohort = await models.Cohort.findById(cohortOf(access.user)).lean();
  demand(cohort, "Cohort not found.", 404);
  const cc = access.user.role === "CENTRE_COMMAND",
    users = await models.User.find({ _id: { $in: access.userIds } })
      .select("name teamId")
      .lean(),
    teams = access.teams.map((t) => ({ id: t._id, name: t.name }));
  const entries = (cohort.attendanceSetup?.entries || []).filter(
    (e) =>
      cc ||
      e.targetType === "COHORT" ||
      (e.targetType === "TEAM" && teams.some((t) => t.id === e.targetId)) ||
      (e.targetType === "PLAYER" && access.userIds.includes(e.targetId)),
  );
  const actors = await models.User.find({
    _id: { $in: entries.map((e) => e.actorId) },
  })
    .select("name")
    .lean();
  const day = localParts(
    now,
    cohort.workingCalendar?.timeZone || "Asia/Kolkata",
  ).day;
  return {
    cohortId: cohort._id,
    version: cohort.attendanceSetup?.version || 0,
    today: day,
    nextDay: attendanceDate(day, 1),
    timeZone: cohort.workingCalendar?.timeZone || "Asia/Kolkata",
    canEdit: permitted(access.user, "game:write"),
    canCohort: cc,
    teams,
    players: users.map((u) => ({ id: u._id, name: u.name, teamId: u.teamId })),
    entries: entries.map((e) => ({
      ...e,
      actorName: actors.find((a) => a._id === e.actorId)?.name || "Staff",
    })),
  };
}
export async function publishAttendanceShift(actor, body, now = new Date()) {
  await connect();
  demand(
    body &&
      Object.keys(body).every((k) =>
        [
          "shift",
          "targetType",
          "targetId",
          "effectiveDay",
          "reason",
          "version",
          "extendActive",
        ].includes(k),
      ),
    "Provide only shift publication fields.",
    400,
  );
  validateShift(body.shift);
  demand(
    ["COHORT", "TEAM", "PLAYER"].includes(body.targetType) &&
      typeof body.targetId === "string" &&
      body.targetId.length <= 200,
    "Choose an assignment target.",
    400,
  );
  demand(
    typeof body.reason === "string" &&
      body.reason.trim().length >= 5 &&
      body.reason.length <= 1000,
    "Enter a reason (5–1000 characters).",
    400,
  );
  demand(
    Number.isInteger(body.version) &&
      body.version >= 0 &&
      typeof body.extendActive === "boolean",
    "Refresh shift setup before saving.",
    400,
  );
  return transaction(async (session) => {
    const access = await accessFor(actor, session, true),
      cohortId = cohortOf(access.user),
      cc = access.user.role === "CENTRE_COMMAND";
    demand(
      body.targetType === "COHORT"
        ? cc && body.targetId === cohortId
        : body.targetType === "TEAM"
          ? access.teams.some((t) => t._id === body.targetId)
          : access.userIds.includes(body.targetId),
      "This assignment is outside your managed teams.",
      403,
    );
    const cohort = await models.Cohort.findOneAndUpdate(
      { _id: cohortId },
      { $inc: { calendarAttendanceLock: 1 } },
      { session, new: true },
    );
    demand(cohort, "Cohort not found.", 404);
    demand(
      (cohort.attendanceSetup?.version || 0) === body.version,
      "Shift setup changed. Refresh before saving.",
      409,
    );
    const today = localParts(
      now,
      cohort.workingCalendar?.timeZone || "Asia/Kolkata",
    ).day;
    demand(
      validCalendarDate(body.effectiveDay) && body.effectiveDay >= today,
      "Choose today or a future effective date.",
      400,
    );
    const entries = cohort.attendanceSetup?.entries || [];
    demand(entries.length < 1000, "Shift history is full.", 409);
    const entry = {
      id: randomUUID(),
      version: body.version + 1,
      targetType: body.targetType,
      targetId: body.targetId,
      effectiveDay: body.effectiveDay,
      shift: { ...body.shift, name: body.shift.name.trim() },
      reason: body.reason.trim(),
      actorId: access.user._id,
      createdAt: now.toISOString(),
    };
    cohort.attendanceSetup = {
      version: entry.version,
      entries: [...entries, entry],
    };
    cohort.markModified("attendanceSetup");
    await cohort.save({ session });
    let extended = 0;
    if (body.extendActive && body.effectiveDay === today) {
      const users = await models.User.find({
        _id: { $in: access.userIds },
        ...(body.targetType === "TEAM"
          ? { teamId: body.targetId }
          : body.targetType === "PLAYER"
            ? { _id: body.targetId }
            : {}),
      })
        .session(session)
        .lean();
      const rows = await models.Attendance.find({
        cohortId,
        userId: { $in: users.map((u) => u._id) },
        sessionState: "ACTIVE",
        day: today,
      })
        .session(session)
        .lean();
      for (const row of rows) {
        const user = users.find((u) => u._id === row.userId),
          window = shiftDayWindow(cohort, user, today);
        if (
          window?.policyId === entry.id &&
          window.cutoffAt > now &&
          window.cutoffAt > new Date(row.cutoffAt)
        ) {
          await models.Attendance.updateOne(
            { _id: row._id, sessionState: "ACTIVE" },
            {
              $set: { cutoffAt: window.cutoffAt, checkDueAt: window.cutoffAt },
              $push: {
                sessionEvents: {
                  type: "SHIFT_EXTENDED",
                  at: now,
                  source: "STAFF",
                  reason: entry.reason,
                  cutoffAt: window.cutoffAt,
                },
              },
            },
            { session },
          );
          extended++;
        }
      }
    }
    return {
      success: true,
      version: entry.version,
      effectiveDay: entry.effectiveDay,
      extended,
    };
  });
}
