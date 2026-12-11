// Memory only, owned by the mounted workspace. Nothing is persisted offline.
export function stateRequestHeaders(catalogue) {
  return { "x-vow-state-transport": "project-levels-v1",
    ...(catalogue ? { "x-vow-project-levels": catalogue.version } : {}) };
}
export function decodeStateResponse(frame, catalogue) {
  const { stateTransport: transport, ...state } = frame;
  if (!transport) return { state: frame, catalogue: null };
  if (transport.version !== "project-levels-v1") throw Error("Unsupported workspace response. Refresh to continue.");
  if (transport.projectLevelsOmitted && (!catalogue || catalogue.version !== transport.projectLevelsVersion))
    throw Object.assign(Error("Workspace definitions need a fresh read."), { code: "STATE_DEFINITIONS_MISSING" });
  const levels = transport.projectLevelsOmitted ? structuredClone(catalogue.levels) : frame.projectLevels;
  if (!Array.isArray(levels)) throw Error("Workspace definitions are unavailable.");
  return { state: { ...state, projectLevels: levels }, catalogue: transport.projectLevelsOmitted ? catalogue : { version: transport.projectLevelsVersion, levels: structuredClone(levels) } };
}
