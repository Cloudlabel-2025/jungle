// Stable checkpoint IDs own shared entry files, regardless of roster size or handoff.
export const projectFileAccessVersion = "assigned-files-v2";
const sharedFiles = {
  "onboarding-5": ["index.html", "src/main.jsx", "src/App.jsx"],
  "onboarding-20": ["server/repository/memory.js"],
  "onboarding-22": ["server/app.js", "server/index.js"],
  "onboarding-25": ["package.json", "vite.config.js", "README.md"],
};

export function alumniFileRules(task) {
  const key=task.id.replace(/-\d+$/, "");
  const additional=task.level > 3 ? {
    4:[`src/modules/${key}/index.jsx`],
    19:["server/repository/memory.js", "server/repository/accounts.js"],
    20:[`server/modules/${key}/app.js`, "server/app.js"],
    23:["src/App.jsx"],
    24:[`docs/${key}-release.md`, "package.json", "vite.config.js", "README.md"],
  }[task.slot*5+task.taskIndex] || [] : [];
  if(task.level>=9 && task.slot===4 && task.taskIndex===4)additional.push('.github/workflows/checks.yml');
  return {
    files: [...task.artifacts, ...(sharedFiles[task.id] || []), ...additional],
    prefixes: [`src/support/${task.id}/`, `server/support/${task.id}/`],
    testPrefixes: [`tests/${task.id}.`, `mongo-tests/${task.id}.`],
  };
}

export function projectFileGrant(access, path) {
  if (typeof path !== "string" || path.split("/").some(p => !p || p === "." || p === "..")) return null;
  return access?.grants?.filter(g =>
    g.files.includes(path) || g.prefixes.some(prefix => path.startsWith(prefix)) ||
    g.testPrefixes.some(prefix => path.startsWith(prefix) && path.endsWith(".test.js")),
  ).sort((a,b)=>Number(b.level===access.activeLevel)-Number(a.level===access.activeLevel) || (b.level || 3)-(a.level || 3))[0] || null;
}

export function projectFilePresentation(access,path,level,userId) {
  const grant=projectFileGrant(access,path), catalog=access?.catalog?.[path];
  const fileLevel=grant?.level || catalog?.level;
  const outside=Boolean(access?.restricted && fileLevel !== level);
  return {ownerName:grant?.ownerName || (fileLevel > level ? "Assigned when level opens" : "Course file"),
    level:fileLevel, taskNumber:grant?.taskNumber || catalog?.taskNumber, mine:grant?.userId===userId, outside,
    state:outside ? !fileLevel?"Shared course file · Read only":fileLevel>level?"Future level · Read only":"Previous level · Read only" : grant?.writable?"Your file":grant?.state==="WORKING"?"Teammate file · Read only":grant?.state?`${grant.state === "ACCEPTED" ? "Completed" : "Submitted"} · Read only`:"Read only"};
}

export function canEditProjectFile(access, path) {
  return access?.restricted === false || Boolean(projectFileGrant(access, path)?.writable);
}

export function changedProjectPaths(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(path => before[path] !== after[path]);
}

export function blockedProjectPaths(access, before, after) {
  return changedProjectPaths(before, after).filter(path => !canEditProjectFile(access, path));
}

// Keep unauthorized local edits out of the shared tree, without destroying the
// separately retained/downloadable recovery draft.
export function permittedProjectDraft(access, saved, draft) {
  const result = { ...saved };
  for (const path of changedProjectPaths(saved, draft)) {
    if (!canEditProjectFile(access, path)) continue;
    if (Object.hasOwn(draft, path)) result[path] = draft[path];
    else delete result[path];
  }
  return result;
}
