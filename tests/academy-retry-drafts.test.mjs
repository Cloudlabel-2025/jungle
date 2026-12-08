import test from "node:test";
import assert from "node:assert/strict";
import {
  draftIdentity,
  writeFoundationDraft,
  readFoundationDraft,
} from "../lib/foundation-drafts.js";
import {
  discardRetryDrafts,
  pauseRetryWorks,
  retryWorkBlocked,
} from "../lib/academy-retry-client.js";
import { freshAcademySnapshot } from "../lib/academy-client.js";

test("quitting clears only retry drafts and prevents delayed writes or stale snapshots from restoring them", async () => {
  const previous = {
    localStorage: globalThis.localStorage,
    sessionStorage: globalThis.sessionStorage,
    window: globalThis.window,
  };
  const storage = () => {
    const values = new Map();
    return {
      getItem: (key) => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    };
  };
  globalThis.localStorage = storage();
  globalThis.sessionStorage = storage();
  globalThis.window = {
    dispatchEvent() {},
    location: { pathname: "/gamer/ide" },
  };
  try {
    const version = "fullstack-team-v5",
      playerId = "retry-test-player",
      workId = "cancel-test-retry";
    const key = draftIdentity({
      scope: "foundation",
      playerId,
      version,
      workId,
    });
    const original = draftIdentity({
      scope: "foundation",
      playerId,
      version,
      workId: "accepted-original",
    });
    await writeFoundationDraft(original, {
      files: { "camp.js": "Accepted code" },
    });
    const oldSave = writeFoundationDraft(key, {
      files: { "camp.js": "Retry edits" },
    });
    await writeFoundationDraft(key + ":before-guided", {
      files: { "camp.js": "Earlier retry edits" },
    });
    sessionStorage.setItem(`academy-proof:${workId}`, "retry proof");
    pauseRetryWorks([workId]);
    assert.equal(retryWorkBlocked(workId), true);
    pauseRetryWorks([workId], false);
    assert.equal(
      retryWorkBlocked(workId),
      false,
      "A failed quit resumes the current retry",
    );
    await discardRetryDrafts(
      [{ _id: workId, assignmentVersion: version }],
      playerId,
    );
    await oldSave;
    await writeFoundationDraft(key, {
      files: { "camp.js": "Late stale write" },
    });
    assert.equal(await readFoundationDraft(key), null);
    assert.equal(await readFoundationDraft(key + ":before-guided"), null);
    assert.equal(
      (await readFoundationDraft(original)).files["camp.js"],
      "Accepted code",
    );
    assert.equal(sessionStorage.getItem(`academy-proof:${workId}`), null);
    assert.equal(retryWorkBlocked(workId), true);
    const current = {
        enrollmentVersion: 8,
        works: [{ _id: "accepted-original", version: 2 }],
      },
      stale = { enrollmentVersion: 7, works: [{ _id: workId, version: 1 }] };
    assert.equal(freshAcademySnapshot(current, stale), current);
  } finally {
    Object.assign(globalThis, previous);
  }
});
