"use client";
import { parseGlobalCCPath } from "./global-cc-path.js";
import { publishSessionEnd } from "./session-privacy.js";
import {
  parseCollegePortalPath,
  collegePortalHref,
} from "./college-portal-path.js";
export function currentCollegePortalHref(href) {
  const portal =
    typeof window !== "undefined"
      ? parseCollegePortalPath(window.location?.pathname)
      : null;
  return collegePortalHref(
    href,
    portal ? { slug: portal.slug, pathBased: true } : null,
  );
}
let activeCollege = null;
const currentWorkspace = () => {
  const path = typeof window !== "undefined" ? window.location?.pathname : null;
  return typeof path === "string" ? parseGlobalCCPath(path) : null;
};
export function setActiveCollege(id) {
  activeCollege = id || null;
}
export const getActiveCollege = () => activeCollege;
export const collegeStorageKey = (key) => {
  const workspace = currentWorkspace();
  return workspace
    ? `college:${workspace.collegeId}:cohort:${workspace.cohortId}:${key}`
    : activeCollege
      ? `college:${activeCollege}:${key}`
      : key;
};
export default function collegeFetch(input, init = {}) {
  const path = typeof input === "string" ? input : input?.url;
  const workspace = currentWorkspace();
  if (
    workspace &&
    typeof input === "string" &&
    path.startsWith("/api/") &&
    !path.startsWith("/api/platform/") &&
    !path.startsWith("/api/cc-workspace/")
  ) {
    const headers = new Headers(init.headers);
    headers.set("x-codewild-college", workspace.collegeId);
    return observeSession(
      globalThis.fetch(
        `/api/cc-workspace/${encodeURIComponent(workspace.collegeId)}/${encodeURIComponent(workspace.cohortId)}/${path.slice(5)}`,
        { ...init, headers },
      ),
      path,
      init,
    );
  }
  if (activeCollege && typeof path === "string" && path.startsWith("/api/")) {
    const headers = new Headers(init.headers);
    headers.set("x-codewild-college", activeCollege);
    return observeSession(
      globalThis.fetch(
        typeof input === "string" ? currentCollegePortalHref(input) : input,
        { ...init, headers },
      ),
      path,
      init,
    );
  }
  return observeSession(
    globalThis.fetch(
      typeof input === "string" && path.startsWith("/api/")
        ? currentCollegePortalHref(input)
        : input,
      init,
    ),
    path,
    init,
  );
}
function observeSession(promise, path, init) {
  return promise.then((response) => {
    if (
      response.ok &&
      init.method?.toUpperCase() === "POST" &&
      typeof path === "string" &&
      path.split("?")[0] === "/api/auth/logout"
    )
      publishSessionEnd();
    return response;
  });
}
