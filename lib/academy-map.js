import { helicopterPart } from "./helicopter-repair.js";
import { academyWorkStars, academyLevelResult } from "./academy-results.js";
import {
  academyLevels,
  academyVersion,
  academyFeatures,
  academyFeatureGoals,
} from "./academy-curriculum.js";
import { terrainStops } from "./map-terrain.js";
import { projectTaskPosition } from "./academy-workspace.js";
import { alumniLevels, canAdoptAlumni, alumniBrief, usesAlumni } from "./alumni-curriculum.js";
import { foundationLevels, teamFoundationVersion, foundationTaskPosition } from "./academy-foundation.js";

export function academyMapLevels(levels = foundationLevels(academyLevels)) {
  return levels.map((level, index) => ({
    id: level.id,
    number: level.number,
    name: level.name,
    skills: level.skills,
    criteria: level.criteria,
    tasksPerPlayer: level.tasksPerPlayer,
    tasksPerTeam: level.tasksPerTeam,
    released: level.released,
    _id: level.id,
    kind: "ACADEMY",
    helicopterPart: helicopterPart(level.number),
    subtitle: level.skills,
    goal: level.mission,
    mapAnchor: terrainStops[index % terrainStops.length],
    hazardKey: [
      "thorns",
      "insects",
      "vines",
      "mud",
      "poison",
      "bridge",
      "valley-3",
      "rockfall",
      "animal",
      "animal",
    ][index % 10],
    curriculumVersion: level.version || academyVersion,
  }));
}
// Map projections deliberately exclude code, repair answers and assessment evidence.
export function buildAcademyMap(user, enrollment, works = []) {
  works=works.filter(work=>!work.archivedAt);
  const levels = academyMapLevels(
    usesAlumni(enrollment) ? alumniLevels(enrollment.definition.levels) : enrollment?.curriculumVersion === teamFoundationVersion
      ? (canAdoptAlumni(enrollment, works) ? alumniLevels(foundationLevels(enrollment.definition.levels, teamFoundationVersion)) : foundationLevels(enrollment.definition.levels, teamFoundationVersion))
      : enrollment?.definition?.levels || alumniLevels(foundationLevels(academyLevels, teamFoundationVersion)),
  );
  const cleared = (number) => {
    return academyLevelResult(works, number).complete;
  };
  return levels.map((level) => {
    const rows = works.filter((w) => w.level === level.number && w.core),
      unlocked = level.released !== false && (level.number === 1 || cleared(level.number - 1));
    const state = cleared(level.number)
      ? "CLEARED"
      : !unlocked
        ? "LOCKED"
        : rows.length
          ? rows.some((w) => w.state === "WORKING")
            ? "ACTIVE"
            : "REVIEW"
          : "AVAILABLE";
    return {
      ...level,
      ...academyLevelResult(works, level.number),
      teamId: user.teamId || enrollment?.teamId,
      state,
      helicopterPart: { ...level.helicopterPart, earned: state === "CLEARED" },
      canOpen: unlocked,
      statusLabel: {
        CLEARED: `${level.helicopterPart.name} recovered`,
        LOCKED: level.released === false ? "Planned module · requirements coming next" : `Complete level ${level.number - 1} first`,
        ACTIVE: "Mission in progress",
        REVIEW: "Awaiting CC/MC approval",
        AVAILABLE: "Ready to play",
      }[state],
      acceptedTasks: rows.filter((w) => w.state === "ACCEPTED").length,
      tasks: rows.map((w) => ({
        _id: w._id,
        title:
          level.number <= 2 ? `${w.taskIndex === undefined ? "Repair" : "Investigation"} ${foundationTaskPosition(w, works).taskNumber}` : alumniBrief(w)?.title || academyFeatures[w.slot],
        ...(w.kind === "FOUNDATION" ? foundationTaskPosition(w, works) : projectTaskPosition(w, works)),
        objective:
          level.number <= 2
            ? level.goal
            : alumniBrief(w)?.goal || `${level.goal} ${academyFeatureGoals[w.slot]}`,
        stars: academyWorkStars(w),
        userId: w.userId,
        mine: w.userId === user._id,
        state:
          w.state === "ACCEPTED"
            ? "Accepted"
            : w.state === "REVIEW"
              ? "In Review"
              : "Working",
      })),
      acceptance: level.criteria.map((text, i) => ({
        id: `academy-${level.number}-${i}`,
        text,
      })),
      dueAt: null,
    };
  });
}
export function defaultPhaseTwoTrail(data) {
  const started = (data.academyMap || []).some((l) =>
    ["ACTIVE", "REVIEW", "CLEARED"].includes(l.state),
  );
  const existing =
    (data.alumniMap || []).some((l) => l.sprintId && l.state !== "CLEARED") ||
    (data.projectAttempts || []).some((a) =>
      ["ACTIVE", "REVIEW"].includes(a.status),
    );
  return !started && existing ? "legacy" : "academy";
}
