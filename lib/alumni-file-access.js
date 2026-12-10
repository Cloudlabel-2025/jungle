import { alumniBrief, alumniAllCheckpoints } from "./alumni-curriculum.js";
import { alumniFileRules, blockedProjectPaths } from "./alumni-file-rules.js";
import { alumniModules } from "./alumni-modules.js";
import { projectTaskPosition } from "./academy-workspace.js";

export function alumniProjectFileAccess(works, members, actor, unlockedLevels, selectedLevel) {
  const latest = new Map();
  for (const work of works) {
    if (work.archivedAt || work.kind !== "BUILD" || !alumniBrief(work)) continue;
    const key = `${work.level}:${work.assignmentId}`;
    const previous = latest.get(key);
    if (!previous || (work.retryAttempt || 0) > (previous.retryAttempt || 0)) latest.set(key, work);
  }
  const activeLevel=selectedLevel === undefined ? Math.max(...[...latest.values()].map(w=>w.level)) : selectedLevel;
  return {
    restricted: true,
    activeLevel,
    catalog:Object.fromEntries([
      ...alumniAllCheckpoints.flatMap(task=>[...alumniFileRules(task).files,`course/requirements/${task.id}.md`].map(path=>[path,{level:task.level,taskNumber:task.taskIndex+1,assignmentId:task.id}])),
      ...alumniModules.flatMap(m=>[[`course-tests/${m.key}.test.js`,{level:m.level}],[`course-tests/${m.key}.mongo.test.js`,{level:m.level}]]),
    ]),
    grants: [...latest.values()].map(work => {
      const owner = members.find(member => member._id === work.userId);
      return {
        ...alumniFileRules(alumniBrief(work)),
        ...projectTaskPosition(work, [...latest.values()]),
        workId: work._id, level:work.level, assignmentId: work.assignmentId, userId: work.userId,
        ownerName: owner?.name || "Former teammate", state: work.state,
        writable: actor.role === "GAMER" && Boolean(owner) && work.userId === actor._id &&
          !work.membershipPaused && work.state === "WORKING" && work.level === activeLevel && unlockedLevels.includes(work.level),
      };
    }),
  };
}

export function assertAlumniProjectSave(access, before, after) {
  const blocked = blockedProjectPaths(access, before, after);
  if (blocked.length) throw Object.assign(
    Error(`Read-only files cannot be changed: ${blocked.join(", ")}. Edit only files assigned to your working tasks. No changes were saved.`),
    { status: 403 },
  );
}
