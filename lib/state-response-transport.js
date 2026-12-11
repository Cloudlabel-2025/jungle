import { createHash } from "node:crypto";

// This is bandwidth negotiation, never authorization or an HTTP cache. A fresh,
// fully scoped snapshot is computed first; no private snapshot is cached here.
export function stateResponseTransport(state, requestHeaders) {
  if (requestHeaders.get("x-vow-state-transport") !== "project-levels-v1") return state;
  const version = createHash("sha256").update(JSON.stringify([
    state.college?.id || null, state.user?._id, state.user?.role,
    state.user?.cohortId || "alpha", state.user?.authVersion || 1,
    state.projectLevels,
  ])).digest("hex");
  const omitted = requestHeaders.get("x-vow-project-levels") === version;
  const { projectLevels, ...rest } = state;
  return { ...rest, ...(!omitted ? { projectLevels } : {}),
    stateTransport: { version: "project-levels-v1", projectLevelsVersion: version, projectLevelsOmitted: omitted } };
}
