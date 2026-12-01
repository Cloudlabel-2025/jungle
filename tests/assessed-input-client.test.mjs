import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";

test("input reporting batches only action counts, explains once and tolerates offline reporting", async () => {
  const built = await build({
    entryPoints: ["components/useAcademyInputSignals.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
  });
  const saved = Object.fromEntries(
    ["window", "sessionStorage", "fetch", "setInterval", "clearInterval"].map(
      (key) => [key, globalThis[key]],
    ),
  );
  const effects = [],
    requests = [],
    store = new Map();
  let flush,
    cleanup,
    explanations = 0,
    offline = false;
  const refs = [];
  const react = {
    useRef(value) {
      const ref = { current: value };
      refs.push(ref);
      return ref;
    },
    useEffect(effect) {
      effects.push(effect);
    },
  };
  const mod = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", built.outputFiles[0].text)(
    (id) => (id === "react" ? react : require(id)),
    mod,
    mod.exports,
  );
  try {
    globalThis.window = new EventTarget();
    globalThis.sessionStorage = {
      getItem: (key) => store.get(key),
      setItem: (key, value) => store.set(key, value),
    };
    globalThis.setInterval = (fn) => {
      flush = fn;
      return 1;
    };
    globalThis.clearInterval = () => {};
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      if (offline) throw Error("offline");
      return { ok: true };
    };
    const report = mod.exports.default(
      { _id: "own-task", userId: "own-player" },
      true,
      () => explanations++,
    );
    cleanup = effects[0]();
    report("PASTE_BLOCKED");
    report("COPY_BLOCKED");
    report("not-a-signal");
    assert.equal(explanations, 1);
    assert.equal(requests.length, 0);
    await flush();
    assert.equal(requests.length, 1);
    assert.deepEqual(JSON.parse(requests[0].options.body), {
      workId: "own-task",
      counts: { PASTE_BLOCKED: 1, COPY_BLOCKED: 1 },
    });
    assert.equal(
      requests[0].options.headers["Content-Type"],
      "application/json",
    );
    offline = true;
    report("LARGE_EDIT");
    await flush();
    offline = false;
    await flush();
    assert.deepEqual(JSON.parse(requests.at(-1).options.body).counts, {
      LARGE_EDIT: 1,
    });
    assert.equal(explanations, 1);
  } finally {
    cleanup?.();
    for (const [key, value] of Object.entries(saved))
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
  }
});
