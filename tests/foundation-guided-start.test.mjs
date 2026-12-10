import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { models, connect } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import {
  academyAction,
  academySubmission,
  academyHistory,
} from "../lib/academy.js";
import {
  teamFoundationVersion,
  guidedStarterMode,
  assignmentRole,
} from "../lib/academy-foundation.js";
import {
  foundationFiles,
  foundationReference,
  publicFoundation,
  checkFoundation,
} from "../lib/academy-foundation-project.js";
import { learningFaults } from "../lib/academy-learning-project.js";
import { foundationHintFiles } from "../lib/foundation-guide.js";
import { taskRequirementDetails } from "../lib/academy-task-requirements.js";
const positions = [];
for (const level of [1, 2])
  for (let slot = 0; slot < 5; slot++)
    for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
      const work = {
        assignmentVersion: teamFoundationVersion,
        enrollmentId: "guided:team",
        level,
        slot,
        taskIndex,
        seed: `${slot}-${taskIndex}`,
      };
      positions.push({ ...work, missionRole: assignmentRole(work) });
    }
test("50 unique assignments use lighter starters only when explicitly pinned; old starters and drafts stay unchanged", () => {
  for (const work of positions) {
    const reference = foundationReference(work),
      old = foundationFiles(work),
      guided = { ...work, starterMode: guidedStarterMode };
    assert.equal(
      learningFaults(work, reference).length,
      work.level === 1 ? 2 : 3,
    );
    assert.equal(
      learningFaults(guided, reference).length,
      work.level === 1 ? 1 : 2,
    );
    const files = foundationFiles(guided);
    assert.deepEqual(
      Object.keys(files).filter(
        (path) => files[path] !== reference.files[path],
      ),
      [reference.task.file],
    );
    assert.equal(checkFoundation(guided, files).passed, false);
    assert.equal(checkFoundation(guided, reference.files).passed, true);
    assert.deepEqual(
      foundationFiles({ ...guided, projectFiles: old }),
      old,
      "saved draft takes precedence over starter regeneration",
    );
    assert.deepEqual(
      foundationFiles(work),
      old,
      "unpinned old task never changes its seed or faults",
    );
    assert.ok(
      !/\n[ \t]*\n[ \t]*\n/.test(files[reference.task.file]),
      "no extra blank gaps marking a removed statement",
    );
  }
});
test("briefs identify connected files without disclosing repair statements or line positions", () => {
  for (const work of positions) {
    const reference = foundationReference(work),
      puzzle = publicFoundation(work),
      brief = puzzle.investigation;
    assert.equal(
      brief.files.filter((file) => file.role === "repair").length,
      1,
    );
    assert.equal(brief.files[0].path, reference.task.file);
    assert.ok(
      brief.files.filter((file) => file.role === "context").length <= 2,
    );
    assert.equal(
      brief.files.filter((file) => file.role === "verify").length,
      1,
    );
    for (const file of brief.files) {
      assert.ok(Object.hasOwn(puzzle.files, file.path), file.path);
      assert.ok(file.purpose);
    }
    const metadata = JSON.stringify(brief);
    assert.doesNotMatch(
      metadata,
      /"(?:index|line|offset|range|repairs|source)":/,
    );
    for (const statement of reference.task.repairs)
      if (statement.trim().length > 20)
        assert.equal(metadata.includes(statement.trim()), false);
    const hintFiles = foundationHintFiles({ puzzle });
    for (const file of brief.files) assert.ok(hintFiles.includes(file.path));
    for (const requirement of taskRequirementDetails[reference.task.id])
      assert.ok(puzzle.requirements.includes(requirement), "brief includes every public acceptance requirement");
    assert.ok(
      puzzle.requirements.every(
        // Naming the required <input> element is part of the public contract;
        // supplying an input implementation with attributes is replacement code.
        (r) => !r.includes("grid-template-columns:") && !/<input\s+[^>]*>/.test(r),
      ),
      "requirements describe behaviour, not replacement code",
    );
  }
});
test(
  "voluntary lighter starter retains device and server code, is scoped/versioned, and never changes teammates or rewards",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `guided_starters_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, cc, teams } = await pilotFixture(1),
        teamId = teams[0].id;
      await academyAction(gamers[0], {
        action: "ENTER_LEVEL",
        teamId,
        level: 1,
      });
      let works = await models.AcademyWork.find({ teamId }).lean();
      assert.equal(works.length, 25);
      assert.ok(works.every((w) => w.starterMode === guidedStarterMode));
      const completed = works.find(
        (w) => w.userId === gamers[0]._id && w.taskIndex === 0,
      );
      await academyAction(gamers[0], {
        action: "SUBMIT",
        teamId,
        workId: completed._id,
        version: completed.version,
        files: foundationReference(completed).files,
        evidence: {
          explanation:
            "I traced the input through the application and checked the repaired behaviour.",
        },
      });
      const chosen = works.find(
        (w) => w.userId === gamers[1]._id && w.taskIndex === 0,
      );
      await models.AcademyWork.updateOne(
        { _id: chosen._id },
        { $unset: { starterMode: 1 } },
      );
      let work = await models.AcademyWork.findById(chosen._id).lean(),
        path = foundationReference(work).task.file;
      const files = foundationFiles(work),
        checkpoint = {
          ...files,
          [path]: files[path] + "\n/* saved checkpoint */",
        };
      let response = await academyAction(gamers[1], {
        action: "SAVE_REPAIR",
        teamId,
        workId: work._id,
        version: work.version,
        files: checkpoint,
      });
      work = await models.AcademyWork.findById(chosen._id).lean();
      const device = {
        ...checkpoint,
        [path]: checkpoint[path] + "\n/* newer private device draft */",
      };
      const request = {
        action: "ENABLE_GUIDED_STARTER",
        teamId,
        workId: work._id,
        version: work.version,
        files: device,
        evidence: {
          explanation: "My unfinished investigation notes are retained here.",
        },
      };
      const snapshot = async () => ({
        peers: await models.AcademyWork.find({ _id: { $ne: work._id } })
          .sort({ _id: 1 })
          .lean(),
        players: await models.User.find().select("-effortLock").sort({ _id: 1 }).lean(),
        projects: await models.AcademyProject.find().lean(),
        rewards: await models.AcademyReward.find().lean(),
      });
      const before = await snapshot();
      await assert.rejects(() => academyAction(gamers[2], request), {
        status: 403,
      });
      await assert.rejects(() => academyAction(cc, request), { status: 403 });
      await assert.rejects(
        () =>
          academyAction(gamers[1], {
            ...request,
            version: request.version + 1,
          }),
        { status: 409 },
      );
      const results = await Promise.allSettled([
        academyAction(gamers[1], request),
        academyAction(gamers[1], request),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      response = results.find((r) => r.status === "fulfilled").value;
      assert.equal(response.work._id, work._id);
      assert.equal(response.work.starterMode, guidedStarterMode);
      assert.equal(response.work.state, "WORKING");
      assert.equal(response.reward, null);
      assert.deepEqual(await snapshot(), before);
      const stored = await models.AcademyWork.findById(work._id).lean();
      assert.equal(stored.assignmentId, work.assignmentId);
      assert.equal(stored.missionRole, work.missionRole);
      assert.equal(stored.seed, work.seed);
      assert.deepEqual(stored.projectFiles, response.work.puzzle.files);
      const backup = await academySubmission(
        gamers[1],
        teamId,
        work._id,
        stored.guidedBackupId,
      );
      assert.deepEqual(backup.evidence.files, device);
      assert.equal(backup.evidence.explanation, request.evidence.explanation);
      const event = await models.AcademyEvent.findById(
        stored.guidedBackupId,
      ).lean();
      assert.deepEqual(event.details.savedCheckpoint.files, checkpoint);
      const history = await academyHistory(gamers[1], teamId, work._id, 0);
      assert.ok(
        history.events.some((e) => e.kind === "GUIDED_STARTER_ENABLED"),
      );
      assert.equal(history.events[0].details.evidence.files, undefined);
      assert.equal(history.events[0].details.savedCheckpoint.files, undefined);
      await assert.rejects(
        () =>
          academySubmission(gamers[2], teamId, work._id, stored.guidedBackupId),
        { status: 403 },
      );
      await academyAction(gamers[1], {
        action: "SUBMIT",
        teamId,
        workId: stored._id,
        version: stored.version,
        files: foundationReference(stored).files,
        evidence: {
          explanation:
            "I followed the connected files and verified the completed repair against the expected behaviour.",
        },
      });
      const accepted = await models.AcademyWork.findById(stored._id).lean();
      assert.equal(accepted.state, "ACCEPTED");
      await assert.rejects(
        () =>
          academyAction(gamers[1], { ...request, version: accepted.version }),
        { status: 409 },
      );
      assert.deepEqual(
        await models.AcademyWork.findById(stored._id).lean(),
        accepted,
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
