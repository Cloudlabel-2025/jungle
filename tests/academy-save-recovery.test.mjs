import test from "node:test";
import assert from "node:assert/strict";
import { academyApi } from "../lib/academy-client.js";
import { academyRequestError } from "../lib/academy-request-error.js";

const body = {
  action: "SAVE_REPAIR", teamId: "crew", workId: "inherited", version: 4,
  files: { "public/task.js": "my draft" },
  evidence: { explanation: "My learning explanation" },
};
const current = (version = 4, files = body.files) => ({
  _id: body.workId, version, canWork: true, state: "WORKING",
  puzzle: { files }, evidence: body.evidence,
});
const unavailable = () => {
  const failure = academyRequestError({ name: "MongoNetworkTimeoutError" });
  return Response.json(failure.body, { status: failure.status });
};

test("a temporary storage failure reconciles a transferred draft before retrying its unchanged version once", async () => {
  const calls = [];
  const work = current(5);
  const result = await academyApi("", body, { fetch: async (url, options) => {
    calls.push({ url, method: options.method || "GET", body: options.body });
    if (calls.length === 1) return unavailable();
    if (calls.length === 2) return Response.json({ works: [current()] });
    return Response.json({ work });
  } });
  assert.equal(result.work.version, 5);
  assert.deepEqual(calls.map((c) => c.method), ["POST", "GET", "POST"]);
  assert.match(calls[1].url, /\?teamId=crew$/);
  assert.equal(calls[0].body, calls[2].body);
});

test("a save already committed before a storage error is acknowledged without another mutation", async () => {
  let calls = 0;
  const result = await academyApi("", body, { fetch: async () =>
    ++calls === 1 ? unavailable() : Response.json({ works: [current(5)] }),
  });
  assert.equal(result.recovered, true);
  assert.equal(calls, 2);
});

test("recovery never overwrites another revision or a changed learning explanation", async () => {
  for (const work of [
    current(5, { "public/task.js": "newer code from another device" }),
    { ...current(5), evidence: { explanation: "newer explanation" } },
  ]) {
    let calls = 0;
    await assert.rejects(academyApi("", body, { fetch: async () =>
      ++calls === 1 ? unavailable() : Response.json({ works: [work] }),
    }), (error) => error.status === 409);
    assert.equal(calls, 2);
  }
});

test("persistent outages are bounded and uncertain submissions never repeat automatically", async () => {
  let calls = 0;
  await assert.rejects(academyApi("", body, { fetch: async () => {
    calls++;
    return calls === 2 ? Response.json({ works: [current()] }) : unavailable();
  } }), (error) => error.code === "ACADEMY_STORAGE_UNAVAILABLE");
  assert.equal(calls, 3);
  for (const action of ["SUBMIT", "RETRY_LEVEL", "CANCEL_RETRY", "RUN_REPAIR"]) {
    calls = 0;
    await assert.rejects(academyApi("", { ...body, action }, {
      fetch: async () => { calls++; return unavailable(); },
    }));
    assert.equal(calls, 1);
  }
});

test("storage diagnostics are specific without leaking server details; validation and unknown failures are preserved", () => {
  const failure = academyRequestError({ name: "MongoNetworkTimeoutError", message: "secret database address" });
  assert.equal(failure.status, 503);
  assert.match(failure.body.error, /College storage.*device draft is retained/);
  assert.doesNotMatch(JSON.stringify(failure), /secret database address/);
  assert.deepEqual(academyRequestError({ status: 409, message: "This work changed." }), {
    status: 409, body: { error: "This work changed." },
  });
  assert.equal(academyRequestError(Error("unexpected bug")).body.code, undefined);
});
