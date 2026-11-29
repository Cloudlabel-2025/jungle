import { workspaceNavigation } from "./workspace-navigation.js";
import { globalCCPath } from "./global-cc-path.js";
export const cmsCollegeNavigation = [
  ...workspaceNavigation("CENTRE_COMMAND", { includeManagement: true }),
  ["CR", "week-one-assessments", "Level results & review", "Columns3"],
  ["CP", "week-one-results", "Results & Phase 2", "FileBarChart"],
];
export function cmsHomeHref(view = "colleges", scope) {
  const query = new URLSearchParams();
  if (view !== "colleges") query.set("view", view);
  if (scope?.collegeId) query.set("college", scope.collegeId);
  if (scope?.cohortId) query.set("cohort", scope.cohortId);
  return `/platform${query.size ? `?${query}` : ""}`;
}
export function cmsSwitchHref(scope, screen = "dashboard") {
  return globalCCPath(scope.collegeId, scope.cohortId, screen);
}
