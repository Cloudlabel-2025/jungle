import { models } from "./db.js";

// Call only with works already scoped to the authorised team and cohort.
// Former players retain credit without becoming active roster members.
export async function formerAcademyContributors(works, activeIds) {
  const accepted = works.filter(
    (w) =>
      !w.archivedAt &&
      !w.retryAttempt &&
      w.core &&
      w.state === "ACCEPTED" &&
      !activeIds.includes(w.userId),
  );
  if (!accepted.length) return [];
  const users = await models.User.find({
    _id: { $in: [...new Set(accepted.map((w) => w.userId))] },
    role: "GAMER",
  })
    .select("_id name teamMembershipStatus")
    .lean();
  const groups = new Map();
  for (const work of accepted) {
    const user = users.find((p) => p._id === work.userId);
    if (!user) continue;
    const key = `${work.teamId}:${work.level}:${work.userId}`;
    const row = groups.get(key) || {
      id: work.userId,
      name: user.name,
      teamId: work.teamId,
      level: work.level,
      completed: 0,
      discontinued: user.teamMembershipStatus === "DISCONTINUED",
    };
    row.completed++;
    groups.set(key, row);
  }
  return [...groups.values()].sort(
    (a, b) => a.level - b.level || a.name.localeCompare(b.name),
  );
}
