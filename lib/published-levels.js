import { models } from "./db.js";
import { cohortFilter } from "./access-scope.js";
import { projectLevels } from "./project-catalog.js";
import { fullStackLevel } from "./full-stack-levels.js";
import { levelsForTeam } from "./level-definitions.js";

// Only source-controlled defaults are shared. Published tenant definitions are
// read below on every call; historical attempt snapshots keep their own values.
function freezeDefinition(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDefinition(child);
    Object.freeze(value);
  }
  return value;
}
const builtinLevels = projectLevels.map((level) =>
  freezeDefinition(fullStackLevel(structuredClone(level))),
);

export async function publishedLevels(
  session = null,
  teamId,
  cohortId = "alpha",
) {
  if (teamId) {
    const t = await models.Team.findById(teamId).session(session).lean();
    if (t) cohortId = t.cohortId || "alpha";
  }
  const records = await models.ProjectLevel.find({
    ...cohortFilter({ cohortId }),
    published: { $exists: true },
  })
    .session(session)
    .lean();
  const merged = new Map(
    builtinLevels.map((level) => [level._id, level]),
  );
  for (const record of records)
    if (record.published) merged.set(record._id, record.published);
  const levels = [...merged.values()].sort((a, b) => a.number - b.number);
  return teamId ? levelsForTeam(levels, teamId) : levels;
}
