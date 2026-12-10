import test from "node:test";
import {githubFixture} from './github-fixture.mjs';
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { pinLegacyAcademy } from "./academy-legacy-fixture.mjs";
import {approveFixtureLevel} from "./academy-review-fixture.mjs";
import {
  academyVersion,
  academyLevels,
  academyStack,
} from "../lib/academy-curriculum.js";
import {
  referencePuzzle,
  chooseGaps,
  publicPuzzle,
  checkPuzzle,
} from "../lib/academy-puzzles.js";
import { academyStarter } from "../lib/academy-starter.js";
import { validateTeamFiles } from "../lib/team-lab-project.js";
import {
  academyAction,
  academySnapshot,
  academyProject,
  academySubmission,
  academyHistory,
  academyCertificate,
  verifyAcademyCertificate,
} from "../lib/academy.js";
import { academyCertificatePdf } from "../lib/academy-certificate-pdf.js";

test("ten incremental levels explicitly assess Bootstrap, Node, Express and an individual full-stack capstone", () => {
  assert.equal(academyLevels.length, 10);
  assert.deepEqual(
    academyLevels.map((l) => l.number),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  for (const skill of [
    "Bootstrap",
    "Node.js",
    "Express.js",
    "MongoDB",
    "React",
  ])
    assert.ok(academyStack.includes(skill));
  assert.ok(academyLevels[2].criteria.some((s) => s.includes("Bootstrap")));
  assert.ok(academyLevels[5].criteria.some((s) => s.includes("Express")));
  assert.ok(academyLevels[9].criteria.some((s) => s.includes("Individually")));
  const starter = academyStarter();
  assert.ok(validateTeamFiles(starter));
  const pkg = JSON.parse(starter["package.json"]);
  for (const p of ["bootstrap", "express", "mongodb", "react"])
    assert.ok(pkg.dependencies[p]);
  assert.ok(starter["server/app.js"].includes("express.json"));
  assert.ok(starter["src/main.jsx"].includes("bootstrap/dist/css"));
});
test("repair tasks have exactly two saved, random nonadjacent gaps across five distinct variants", () => {
  for (let level = 1; level <= 2; level++) {
    const variants = new Set();
    for (let slot = 0; slot < 5; slot++) {
      const selections = new Set(),
        ref = referencePuzzle(level, slot);
      variants.add(ref.lines.join("\n"));
      for (let seed = 0; seed < 100; seed++) {
        const gaps = chooseGaps(level, slot, `learner-${seed}`),
          work = { level, slot, gaps };
        selections.add(gaps.join(","));
        assert.equal(gaps.length, 2);
        assert.ok(gaps[1] > gaps[0] + 1);
        assert.deepEqual(chooseGaps(level, slot, `learner-${seed}`), gaps);
        const pub = publicPuzzle(work);
        assert.equal(pub.lines.filter((line) => line === null).length, 2);
        const answers = Object.fromEntries(gaps.map((i) => [i, ref.lines[i]]));
        assert.equal(checkPuzzle(work, answers).passed, true);
        assert.equal(
          checkPuzzle(work, Object.fromEntries(gaps.map((i) => [i, ""])))
            .passed,
          false,
        );
      }
      assert.ok(selections.size >= 5);
    }
    assert.equal(variants.size, 5);
  }
});
test("behaviour checks accept equivalent repairs and cannot execute server code", () => {
  const work = { level: 2, slot: 0, gaps: [1, 4] };
  assert.equal(
    checkPuzzle(work, {
      1: "const shipment = 1 + 1;",
      4: "const safeCount = total > lowerBound ? total : lowerBound;",
    }).passed,
    true,
  );
  for (const code of [
    "const shipment = process.exit();",
    "while(true) {}",
    'const shipment = Function("return 2")();',
    'const shipment = globalThis.fetch("https://example.invalid");',
  ])
    assert.equal(
      checkPuzzle(work, { 1: code, 4: referencePuzzle(2, 0).lines[4] }).passed,
      false,
    );
  const html = { level: 1, slot: 0, gaps: [3, 5] };
  assert.equal(
    checkPuzzle(
      { level: 1, slot: 0, gaps: [2, 4] },
      {
        2: referencePuzzle(1, 0).lines[2],
        4: '<input required="required" TYPE="TEXT" id="callsign-0" />',
      },
    ).passed,
    true,
  );
  assert.equal(
    checkPuzzle(html, {
      3: "<label for='callsign-0'>Callsign</label>",
      5: "<button type='button'>Join Lookout</button>",
    }).passed,
    true,
  );
});

test(
  "versioned academy preserves live games, enforces evidence/reviews, and issues exactly one qualified certificate",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 180000 },
  async t => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `academy_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { cc, mc, otherMC, gamers, teams } = await pilotFixture(1),
        teamId = teams[0].id;
      await githubFixture(t,[cc,mc]);
      await models.TeamLab.create({
        _id: "legacy-lab",
        teamId,
        cohortId: "alpha",
        files: [{ path: "src/App.jsx", content: "Existing saved project" }],
        version: 12,
      });
      await models.ProjectAttempt.create({
        _id: "legacy-attempt",
        teamId,
        levelId: "project_1",
        number: 1,
        status: "ACTIVE",
        dueAt: new Date("2026-12-15T10:00:00Z"),
        definitionSnapshot: { name: "Original curriculum" },
      });
      await models.WeekOneLevel.create({
        _id: "saved-flight",
        userId: gamers[0]._id,
        cohortId: "alpha",
        day: 4,
        version: 8,
        data: {
          answers: { saved: "Keep my work" },
          deadline: "2026-12-15T10:00:00Z",
        },
      });
      const before = await Promise.all([
        models.TeamLab.findById("legacy-lab").lean(),
        models.ProjectAttempt.findById("legacy-attempt").lean(),
        models.WeekOneLevel.findById("saved-flight").lean(),
        models.WeekOneProgram.findById("alpha").lean(),
      ]).then(JSON.stringify);
      const act = (actor, action, body = {}) =>
        academyAction(actor, { action, teamId, ...body });
      await assert.rejects(
        academySnapshot(otherMC, teamId),
        (e) => e.status === 403,
      );
      await assert.rejects(
        act(gamers[0], "OPEN_LEVEL", { level: 1 }),
        (e) => e.status === 409,
      );
      await act(cc, "ENROLL");
      await act(cc,'SET_TEAM_REPOSITORY',{version:0,repository:{url:'https://github.com/college/legacy-portal',ownerEmail:'college-git@example.edu'}});
      await pinLegacyAcademy(teamId);
      await act(cc, "ENROLL");
      assert.equal(await models.AcademyEnrollment.countDocuments(), 1);
      assert.equal(
        (await academySnapshot(gamers[0])).curriculumVersion,
        academyVersion,
      );
      const firstSnapshot = await academySnapshot(gamers[0]);
      assert.deepEqual(
        await academySnapshot(gamers[0], teamId, firstSnapshot.revision),
        { unchanged: true, revision: firstSnapshot.revision },
      );
      await assert.rejects(
        act(gamers[0], "OPEN_LEVEL", { level: 2 }),
        (e) => e.status === 409,
      );
      await assert.rejects(
        act(cc, "ISSUE_CERTIFICATE", { userId: gamers[0]._id }),
        (e) => e.status === 409,
      );
      let revisionTested = false;
      let featureOwners;
      for (let level = 1; level <= 10; level++) {
        await act(mc, "OPEN_LEVEL", { level });
        const works = await models.AcademyWork.find({
          teamId,
          level,
          core: true,
        })
          .sort({ slot: 1 })
          .lean();
        assert.equal(works.length, 5);
        assert.equal(new Set(works.map((w) => w.userId)).size, 5);
        if (level === 3) featureOwners = works.map((w) => w.userId);
        if (level > 3)
          assert.deepEqual(
            works.map((w) => w.userId),
            featureOwners,
            "A learner carries their feature through every full-stack layer",
          );
        for (let work of works) {
          const player = gamers.find((g) => g._id === work.userId),
            other = gamers.find((g) => g._id !== work.userId);
          await assert.rejects(
            act(other, "SUBMIT", { workId: work._id, version: work.version }),
            (e) => e.status === 403,
          );
          if (level <= 2) {
            const ref = referencePuzzle(level, work.slot),
              answers = Object.fromEntries(
                work.gaps.map((i) => [i, ref.lines[i]]),
              );
            const snapshot = await academySnapshot(other);
            assert.equal(
              snapshot.works.find((w) => w._id === work._id).puzzle,
              undefined,
            );
            const saved = await act(player, "SAVE_REPAIR", {
              workId: work._id,
              version: work.version,
              answers,
              evidence: {
                explanation:
                  "This repaired line connects the intended input and output correctly.",
              },
            });
            if (level === 1) {
              assert.equal(saved.work.puzzle.mode, "INVESTIGATE");
              assert.equal(saved.work.puzzle.gaps, undefined);
              assert.equal(saved.work.puzzle.source, ref.lines.join("\n"));
            } else {
              assert.deepEqual(saved.work.puzzle.gaps, work.gaps);
              assert.deepEqual((await academySnapshot(player)).works.find(w => w._id === work._id).answers, answers);
            }
            await assert.rejects(
              act(player, "RUN_REPAIR", {
                workId: work._id,
                version: work.version,
                answers,
              }),
              (e) => e.status === 409,
            );
            work = await models.AcademyWork.findById(work._id).lean();
            await act(player, "SUBMIT", {
              workId: work._id,
              version: work.version,
              answers,
              evidence: {
                explanation:
                  "The repaired lines restore the required behaviour and boundary handling.",
              },
            });
          } else {
            await assert.rejects(
              act(player, "SUBMIT", {
                workId: work._id,
                version: work.version,
                evidence: {},
              }),
              (e) => e.status === 409,
            );
            const project = await academyProject(player),
              files = {
                ...project.files,
                "README.md":
                  project.files["README.md"] +
                  `\nFictional test contribution by ${player._id} for level ${level}.\n`,
              };
            await act(player, "SAVE_PROJECT", {
              version: project.version,
              files,
            });
            await assert.rejects(
              act(other, "SAVE_PROJECT", { version: project.version, files }),
              (e) => e.status === 409,
            );
            const evidence = {
              summary:
                "Synthetic individually built feature and walkthrough evidence for isolated tests.",
              testEvidence:
                "Synthetic successful tests plus validation, ownership and failure boundary checks.",
              contributionUrl: "https://github.com/college/legacy-portal/pull/12",
              deploymentUrl: "https://example.invalid/camp",
            };
            await act(player, "SUBMIT", {
              workId: work._id,
              version: work.version,
              evidence,
            });
            work = await models.AcademyWork.findById(work._id).lean();
            await assert.rejects(
              act(player, "REVIEW", {
                workId: work._id,
                version: work.version,
                decision: "ACCEPT",
                checks: academyLevels[level - 1].criteria.map(() => true),
                reason: "Learners cannot validate their own assessed work",
              }),
              (e) => e.status === 403,
            );
            await assert.rejects(
              act(mc, "REVIEW", {
                workId: work._id,
                version: work.version,
                decision: "ACCEPT",
                checks: [],
                reason: "Missing checked criteria must not clear the mission",
              }),
              (e) => e.status === 400,
            );
            if (!revisionTested) {
              const submission = await academySubmission(mc, teamId, work._id);
              assert.equal(
                submission.evidence.files["README.md"],
                files["README.md"],
              );
              await act(mc, "REVIEW", {
                workId: work._id,
                version: work.version,
                decision: "RETURN",
                reason:
                  "Add reproducible failure-path evidence before acceptance",
              });
              work = await models.AcademyWork.findById(work._id).lean();
              await act(player, "SUBMIT", {
                workId: work._id,
                version: work.version,
                evidence: {
                  ...evidence,
                  testEvidence:
                    "Revised reproducible tests verify the failure path and ownership boundaries.",
                },
              });
              work = await models.AcademyWork.findById(work._id).lean();
              const history = await academyHistory(mc, teamId, work._id);
              assert.equal(
                history.events.filter((e) => e.kind === "SUBMITTED").length,
                2,
              );
              assert.equal(history.events[0].details.evidence.files, undefined);
              const old = history.events.find(
                (e) =>
                  e.kind === "SUBMITTED" && e.details.submissionVersion === 1,
              );
              assert.equal(
                (await academySubmission(mc, teamId, work._id, old._id))
                  .evidence.files["README.md"],
                files["README.md"],
              );
              await assert.rejects(
                academyHistory(other, teamId, work._id),
                (e) => e.status === 403,
              );
              revisionTested = true;
            }
            await act(mc, "REVIEW", {
              workId: work._id,
              version: work.version,
              decision: "ACCEPT",
              checks: academyLevels[level - 1].criteria.map(() => true),
              reason:
                "Synthetic staff verified saved source, functional tests and individual walkthrough",
            });
          }
        }
        await approveFixtureLevel(mc,teamId,level);
        assert.ok(
          (await academySnapshot(gamers[0])).levels.find(
            (l) => l.number === level,
          ).complete,
        );
      }
      const graded = (await academySnapshot(mc, teamId)).works.find(
        (w) => w.level === 3 && w.core,
      );
      assert.equal(graded.stars, 3);
      const correction = {
        workId: graded._id,
        version: graded.version,
        stars: 2,
        reason: "Verified result correction following independent code review.",
      };
      await assert.rejects(
        act(gamers[0], "RATE_RESULT", correction),
        (e) => e.status === 403,
      );
      await assert.rejects(
        act(otherMC, "RATE_RESULT", correction),
        (e) => e.status === 403,
      );
      await assert.rejects(
        act(mc, "RATE_RESULT", { ...correction, stars: 4 }),
        (e) => e.status === 409,
      );
      await assert.rejects(
        act(mc, "RATE_RESULT", { ...correction, reason: "" }),
        (e) => e.status === 409,
      );
      await assert.rejects(
        act(mc, "RATE_RESULT", correction),
        (e) => e.status === 409,
      );
      const afterGrade = await academySnapshot(mc, teamId);
      assert.equal(afterGrade.works.find((w) => w._id === graded._id).stars, 3);
      assert.equal(afterGrade.levels.find((l) => l.number === 3).stars, 3);
      assert.ok(afterGrade.levels.every((l) => l.complete));
      assert.equal(
        afterGrade.levels.find((l) => l.number === 4).unlocked,
        true,
      );
      const reviewLog = (await academyHistory(mc, teamId, graded._id)).events;
      assert.ok(
        reviewLog.some(
          (row) =>
            row.details.review?.decision === "ACCEPT",
        ),
      );
      const corrected = await academySnapshot(gamers[0]);
      assert.equal(corrected.levels[2].stars, 3);
      assert.ok(
        corrected.levels.every((level) => level.complete && level.unlocked),
      );
      const correctionHistory = await academyHistory(mc, teamId, graded._id);
      assert.ok(
        correctionHistory.events.some(
          (event) =>
            event.details.review?.decision === "ACCEPT",
        ),
      );
      await assert.rejects(
        act(mc, "ISSUE_CERTIFICATE", { userId: gamers[0]._id }),
        (e) => e.status === 403,
      );
      const foundation = await models.AcademyWork.findOne({
        teamId,
        level: 1,
        userId: gamers[0]._id,
      }).lean();
      await models.AcademyWork.updateOne(
        { _id: foundation._id },
        { $set: { userId: gamers[1]._id } },
      );
      await assert.rejects(
        act(cc, "ISSUE_CERTIFICATE", { userId: gamers[0]._id }),
        (e) => e.status === 409,
      );
      await models.AcademyWork.updateOne(
        { _id: foundation._id },
        { $set: { userId: gamers[0]._id } },
      );
      const issued = await act(cc, "ISSUE_CERTIFICATE", {
          userId: gamers[0]._id,
        }),
        again = await act(cc, "ISSUE_CERTIFICATE", { userId: gamers[0]._id });
      assert.equal(issued.certificateId, again.certificateId);
      assert.equal(await models.AcademyCertificate.countDocuments(), 1);
      const cert = await academyCertificate(gamers[0], issued.certificateId);
      const pdf = await academyCertificatePdf(cert);
      assert.equal(Buffer.from(pdf).subarray(0, 4).toString(), "%PDF");
      await assert.rejects(
        academyCertificate(gamers[1], issued.certificateId),
        (e) => e.status === 403,
      );
      assert.equal(
        (await verifyAcademyCertificate(issued.certificateId)).valid,
        true,
      );
      assert.equal(
        (await verifyAcademyCertificate(issued.certificateId)).recipient,
        undefined,
      );
      await act(cc, "REVOKE_CERTIFICATE", {
        certificateId: issued.certificateId,
        reason: "Synthetic verification of certificate revocation",
      });
      assert.equal(
        (await verifyAcademyCertificate(issued.certificateId)).valid,
        false,
      );
      const after = await Promise.all([
        models.TeamLab.findById("legacy-lab").lean(),
        models.ProjectAttempt.findById("legacy-attempt").lean(),
        models.WeekOneLevel.findById("saved-flight").lean(),
        models.WeekOneProgram.findById("alpha").lean(),
      ]).then(JSON.stringify);
      assert.equal(after, before);
      assert.equal(await models.Experience.countDocuments(), 0);
      assert.equal(await models.Energy.countDocuments(), 0);
    } finally {
      await mongoose.disconnect();
    }
  },
);
