import { randomUUID, createHash } from "node:crypto";
import { models, connect, transaction } from "./db.js";
import { ensureWeekOne, lockWeekOne } from "./week-one.js";
import { cohortOf, dayNumber } from "./week-one-rules.js";
import { blankProgram } from "./week-one-program-rules.js";
import {completionBased} from "./flight-progression.js";
import { scheduledAuthority, currentProgrammeStaff } from "./programme-authority.js";
import { fail, requiredText } from "./day-one-rules.js";
import {
  playerFlightProgress,
  closeCompletedFlightLevels,
} from "./flight-progress-store.js";

export const copy = (value) => JSON.parse(JSON.stringify(value));
export const fingerprint = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const rosterQuery = (cohortId) => ({
  role: "GAMER",
  active: { $ne: false },
  ...(cohortId === "alpha"
    ? { $or: [{ cohortId }, { cohortId: { $exists: false } }] }
    : { cohortId }),
});
export const permit = (user, roles) => {
  if (!roles.includes(user.role))
    fail("Your role cannot perform this Week 1 action.", 403);
};
export const staff = ["MISSION_COMMANDER", "CENTRE_COMMAND"];
export function editable(ctx) {
  if (ctx.p.locked && !ctx.p.correction)
    fail(
      "Results are locked. CC must authorise an audited correction first.",
      409,
    );
}
export const dayAt = (ctx, value, open = false) => {
  let day = ctx.release.days[dayNumber(value) - 1];
  if (ctx.playerLevels) {
    const level = ctx.playerLevels[day.day - 1];
    if (!level.available) fail(level.status, 403);
    day = { ...(day.toObject?.() || day), state: level.state };
  }
  if (open && day.state !== "OPEN")
    fail("This day is not open. Past days are read-only.", 409);
  return day;
};
export async function learner(ctx, userId = ctx.user._id) {
  const target = await models.User.findOne({
    _id: userId,
    ...rosterQuery(ctx.cohortId),
  })
    .session(ctx.session)
    .lean();
  if (!target) fail("Gamer not found in your cohort.", 404);
  let record = await models.WeekOneLearner.findById(
    `${ctx.cohortId}:${userId}`,
  ).session(ctx.session);
  if (!record)
    record = new models.WeekOneLearner({
      _id: `${ctx.cohortId}:${userId}`,
      cohortId: ctx.cohortId,
      userId,
      data: { days: {}, ruleAcks: {}, ledger: [], exceptions: {} },
    });
  normaliseLearner(record);
  return record;
}
export function normaliseLearner(record) {
  record.data ||= {};
  for (const key of ["days", "ruleAcks", "exceptions"]) record.data[key] ||= {};
  record.data.ledger ||= [];
  return record;
}
export async function saveLearner(ctx, record) {
  record.markModified("data");
  await record.save({ session: ctx.session });
}
export async function attempt(ctx, id, own = false) {
  if(own&&ctx.cachedAttempts) {
    const saved=ctx.cachedAttempts.find(a=>a._id===id);
    if(!saved)fail("Attempt not found.",404);
    return saved;
  }
  const record = await models.WeekOneAttempt.findOne({
    _id: id,
    cohortId: ctx.cohortId,
    ...(own ? { userId: ctx.user._id } : {}),
  }).session(ctx.session);
  if (!record) fail("Attempt not found.", 404);
  return record;
}
export async function saveAttempt(ctx, record) {
  record.version++;
  record.markModified("data");
  await record.save({ session: ctx.session });
}
export async function event(ctx, kind, details) {
  const id = randomUUID();
  await models.WeekOneEvent.create(
    [
      {
        _id: id,
        cohortId: ctx.cohortId,
        actorId: ctx.user._id,
        kind,
        createdAt: ctx.now,
        details,
      },
    ],
    { session: ctx.session },
  );
  return id;
}
export const reason = (body) =>
  requiredText(body.reason, "Reason and supporting evidence", 10, 4000);
export async function runProgram(user, action, body, now, handler) {
  await connect();
  const cohortId = cohortOf(user);
  const draftWrite=user.role==="GAMER"&&action==="attempt-save";
  if(!draftWrite) {
    await ensureWeekOne(cohortId);
    await models.WeekOneProgram.updateOne(
    { _id: cohortId },
    { $setOnInsert: { version: 0, data: blankProgram() } },
    { upsert: true },
    );
  }
  return transaction(async (session) => {
    // Drafts never change releases, results or programme settings. Their own
    // attempt/version write provides concurrency protection without a cohort lock.
    const release = draftWrite ? await models.WeekOneRelease.findById(cohortId).session(session) : await lockWeekOne(cohortId, session);
    const program =
      await models.WeekOneProgram.findById(cohortId).session(session);
    if(!release||!program)fail("Start a released mission before saving your work.",409);
    if (body.version !== undefined && body.version !== program.version)
      fail("Week 1 data changed. Refresh before saving.", 409);
    const ctx = {
      user,
      action,
      body,
      cohortId,
      now,
      at: now.toISOString(),
      session,
      release,
      program,
      p: program.data,
      changedResults: false,
    };
    if (scheduledAuthority(ctx.p, release) && staff.includes(user.role))
      ctx.user = await currentProgrammeStaff(ctx, user._id, user.role);
    const known={};
    if(user.role==="GAMER"&&completionBased(ctx.p)&&["attempt-save","attempt-submit"].includes(action)) {
      ctx.cachedAttempts=await models.WeekOneAttempt.find({cohortId,userId:user._id}).session(session);
      ctx.cachedLevels=await models.WeekOneLevel.find({cohortId,userId:user._id}).session(session);
      known.attempts=ctx.cachedAttempts;known.levels=ctx.cachedLevels;
    }
    ctx.playerLevels = await playerFlightProgress(
      user,
      release,
      ctx.p,
      session,
      known,
    );
    const result = await handler(ctx);
    if(draftWrite)return {success:true,...(result||{})};
    if (["attempt-submit", "QUIZ_EXPIRY", "level-result"].includes(action)&&!(action==="attempt-submit"&&ctx.checkFlightClosure===false))
      await closeCompletedFlightLevels(cohortId, release, ctx.p, session, now);
    if (ctx.changedResults) ctx.p.signoff = null;
    program.version++;
    program.markModified("data");
    release.markModified("days");
    await program.save({ session });
    await release.save({ session });
    return { success: true, ...(result || {}) };
  });
}
