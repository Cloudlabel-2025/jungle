import test from "node:test";
import assert from "node:assert/strict";
import {
  academyApi,
  acknowledgeAcademyWork,
  freshAcademySnapshot,
  refreshAfterAcademyAction,
} from "../lib/academy-client.js";
const flush = () => new Promise((resolve) => setImmediate(resolve));
test("acknowledged check/submission survives a delayed or failed project refresh without rolling back other work", async () => {
  const initial = {
    revision: "old",
    works: [
      { _id: "own", version: 0, state: "WORKING" },
      { _id: "peer", version: 3, state: "ACCEPTED" },
    ],
  };
  const checked = acknowledgeAcademyWork(initial, {
    _id: "own",
    version: 1,
    state: "WORKING",
    result: { passed: true },
  });
  const accepted = acknowledgeAcademyWork(checked, {
    _id: "own",
    version: 2,
    state: "ACCEPTED",
    result: { passed: true },
  });
  assert.equal(accepted.works[0].state, "ACCEPTED");
  assert.equal(accepted.works[1], initial.works[1]);
  assert.equal(
    freshAcademySnapshot(accepted, initial),
    accepted,
    "older refresh must not overwrite a saved submission",
  );
  assert.equal(acknowledgeAcademyWork(accepted, initial.works[0]), accepted);
  let rejectRefresh,
    update = null,
    failure = null;
  refreshAfterAcademyAction({
    load: () =>
      new Promise((resolve, reject) => {
        rejectRefresh = reject;
      }),
    isCurrent: () => true,
    onData: (value) => (update = value),
    onError: (error) => (failure = error),
  });
  await flush();
  assert.equal(update, null);
  assert.equal(failure, null);
  rejectRefresh(Error("read unavailable"));
  await flush();
  assert.match(failure.message, /read unavailable/);
  assert.equal(accepted.works[0].state, "ACCEPTED");
});
test("old team/session refresh responses are ignored", async () => {
  let resolve,
    paints = 0,
    errors = 0;
  refreshAfterAcademyAction({
    load: () => new Promise((done) => (resolve = done)),
    isCurrent: () => false,
    onData: () => paints++,
    onError: () => errors++,
  });
  await flush();
  resolve({ works: [] });
  await flush();
  assert.equal(paints, 0);
  assert.equal(errors, 0);
});
test("request timeouts release controls without automatically repeating a submission", async () => {
  let calls = 0;
  const fetch = async (_url, options) => {
    calls++;
    return new Promise((_resolve, reject) =>
      options.signal.addEventListener(
        "abort",
        () => reject(Object.assign(Error("aborted"), { name: "AbortError" })),
        { once: true },
      ),
    );
  };
  await assert.rejects(
    () => academyApi("", { action: "SUBMIT" }, { fetch, timeoutMs: 10 }),
    /timed out.*draft is retained.*may have received/i,
  );
  assert.equal(calls, 1, "an uncertain submission must never retry itself");
  const result = await academyApi(
    "",
    { action: "RUN_REPAIR" },
    {
      fetch: async () =>
        new Response(
          JSON.stringify({ work: { version: 2 }, result: { passed: true } }),
        ),
    },
  );
  assert.equal(result.result.passed, true);
});
test("server validation errors reach the task with their exact status and message", async () => {
  await assert.rejects(
    () =>
      academyApi(
        "",
        { action: "RUN_REPAIR" },
        {
          fetch: async () =>
            Response.json(
              { error: "This work changed. Refresh before saving." },
              { status: 409 },
            ),
        },
      ),
    (error) =>
      error.status === 409 &&
      error.message === "This work changed. Refresh before saving.",
  );
  await assert.rejects(
    () =>
      academyApi(
        "",
        { action: "RUN_REPAIR" },
        {
          fetch: async () =>
            new Response("<html>upstream unavailable</html>", { status: 503 }),
        },
      ),
    /unreadable response.*draft is retained/,
  );
});
