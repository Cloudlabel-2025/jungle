"use client";
import { collegeStorageKey } from "./college-fetch.js";
import { draftIdentity, discardFoundationDraft } from "./foundation-drafts.js";
const paused = new Set();
export const retryDiscardKey = (id) =>
  collegeStorageKey(`academy-retry-discarded:${id}`);
export function retryWorkBlocked(id) {
  if (paused.has(id)) return true;
  try {
    return Boolean(localStorage.getItem(retryDiscardKey(id)));
  } catch {
    return false;
  }
}
export function pauseRetryWorks(ids, blocked = true) {
  for (const id of ids) {
    if (blocked) paused.add(id);
    else paused.delete(id);
  }
  window.dispatchEvent(
    new CustomEvent("vow:retry-state", { detail: { workIds: ids } }),
  );
}
export async function discardRetryDrafts(works, playerId) {
  pauseRetryWorks(works.map((w) => w._id));
  for (const work of works) {
    try {
      localStorage.setItem(retryDiscardKey(work._id), "true");
    } catch {}
    for (const prefix of [
      "academy-foundation",
      "academy-repair",
      "academy-investigation",
      "academy-proof",
    ]) {
      const key = collegeStorageKey(`${prefix}:${work._id}`);
      try {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
      } catch {}
    }
    await discardFoundationDraft(
      draftIdentity({
        scope: collegeStorageKey("foundation"),
        playerId,
        version: work.assignmentVersion,
        workId: work._id,
      }),
    );
  }
}
