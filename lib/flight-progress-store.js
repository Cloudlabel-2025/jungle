import { models } from "./db.js";
import { completionBased, flightProgress } from "./flight-progression.js";

export async function playerFlightProgress(
  user,
  release,
  program,
  session = null,
  known = {},
) {
  if (!completionBased(program) || user.role !== "GAMER") return null;
  const cohortId = user.cohortId || "alpha";
  const originalQuery = "original" in known ? known.original : models.DayOneRecord.findOne({
    cohortId,
    userId: user._id,
  })
    .session(session)
    .lean();
  const attemptsQuery = known.attempts ?? models.WeekOneAttempt.find({
    cohortId,
    userId: user._id,
  })
    .session(session)
    .lean();
  const levelsQuery = known.levels ?? models.WeekOneLevel.find({ cohortId, userId: user._id }).session(session).lean();
  let original, attempts, levels;
  if (session) {
    original = await originalQuery;
    attempts = await attemptsQuery;
    levels = await levelsQuery;
  } else [original, attempts, levels] = await Promise.all([originalQuery, attemptsQuery, levelsQuery]);
  return flightProgress(release?.days || [], original?.data, attempts, levels);
}

export async function closeCompletedFlightLevels(
  cohortId,
  release,
  program,
  session,
  now,
) {
  if (!completionBased(program)) return false;
  const players = await models.User.find({
    role: "GAMER",
    active: { $ne: false },
    ...(cohortId === "alpha"
      ? { $or: [{ cohortId }, { cohortId: { $exists: false } }] }
      : { cohortId }),
  })
    .session(session)
    .select("_id")
    .lean();
  if (!players.length) return false;
  const originals = await models.DayOneRecord.find({ cohortId })
    .session(session)
    .select("userId data.levelOne.automatic.completed data.levelOne.override.completed data.levelOne.practice data.levelOne.creditedTrophies data.levelOne.history.result.completed data.submissions.id data.verification.status")
    .lean();
  const levelRows = await models.WeekOneLevel.find({ cohortId }).session(session)
    .select("userId day data.automatic.completed data.override.completed data.practice data.history.result.completed").lean();
  const missing=[];
  for(const day of release.days.filter(d=>d.day>1&&d.state!=="CLOSED")) {
    const ids=players.filter(p=>!levelRows.some(r=>r.userId===p._id&&r.day===day.day)).map(p=>p._id);
    if(ids.length)missing.push({day:day.day,userId:{$in:ids}});
  }
  // Modern levels already have a materialised result. Legacy fallback needs
  // completion metadata, not every player's entire research/submission history.
  const attempts=missing.length?await models.WeekOneAttempt.find({cohortId,$or:missing}).session(session)
    .select("userId day activityId data.activity.kind data.activity.questions data.submittedAt data.submissions.complete").lean():[];
  const quizIds=attempts.filter(a=>a.data.activity.kind==="QUIZ").map(a=>a._id);
  if(quizIds.length) {
    const quizzes=await models.WeekOneAttempt.find({_id:{$in:quizIds}}).session(session).select("data.submissions.answers").lean();
    for(const row of quizzes){const target=attempts.find(a=>a._id===row._id);target.data.submissions.forEach((s,i)=>{s.answers=row.data.submissions[i]?.answers;});}
  }
  const progress = players.map((p) =>
    flightProgress(
      release.days,
      originals.find((r) => r.userId === p._id)?.data,
      attempts.filter((a) => a.userId === p._id),
      levelRows.filter((a) => a.userId === p._id),
    ),
  );
  let changed = false;
  for (const day of release.days)
    if (
      day.state !== "CLOSED" &&
      progress.every(
        (levels) => levels[day.day - 1].ready && levels[day.day - 1].completed,
      )
    ) {
      day.state = "CLOSED";
      day.closedAt = now.toISOString();
      day.closedBy = "system:level-completion";
      changed = true;
    }
  if (changed) release.markModified("days");
  return changed;
}
