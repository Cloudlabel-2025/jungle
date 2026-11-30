import { alumniLevels } from "./alumni-map.js";
import { levelsForTeam } from "./level-definitions.js";
import { academyMapLevels } from "./academy-map.js";

// One catalogue for the player map, setup preview and team progression.
// Practice projects keep their own records; only map missions belong here.
export function playerMapLevels(
  data,
  { teamId, includeDrafts = false, track = "academy" } = {},
) {
  const core =
    track === "academy"
      ? (data.academyMap?.length ? data.academyMap : academyMapLevels()).map(
          (level) => ({ ...level, kind: "ACADEMY" }),
        )
      : alumniLevels.map((level) => ({
          ...data.alumniMap?.find((saved) => saved._id === level._id),
          ...level,
          kind: "SPRINT",
        }));
  // Existing custom missions retain their own trail, saved positions and numbering.
  if (track === "academy") return core;
  const missions = new Map(
    (data.projectLevels || [])
      .filter((level) => level.mapMission)
      .map((level) => [level._id, level]),
  );
  if (includeDrafts)
    for (const record of data.levelDrafts || []) {
      const level = record.published || record.draft;
      if (level?.mapMission && !missions.has(record._id)) {
        missions.set(record._id, {
          ...level,
          _id: record._id,
          privateDraft: !record.published,
        });
      }
    }
  const custom = [...missions.values()];
  return [
    ...core,
    ...(teamId
      ? levelsForTeam(custom, teamId)
      : custom.sort((a, b) => a.number - b.number)
    ).map((level) => ({ ...level, kind: "PROJECT" })),
  ];
}
