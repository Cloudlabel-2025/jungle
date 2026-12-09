import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { connect, models } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import {
  academyAction,
  academySnapshot,
  academySubmission,
} from "../lib/academy.js";
import {
  foundationRole,
  foundationRoles,
  foundationVersion,
  foundationLevels,
} from "../lib/academy-foundation.js";
import {
  foundationReference,
  foundationFiles,
  publicFoundation,
  checkFoundation,
} from "../lib/academy-foundation-project.js";
import { academyLevelResult } from "../lib/academy-results.js";
import { buildAcademyMap } from "../lib/academy-map.js";
import { pinLegacyAcademy } from "./academy-legacy-fixture.mjs";
import {approveFixtureLevel} from "./academy-review-fixture.mjs";

test("ten individual tasks rotate every two tasks, including the level boundary", () => {
  for (let offset = 0; offset < 5; offset++) {
    const roles = Array.from({ length: 10 }, (_, i) =>
      foundationRole(i < 5 ? 1 : 2, i % 5, offset),
    );
    for (let i = 0; i < 10; i += 2) {
      assert.equal(roles[i], roles[i + 1]);
      if (i) assert.notEqual(roles[i], roles[i - 1]);
    }
    assert.equal(new Set(roles.slice(0, 5)).size, 3);
    assert.equal(new Set(roles.slice(5)).size, 3);
  }
});
test("large private projects have deterministic unmarked faults, distinct code and safe structural validation", () => {
  const sources = new Set();
  for (const level of [1, 2])
    for (let slot = 0; slot < 5; slot++)
      for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
        const work = {
          originalUserId: `player-${slot}`,
          slot,
          level,
          taskIndex,
          missionRole: foundationRole(level, taskIndex, slot),
          seed: `unique-${level}-${slot}-${taskIndex}`,
        };
        const ref = foundationReference(work).files,
          files = foundationFiles(work),
          pub = publicFoundation(work);
        assert.deepEqual(files, foundationFiles(work));
        const source = Object.values(ref).join("\n"),
          broken = Object.values(files).join("\n");
        assert.ok(source.split("\n").length >= 650);
        assert.equal(
          source.split("\n").length - broken.split("\n").length,
          level === 1 ? 2 : 3,
        );
        assert.equal(checkFoundation(work, files).passed, false);
        assert.equal(checkFoundation(work, ref).passed, true);
        assert.equal(pub.gaps, undefined);
        assert.equal(pub.seed, undefined);
        assert.equal(pub.expected, undefined);
        assert.ok(
          !Object.values(files).some((s) =>
            /MISSING_LINE|TODO_REPAIR|___GAP___/.test(s),
          ),
        );
        const key = createHash("sha256").update(broken).digest("hex");
        assert.ok(!sources.has(key));
        sources.add(key);
        assert.throws(() =>
          checkFoundation(work, { ...files, "../escape.js": "bad" }),
        );
        const unsafe = {
          ...ref,
          "server/app.js":
            "process.env.SECRET; throw new Error('must never execute')",
        };
        assert.equal(checkFoundation(work, unsafe).passed, false);
      }
  assert.equal(sources.size, 50);
  const legacy = Array.from({ length: 5 }, (_, slot) => ({
    _id: `old-${slot}`,
    core: true,
    level: 1,
    state: "ACCEPTED",
    review: { stars: 3 },
  }));
  assert.equal(academyLevelResult(legacy, 1).complete, true);
});

test(
  "new Phase 2 teams get five owned tasks each, sequential checks, once-only rewards and version-safe retries",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 240000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `foundation_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, teams, mc } = await pilotFixture(1),
        players = gamers.slice(0, 5),
        teamId = teams[0].id;
      const act = (actor, action, body = {}) =>
        academyAction(actor, { teamId, action, ...body });
      await pinLegacyAcademy(teamId);
      const pinned = await models.AcademyEnrollment.findOne({
        _id: `academy:${teamId}`,
      }).lean();
      await models.AcademyEnrollment.updateOne(
        { _id: pinned._id },
        {
          $set: {
            curriculumVersion: foundationVersion,
            definition: {
              ...pinned.definition,
              levels: foundationLevels(pinned.definition.levels),
            },
          },
        },
      );
      const before = await models.User.findById(players[0]._id).lean();
      await act(players[0], "ENTER_LEVEL", { level: 1 });
      let snapshot = await academySnapshot(players[0]);
      assert.equal(snapshot.curriculumVersion, foundationVersion);
      assert.equal(snapshot.works.length, 25);
      for (const player of players)
        assert.equal(
          snapshot.works.filter((w) => w.userId === player._id).length,
          5,
        );
      assert.equal(
        snapshot.works.filter((w) => w.puzzle).length,
        1,
        "Only the actionable personal source is projected",
      );
      const future = snapshot.works.find(
        (w) => w.userId === players[0]._id && w.taskIndex === 1,
      );
      assert.equal(future.locked, true);
      assert.equal(future.canWork, false);
      const futureStored = await models.AcademyWork.findById(future._id).lean();
      await assert.rejects(
        act(players[0], "SUBMIT", {
          workId: future._id,
          version: future.version,
          files: foundationReference(futureStored).files,
          evidence: {
            explanation:
              "A valid explanation cannot bypass the task ordering guard.",
          },
        }),
        (e) => e.status === 409,
      );
      const first = snapshot.works.find((w) => w.canWork),
        firstStored = await models.AcademyWork.findById(first._id).lean();
      await assert.rejects(
        act(players[1], "SAVE_REPAIR", {
          workId: first._id,
          version: first.version,
          files: foundationFiles(firstStored),
        }),
        (e) => e.status === 403,
      );
      const saved = await act(players[0], "SAVE_REPAIR", {
        workId: first._id,
        version: first.version,
        files: foundationFiles(firstStored),
        evidence: {
          explanation:
            "A saved draft survives refresh without replacing this assignment.",
        },
      });
      const edited = await act(players[0], "RUN_REPAIR", {
        workId: first._id,
        version: saved.work.version,
        files: foundationReference(firstStored).files,
        evidence: {
          explanation:
            "These edits should be discarded when starter code is restored.",
        },
      });
      assert.equal(edited.result.passed, true);
      await assert.rejects(
        act(players[1], "RESTORE_DEFAULTS", {
          workId: first._id,
          version: edited.work.version,
        }),
        (error) => error.status === 403,
      );
      await assert.rejects(
        act(players[0], "RESTORE_DEFAULTS", {
          workId: first._id,
          version: saved.work.version,
        }),
        (error) => error.status === 409,
      );
      const restore = await act(players[0], "RESTORE_DEFAULTS", {
        workId: first._id,
        version: edited.work.version,
        files: foundationReference(firstStored).files,
      });
      assert.deepEqual(
        restore.work.puzzle.files,
        foundationFiles(firstStored),
        "Reset uses unsolved server starter code, never submitted replacement files",
      );
      assert.equal(restore.work.result, undefined);
      assert.equal(restore.work.evidence.explanation, "");
      assert.equal(restore.reward, null);
      const afterRestore = await models.User.findById(players[0]._id).lean();
      for (const field of ["xp", "trophies", "energy", "lives"])
        assert.equal(afterRestore[field], before[field]);
      assert.deepEqual(
        (await models.AcademyWork.findById(first._id).lean()).projectFiles,
        foundationFiles(firstStored),
        "Refresh keeps restored source",
      );
      assert.equal(
        await models.AcademyEvent.countDocuments({
          workId: first._id,
          kind: "DEFAULTS_RESTORED",
        }),
        1,
      );
      await assert.rejects(
        act(players[0], "SAVE_REPAIR", {
          workId: first._id,
          version: first.version,
          files: foundationFiles(firstStored),
        }),
        (e) => e.status === 409,
      );
      await act(players[0], "ENTER_LEVEL", { level: 1 });
      assert.deepEqual(
        (await models.AcademyWork.findById(first._id).lean()).projectFiles,
        foundationFiles(firstStored),
      );
      assert.equal(await models.AcademyWork.countDocuments({ level: 1 }), 25);
      await assert.rejects(
        act(players[0], "SUBMIT", {
          workId: first._id,
          version: saved.work.version,
          files: foundationFiles(firstStored),
          evidence: {
            explanation:
              "Incomplete source must be rejected even if I claim all tests passed.",
          },
        }),
        (e) => e.status === 409,
      );
      for (const level of [1, 2]) {
        if (level === 2) await act(players[0], "ENTER_LEVEL", { level });
        for (const player of players)
          for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
            const work = await models.AcademyWork.findOne({
              level,
              userId: player._id,
              taskIndex,
              core: true,
            }).lean();
            assert.ok(work);
            assert.ok(foundationRoles.includes(work.missionRole));
            const response = await act(player, "SUBMIT", {
              workId: work._id,
              version: work.version,
              files: foundationReference(work).files,
              evidence: {
                explanation:
                  "I traced the request from the labelled browser control through validation and owner-scoped persistence, then restored the missing statements.",
              },
            });
            assert.equal(response.work.state, "ACCEPTED");
            if (
              level === 1 &&
              player._id === players[0]._id &&
              taskIndex === 0
            ) {
              await assert.rejects(
                act(player, "RESTORE_DEFAULTS", {
                  workId: work._id,
                  version: response.work.version,
                }),
                (error) => error.status === 409,
              );
            }
            assert.equal(
              Boolean(response.reward),
              false,
              "Rewards wait for staff approval, never per repair",
            );
            if (
              level === 1 &&
              player._id === players[0]._id &&
              taskIndex === 0
            ) {
              assert.equal(
                (await models.User.findById(player._id)).xp,
                before.xp,
              );
              const proof = await academySubmission(player, teamId, work._id);
              assert.ok(proof.evidence.files["server/model.js"]);
              assert.equal(proof.source, undefined);
              await assert.rejects(
                act(player, "RESTORE_DEFAULTS", {
                  workId: work._id,
                  version: response.work.version,
                }),
                (error) => error.status === 409,
                "Accepted work cannot be reset",
              );
            }
          }
        await approveFixtureLevel(mc,teamId,level);
        snapshot = await academySnapshot(players[0]);
        assert.equal(snapshot.levels[level - 1].complete, true);
        assert.equal(snapshot.levels[level].unlocked, true);
        assert.equal(snapshot.levels[level - 1].stars, 3);
        const enrollment = await models.AcademyEnrollment.findOne().lean(),
          works = await models.AcademyWork.find().lean();
        assert.equal(
          buildAcademyMap(players[0], enrollment, works)[level - 1].state,
          "CLEARED",
        );
      }
      const earned = await models.User.findById(players[0]._id).lean();
      // Three-star Level 1 (900 XP / 180 trophies) plus Level 2 (1200 / 240).
      assert.equal(earned.xp - before.xp, 2100);
      assert.equal(earned.trophies - before.trophies, 420);
      snapshot = await academySnapshot(players[0]);
      const retry = await act(players[0], "RETRY_LEVEL", {
        level: 1,
        version: snapshot.enrollmentVersion,
      });
      const retries = await models.AcademyWork.find({
        userId: players[0]._id,
        level: 1,
        retryAttempt: 1,
      }).lean();
      assert.equal(retries.length, 5);
      assert.ok(retries.every((w) => !w.projectFiles));
      assert.equal(
        (await models.User.findById(players[0]._id)).energy,
        earned.energy - 1,
      );
      assert.equal(
        (await academySnapshot(players[0])).levels[0].complete,
        true,
      );
      for (const work of retries.sort((a, b) => a.taskIndex - b.taskIndex)) {
        await act(players[0], "SUBMIT", {
          workId: work._id,
          version: work.version,
          files: foundationReference(work).files,
          evidence: {
            explanation:
              "I independently repeated the investigation and verified each repair against the application contracts.",
          },
        });
      }
      await approveFixtureLevel(mc,teamId,1,3,1,players[0]._id);
      const retried = await models.User.findById(players[0]._id).lean();
      assert.equal(retried.xp - earned.xp, 225); // 25% of Level 1's 900 XP.
      assert.equal(retried.trophies, earned.trophies);
      assert.ok(retry.workId);
    } finally {
      await mongoose.disconnect();
    }
  },
);
