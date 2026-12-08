"use client";
import collegeFetch from "./college-fetch.js";

// A successful mutation is authoritative. A later roster read must never turn
// it into a failed save or keep Check/Submit locked while it waits.
export function acknowledgeAcademyWork(snapshot, work) {
  if (!snapshot || !work) return snapshot;
  const old = snapshot.works?.find((row) => row._id === work._id);
  if (old && old.version > work.version) return snapshot;
  return {
    ...snapshot,
    works: old
      ? snapshot.works.map((row) => (row._id === work._id ? work : row))
      : [...(snapshot.works || []), work],
  };
}
export function freshAcademySnapshot(current, next) {
  if (!current) return next;
  if(Number.isInteger(current.enrollmentVersion)&&Number.isInteger(next.enrollmentVersion)&&next.enrollmentVersion<current.enrollmentVersion)return current;
  if (
    current.works?.some((work) => {
      const incoming = next.works?.find((row) => row._id === work._id);
      return incoming && incoming.version < work.version;
    })
  )
    return current;
  return next;
}
export function refreshAfterAcademyAction({
  load,
  isCurrent,
  onData,
  onError,
}) {
  // Explicitly detached: callers return the acknowledged action immediately.
  Promise.resolve()
    .then(load)
    .then((next) => {
      if (isCurrent()) onData(next);
    })
    .catch((error) => {
      if (isCurrent()) onError(error);
    });
}
export async function academyApi(
  query = "",
  body,
  { fetch = collegeFetch, timeoutMs = body ? 30000 : 15000 } = {},
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  async function send(query, body) {
    const response = await fetch(`/api/academy${query}`, {
      cache: "no-store",
      signal: controller.signal,
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    let result;
    try {
      result = await response.json();
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw Error(
        "The server returned an unreadable response. Your device draft is retained; check your connection and try again.",
      );
    }
    if (!response.ok)
      throw Object.assign(Error(result.error || "Could not load your task."), {
        status: response.status,
        code: result.code,
      });
    return result;
  }
  try {
    try {
      return await send(query, body);
    } catch (error) {
      if (
        error.code !== "ACADEMY_STORAGE_UNAVAILABLE" ||
        body?.action !== "SAVE_REPAIR" ||
        !body.teamId ||
        !body.workId ||
        !Number.isInteger(body.version) ||
        !body.files
      )
        throw error;
      // The first save may have committed before its response was lost. Read
      // the authoritative revision before repeating this versioned draft save.
      const snapshot = await send(`?teamId=${encodeURIComponent(body.teamId)}`);
      const work = snapshot.works?.find((row) => row._id === body.workId);
      if (!work?.canWork || work.state !== "WORKING") throw error;
      if (work.version > body.version && sameAcademyDraft(work, body))
        return { work, recovered: true };
      if (work.version === body.version) return await send(query, body);
      throw Object.assign(
        Error("This work changed. Refresh before saving; your device draft is retained."),
        { status: 409 },
      );
    }
  } catch (error) {
    if (controller.signal.aborted)
      throw Error(
        body
          ? "The request timed out. Your draft is retained. Refresh the saved task status before trying again, because the server may have received it."
          : "The task refresh timed out. Your current code is retained.",
      );
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function sameAcademyDraft(work, body) {
  const saved = work.puzzle?.files;
  const paths = Object.keys(body.files);
  return (
    saved &&
    Object.keys(saved).length === paths.length &&
    paths.every((path) => saved[path] === body.files[path]) &&
    (typeof body.evidence?.explanation !== "string" ||
      (work.evidence?.explanation || "") === body.evidence.explanation.slice(0, 2000))
  );
}
