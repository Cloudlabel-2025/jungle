import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  foundationPrerequisite,
  foundationTaskPosition,
  teamFoundationVersion,
} from "../lib/academy-foundation.js";
import { models, connect } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { academyAction, academySnapshot } from "../lib/academy.js";
import { teamMembershipChange } from "../lib/team-membership.js";
import { monitorRoster } from "../lib/player-monitor.js";

test("transferred tasks follow the recipient's five tasks without waiting on another recipient", () => {
  const own = Array.from({ length: 5 }, (_, i) => ({
    _id: `own-${i}`,
    enrollmentId: "crew",
    userId: "recipient",
    originalUserId: "recipient",
    kind: "FOUNDATION",
    assignmentVersion: teamFoundationVersion,
    level: 1,
    slot: 0,
    taskIndex: i,
    state: "ACCEPTED",
    core: true,
  }));
  const inherited = (id, index, userId = "recipient") => ({
    ...own[0],
    _id: id,
    originalUserId: "departed",
    userId,
    slot: 3,
    taskIndex: index,
    state: "WORKING",
    ownershipHistory: [{ at: "2026-12-03T08:00:00Z" }],
  });
  const first = inherited("first", 2),
    second = inherited("second", 4);
  const rows = [
    ...own,
    inherited("other-recipient", 1, "someone-else"),
    first,
    second,
  ];
  assert.deepEqual(foundationTaskPosition(first, rows), {
    taskNumber: 6,
    taskCount: 7,
  });
  assert.deepEqual(foundationTaskPosition(second, rows), {
    taskNumber: 7,
    taskCount: 7,
  });
  assert.equal(foundationPrerequisite(first, rows), true);
  assert.equal(foundationPrerequisite(second, rows), false);
  rows.find((w) => w._id === "first").state = "ACCEPTED";
  assert.equal(foundationPrerequisite(second, rows), true);
  own[4].state = "REVIEW";
  assert.equal(
    foundationPrerequisite(first, rows),
    false,
    "the recipient must finish their own earlier tasks",
  );
  assert.equal(first.taskIndex, 2);
  assert.equal(first.slot, 3);
  assert.equal(first.originalUserId, "departed");
  const retries = rows
    .filter((w) => w.userId === "recipient")
    .map((w) => ({
      ...w,
      _id: `retry:${w._id}`,
      retryOf: w._id,
      retryAttempt: 1,
      state: "ACCEPTED",
    }));
  const retryFirst = retries.find((w) => w.retryOf === "first"),
    retrySecond = retries.find((w) => w.retryOf === "second");
  retryFirst.state = "WORKING";
  retrySecond.state = "WORKING";
  assert.equal(
    foundationTaskPosition(retryFirst, [...rows, ...retries]).taskNumber,
    6,
  );
  assert.equal(foundationPrerequisite(retryFirst, [...rows, ...retries]), true);
  assert.equal(
    foundationPrerequisite(retrySecond, [...rows, ...retries]),
    false,
  );
});

test(
  "existing handoffs become playable as personal task 6 without rewriting saved records",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/recipient_order_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, cc, teams } = await pilotFixture(1),
        teamId = teams[0].id;
      await academyAction(gamers[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 1,
      });
      const departed = gamers[3];
      const firstSnapshot = await academySnapshot(gamers[0], teamId);
      const lockedBrief = firstSnapshot.works.find(w => w.userId === gamers[0]._id && w.locked);
      assert.ok(lockedBrief.brief.requirements.length, "Locked objectives still explain the task");
      assert.equal(lockedBrief.puzzle, undefined);
      assert.equal(lockedBrief.brief.files, undefined, "Objective previews must not expose future source");
      await models.AcademyWork.updateMany(
        {
          teamId,
          level: 1,
          $or: [{ userId: { $ne: departed._id } }, { taskIndex: 0 }],
        },
        { $set: { state: "ACCEPTED" } },
      );
      const request = {
        teamId,
        cohortId: "alpha",
        userId: departed._id,
        action: "DISCONTINUE",
        reason: "Player discontinued this course",
        preview: true,
      };
      const preview = await teamMembershipChange(cc, request);
      await teamMembershipChange(cc, {
        ...request,
        preview: false,
        token: preview.token,
      });
      for (const player of gamers.filter((p) => p._id !== departed._id)) {
        const snapshot = await academySnapshot(player, teamId);
        assert.deepEqual(snapshot.formerContributors, [
          {
            id: departed._id,
            name: departed.name,
            teamId,
            level: 1,
            completed: 1,
            discontinued: true,
          },
        ]);
        const moved = snapshot.works.find(
          (w) => w.userId === player._id && w.originalUserId === departed._id,
        );
        assert.ok(moved);
        assert.equal(moved.taskNumber, 6);
        assert.equal(moved.taskCount, 6);
        assert.equal(moved.canWork, true);
        assert.equal(moved.locked, false);
        const lockedOwn = snapshot.works.find(w => w.userId === player._id && w.locked && w.kind === "FOUNDATION");
        if (lockedOwn) {
          assert.ok(lockedOwn.brief?.requirements.length);
          assert.equal(lockedOwn.puzzle, undefined);
          assert.equal(lockedOwn.brief.files, undefined);
        }
        assert.ok(moved.puzzle);
        assert.match(moved.puzzle.title, / · Task 6$/);
        const files = { ...moved.puzzle.files };
        const path = moved.puzzle.affectedFiles[0];
        files[path] += "\n// Saved after the teammate handoff\n";
        const saved = await academyAction(player, {
          teamId,
          action: "SAVE_REPAIR",
          level: 1,
          workId: moved._id,
          version: moved.version,
          files,
        });
        assert.equal(saved.work.taskNumber, 6);
        assert.match(saved.work.puzzle.title, / · Task 6$/);
        assert.equal(saved.work.canWork, true);
        const persisted = await models.AcademyWork.findById(moved._id).lean();
        assert.deepEqual(persisted.projectFiles, files);
        assert.equal(persisted.taskIndex, moved.taskIndex);
        assert.equal(persisted.originalUserId, departed._id);
        const other = gamers.find((p) => p._id !== player._id && p._id !== departed._id);
        await assert.rejects(
          academyAction(other, {
            teamId, action: "SAVE_REPAIR", level: 1,
            workId: moved._id, version: saved.work.version, files,
          }),
          (error) => error.status === 403,
        );
      }
      const crew = await monitorRoster(gamers[0]);
      assert.equal(crew.players.some(p => p.id === departed._id), false);
      assert.equal(crew.formerContributors.find(p => p.id === departed._id).completed, 1);
      await assert.rejects(
        academyAction(gamers[0], { teamId, action: "ENTER_LEVEL", level: 2 }),
        /Complete the previous level/,
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      globalThis.__codewildMongo = null;
    }
  },
);
