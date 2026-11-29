export const globalCollegeHeader = "x-vow-cc-college";
export const globalCohortHeader = "x-vow-cc-cohort";
const valid = (value) =>
  typeof value === "string" && /^[a-zA-Z0-9_:-]{1,100}$/.test(value);
export function globalCCPath(collegeId, cohortId, screen = "dashboard") {
  if (!valid(collegeId) || !valid(cohortId))
    throw Error("Invalid college workspace.");
  return `/platform/colleges/${encodeURIComponent(collegeId)}/workspace/${encodeURIComponent(cohortId)}/${screen}`;
}
export function parseGlobalCCPath(path) {
  const page = path.match(
    /^\/platform\/colleges\/([^/]+)\/workspace\/([^/]+)(?:\/(.*))?$/,
  );
  const api = path.match(/^\/api\/cc-workspace\/([^/]+)\/([^/]+)\/(.+)$/);
  const match = page || api;
  if (!match) return null;
  let collegeId, cohortId;
  try {
    collegeId = decodeURIComponent(match[1]);
    cohortId = decodeURIComponent(match[2]);
  } catch {
    return null;
  }
  const rest = match[3] || "dashboard";
  if (
    !valid(collegeId) ||
    !valid(cohortId) ||
    !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_:-]+)*$/.test(rest)
  )
    return null;
  return {
    collegeId,
    cohortId,
    api: Boolean(api),
    target: api ? `/api/${rest}` : `/centre-command/${rest}`,
  };
}
export function scopedWorkspaceHref(href, context) {
  if (!context) return href;
  if(typeof href==="string"&&href.startsWith("/api/")&&!href.startsWith("/api/platform/"))return `/api/cc-workspace/${encodeURIComponent(context.collegeId)}/${encodeURIComponent(context.cohortId)}/${href.slice(5)}`;
  if (typeof href === "string" && href.startsWith("/centre-command/"))
    return globalCCPath(context.collegeId, context.cohortId, href.slice(16));
  if (href && typeof href === "object" && typeof href.pathname === "string")
    return { ...href, pathname: scopedWorkspaceHref(href.pathname, context) };
  return href;
}
