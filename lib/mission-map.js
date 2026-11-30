export const MAP_SPACING = 440;
export const MAP_MAX_X = 55000;
export const defaultMapPoint = (index, level) =>
  level?.kind === "ACADEMY"
    ? {
        x: 340 + index * 1080,
        y: [65, 12, 86][index % 3],
      }
    : {
        x: 180 + index * MAP_SPACING,
        y: [58, 28, 62, 32, 58][index % 5],
      };
// Project authored markers into consecutive player order without rewriting the layout.
export function consecutiveMapPositions(levels, positions = {}) {
  const academy = levels
    .filter((level) => level.kind === "ACADEMY")
    .sort((a, b) => a.number - b.number);
  const points = academy.map(
    (level, index) => positions[level._id] || defaultMapPoint(index, level),
  );
  const xs = points.map((point) => point.x).sort((a, b) => a - b);
  const result = { ...positions };
  let previous = -MAP_SPACING;
  academy.forEach((level, index) => {
    const x = Math.max(xs[index], previous + MAP_SPACING);
    result[level._id] = { x, y: points[index].y };
    previous = x;
  });
  return result;
}
export function missionMapPoint(level, positions, index, height) {
  const point = positions?.[level._id] || defaultMapPoint(index, level);
  return {
    x: point.x,
    y: 220 + ((Math.max(height, 400) - 360) * point.y) / 100,
    labelPlacement: point.y > 45 ? "above" : "below",
  };
}
export function missionMapWidth(levels, positions = {}) {
  return Math.max(
    1320,
    ...levels.map(
      (level, i) => (positions[level._id] || defaultMapPoint(i, level)).x + 180,
    ),
  );
}
export function validateMapPositions(input, allowedIds) {
  const fail = (message) => {
    throw Object.assign(new Error(message), { status: 400 });
  };
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).length > 115
  )
    fail("Provide positions for at most 115 map levels.");
  const entries = Object.entries(input).map(([id, point]) => {
    if (!allowedIds.includes(id))
      fail("A map level is unavailable in this cohort.");
    if (
      !point ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y) ||
      point.x < 100 ||
      point.x > MAP_MAX_X ||
      point.y < 0 ||
      point.y > 100
    )
      fail("Map positions must stay inside the playable map.");
    return [id, { x: Math.round(point.x), y: Math.round(point.y * 10) / 10 }];
  });
  return Object.fromEntries(entries);
}
