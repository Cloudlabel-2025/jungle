import test from "node:test";
import assert from "node:assert/strict";
import {
  createMessageSender,
  mergeMessages,
  messageGroups,
} from "../lib/team-message-display.js";

test("five simultaneous submit events send once; ambiguous retries reuse their key; intentional identical messages remain distinct", async () => {
  let release,
    count = 0;
  const calls = [];
  const send = createMessageSender(
    async (payload) => {
      calls.push(payload);
      await new Promise((resolve) => (release = resolve));
      return { delivered: 1 };
    },
    () => `request-${++count}`,
  );
  const payload = { message: "Team update", teamId: "one" };
  const pending = send(payload),
    repeated = await Promise.all(
      Array.from({ length: 4 }, () => send(payload)),
    );
  assert.equal(calls.length, 1);
  assert.ok(repeated.every((r) => r.ignored));
  release();
  await pending;
  const again = send(payload);
  release();
  await again;
  assert.notEqual(calls[0].requestId, calls[1].requestId);
  const retries = [];
  let fail = true;
  const retry = createMessageSender(
    async (body) => {
      retries.push(body);
      if (fail) throw Error("Network interrupted after commit");
      return { success: true };
    },
    () => `request-${++count}`,
  );
  await assert.rejects(retry(payload), /Network/);
  fail = false;
  await retry(payload);
  assert.equal(retries[0].requestId, retries[1].requestId);
  await retry({ ...payload, teamId: "two" });
  assert.notEqual(retries[1].requestId, retries[2].requestId);
  let stored;
  const cache = {
    read: () => stored,
    write: (value) => (stored = value),
    remove: () => (stored = null),
  };
  const interrupted = createMessageSender(
    async () => {
      throw Error("Interrupted");
    },
    () => "retained-request",
    cache,
  );
  await assert.rejects(interrupted(payload));
  let resumedBody;
  const reopened = createMessageSender(
    async (body) => {
      resumedBody = body;
      return { success: true };
    },
    () => "must-not-generate-a-new-key",
    cache,
  );
  await reopened(payload);
  assert.equal(resumedBody.requestId, "retained-request");
  assert.equal(stored, null);
});

test("polling and broadcasts display once; old rapid duplicate copies collapse without hiding intentional sends", () => {
  const base = {
    _id: "one",
    teamId: "a",
    senderId: "player",
    message: "Hello crew",
    createdAt: "2026-12-08T08:00:00Z",
  };
  const refreshed = { ...base, resolvedAt: "2026-12-08T08:01:00Z" };
  assert.deepEqual(mergeMessages([base], [refreshed, refreshed]), [refreshed]);
  const old = Array.from({ length: 5 }, (_, i) => ({
    ...base,
    _id: `legacy-${i}`,
    createdAt: new Date(Date.parse(base.createdAt) + i * 100).toISOString(),
  }));
  const grouped = messageGroups(old);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].legacyCopies, 5);
  assert.equal(old.length, 5, "Historical records are not deleted");
  assert.equal(
    messageGroups([
      ...old,
      { ...base, _id: "later", createdAt: "2026-12-08T08:01:00Z" },
    ]).length,
    2,
  );
  assert.equal(
    messageGroups([
      { ...base, requestId: "intentional-one" },
      { ...base, _id: "two", requestId: "intentional-two" },
    ]).length,
    2,
  );
  const broadcast = [
    { ...base, broadcastId: "broadcast", requestId: "send" },
    {
      ...base,
      _id: "second-delivery",
      teamId: "b",
      broadcastId: "broadcast",
      requestId: "send",
    },
  ];
  assert.equal(messageGroups(broadcast, true).length, 1);
  assert.deepEqual(messageGroups(broadcast, true)[0].teamIds, ["a", "b"]);
  assert.equal(messageGroups(broadcast, false).length, 2);
  assert.equal(
    messageGroups([...old, { ...base, _id: "other-author", senderId: "other" }])
      .length,
    2,
  );
});
