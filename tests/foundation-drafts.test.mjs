import test from "node:test";
import assert from "node:assert/strict";
import {
  draftIdentity,
  readFoundationDraft,
  writeFoundationDraft,
} from "../lib/foundation-drafts.js";

test("local drafts isolate players, colleges, levels, retries and devices; reset is ordered after older writes", async () => {
  const original = globalThis.localStorage,
    deviceA = new Map(),
    deviceB = new Map();
  const use = (map) => {
    globalThis.localStorage = {
      getItem: (key) => map.get(key) || null,
      setItem: (key, value) => map.set(key, value),
    };
  };
  try {
    const identity = {
      scope: "CHC",
      playerId: "abinesh",
      version: "v3",
      workId: "level1-task1",
    };
    const a = draftIdentity(identity),
      b = draftIdentity({ ...identity, playerId: "stephen" });
    assert.notEqual(a, b);
    assert.notEqual(a, draftIdentity({ ...identity, scope: "other" }));
    assert.notEqual(
      a,
      draftIdentity({ ...identity, workId: "level1-task1:retry1" }),
    );
    use(deviceA);
    const old = writeFoundationDraft(a, { files: { code: "edited" } }),
      reset = writeFoundationDraft(a, { files: { code: "starter" } });
    await Promise.all([old, reset]);
    await writeFoundationDraft(b, { files: { code: "stephen" } });
    assert.equal((await readFoundationDraft(a)).files.code, "starter");
    assert.equal((await readFoundationDraft(b)).files.code, "stephen");
    use(deviceB);
    assert.equal(
      await readFoundationDraft(a),
      null,
      "A second device does not acquire the first device's edits",
    );
    await writeFoundationDraft(a, { files: { code: "device B" } });
    use(deviceA);
    assert.equal((await readFoundationDraft(a)).files.code, "starter");
    globalThis.localStorage = {
      setItem() {
        throw Error("quota");
      },
    };
    await assert.rejects(
      writeFoundationDraft(a, { files: { code: "must not claim success" } }),
      /quota/,
    );
  } finally {
    globalThis.localStorage = original;
  }
});
