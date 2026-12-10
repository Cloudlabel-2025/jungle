import test from "node:test";
import {githubFixture} from './github-fixture.mjs';
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { transform } from "esbuild";
import {
  alumniVersion,
  alumniCheckpoints,
  alumniAssignments,
  alumniLevels,
  canAdoptAlumni,
  alumniBrief,
  alumniProjectId,
} from "../lib/alumni-curriculum.js";
import { alumniStarter, alumniTestFiles } from "../lib/alumni-starter.js";
import { academyLevels } from "../lib/academy-curriculum.js";
import { academyLevelResult } from "../lib/academy-results.js";
import { projectTaskPosition } from "../lib/academy-workspace.js";
import { planAcademyHandoff } from "../lib/academy-handoff.js";
import { validateAlumniFiles } from "../lib/team-lab-project.js";
import { connect, models } from "../lib/db.js";
import {
  academyAction,
  academySnapshot,
  academyProject,
  academySubmission,
} from "../lib/academy.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { approveFixtureLevel } from "./academy-review-fixture.mjs";
import {
  foundationLevels,
  teamFoundationVersion,
} from "../lib/academy-foundation.js";
import { teamMembershipChange } from "../lib/team-membership.js";
import { playerLevelGuide } from "../lib/academy-player-guide.js";
import { scopedAcademyMap } from "../lib/academy-map-store.js";
import { monitorPulse } from "../lib/player-monitor.js";

test("25 public checkpoints cover all responsibilities and distribute every seat for 1–5 players", () => {
  assert.equal(alumniCheckpoints.length, 25);
  assert.equal(new Set(alumniCheckpoints.map((t) => t.id)).size, 25);
  for (let size = 1; size <= 5; size++) {
    const roster = Array.from({ length: size }, (_, i) => `player-${i}`);
    const rows = alumniAssignments("crew", roster);
    assert.equal(new Set(rows.map((w) => w._id)).size, 25);
    const counts = roster.map(
      (id) => rows.filter((w) => w.userId === id).length,
    );
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
    if (size === 3) assert.deepEqual(counts, [9, 8, 8]);
    if (size === 5)
      for (const id of roster)
        assert.equal(
          new Set(rows.filter((w) => w.userId === id).map((w) => w.missionRole))
            .size,
          1,
        );
    for (const work of rows) {
      assert.equal(work.expectedCoreTasks, 25);
      assert.equal(work.kind, "BUILD");
      assert.ok(alumniBrief(work).requirements.length);
      assert.equal(
        projectTaskPosition(work, rows).taskCount,
        counts[roster.indexOf(work.userId)],
      );
    }
  }
  assert.throws(() => alumniAssignments("crew", []));
  assert.throws(() => alumniAssignments("crew", ["same", "same"]));
});

test("rollout preserves legacy curricula and publishes consecutive alumni modules", () => {
  const enrollment = {
    _id: "crew",
    curriculumVersion: "fullstack-team-v5",
    definition: { levels: academyLevels },
  };
  assert.equal(canAdoptAlumni(enrollment, []), true);
  assert.equal(canAdoptAlumni(enrollment, [{ level: 3 }]), false);
  assert.equal(
    canAdoptAlumni(enrollment, [{ level: 7, state: "ACCEPTED" }]),
    false,
  );
  assert.equal(
    canAdoptAlumni(
      { ...enrollment, curriculumVersion: "fullstack-2026-v1" },
      [],
    ),
    false,
  );
  const levels = alumniLevels(academyLevels);
  assert.equal(levels[0], academyLevels[0]);
  assert.equal(levels[1], academyLevels[1]);
  assert.equal(levels[2].released, true);
  const guide = playerLevelGuide(3, "academy", alumniVersion);
  assert.match(guide.steps.join(" "), /25 core checkpoints/);
  assert.doesNotMatch(guide.steps.join(" "), /Bootstrap|camp.html/);
  assert.ok(levels.slice(3).every((l) => l.released === true));
  assert.equal(alumniProjectId(enrollment), "crew");
  assert.equal(
    alumniProjectId({
      ...enrollment,
      definition: { projectVersion: alumniVersion },
    }),
    `crew:${alumniVersion}`,
  );
});

test("all 25 accepted tasks and individual staff approvals are required; retries cannot replace missing core work", () => {
  const rows = alumniAssignments("crew", ["a", "b", "c"]).map((w) => ({
    ...w,
    state: "ACCEPTED",
    staffApprovalRequired: true,
    levelReview: { decision: "ACCEPT", stars: 3 },
  }));
  assert.equal(academyLevelResult(rows, 3).complete, true);
  assert.equal(academyLevelResult(rows.slice(1), 3).complete, false);
  assert.equal(
    academyLevelResult(
      [
        ...rows.slice(1),
        { ...rows[0], _id: "retry", core: false, retryAttempt: 1 },
      ],
      3,
    ).complete,
    false,
  );
  rows[3].state = "REVIEW";
  assert.equal(academyLevelResult(rows, 3).tasksComplete, false);
  rows[3].state = "ACCEPTED";
  rows[3].levelReview = null;
  assert.equal(academyLevelResult(rows, 3).approvalPending, true);
});

test("unfinished alumni work transfers by performance and retains accepted original work and personal numbering", () => {
  const rows = alumniAssignments("crew", ["a", "b", "c", "d", "e"]).map(
    (w) => ({ ...w, state: "WORKING" }),
  );
  const own = rows.filter((w) => w.userId === "a");
  own.forEach((w) => {
    w.state = "ACCEPTED";
    w.review = { stars: 3 };
  });
  const departed = rows.filter((w) => w.userId === "e");
  departed[0].state = "ACCEPTED";
  const plan = planAcademyHandoff(
    ["a", "b", "c", "d"].map((_id) => ({ _id })),
    rows,
  );
  assert.equal(plan.moves.length, 4);
  assert.equal(plan.moves[0].to, "a");
  assert.ok(
    plan.moves.every((move) => move.level === 3 && move.id !== departed[0]._id),
  );
  const transfer = {
    ...departed[1],
    userId: "a",
    ownershipHistory: [{ from: "e", to: "a" }],
  };
  assert.deepEqual(
    projectTaskPosition(transfer, [
      ...rows.filter((w) => w._id !== transfer._id),
      transfer,
    ]),
    { taskNumber: 6, taskCount: 6 },
  );
});

test("starter is bounded, compilable and publishes the exact contracts and tests without a pre-solved portal", async () => {
  const files = alumniStarter();
  assert.ok(validateAlumniFiles(files));
  assert.equal(
    validateAlumniFiles({ ...files, "../outside.js": "unsafe" }),
    false,
  );
  assert.equal(validateAlumniFiles({ ...files, ".env": "secret" }), false);
  assert.equal(
    validateAlumniFiles({ ...files, "large.js": "x".repeat(50001) }),
    false,
  );
  assert.equal(
    validateAlumniFiles({ ...files, "server/app.js": undefined }),
    false,
  );
  const pkg = JSON.parse(files["package.json"]);
  assert.equal(pkg.dependencies.bootstrap, undefined);
  assert.equal(
    pkg.scripts.test,
    "node course/run-tests.js",
  );
  assert.equal(pkg.scripts["test:mongo"], "node course/run-tests.js --mongo");
  assert.ok(files["mongo-tests/persistence.test.js"]);
  assert.equal(files["tests/persistence.test.js"], undefined);
  for (const [path, source] of Object.entries(alumniTestFiles()))
    assert.equal(files[path], source);
  for (const task of alumniCheckpoints) {
    assert.ok(files[task.artifacts[0]]);
    assert.ok(files[`course/requirements/${task.id}.md`].includes(task.requirements[0]));
  }
  for (const [path, source] of Object.entries(files))
    if (/\.(jsx|js)$/.test(path))
      await transform(source, { loader: path.endsWith("jsx") ? "jsx" : "js" });
  assert.match(files["server/app.js"], /Route not implemented/);
  assert.match(files["README.md"], /intentionally fails/);
  assert.match(
    files["README.md"],
    /do not prove every UI or security requirement/,
  );
});

test(
  "Mongo-backed Level 3: exact assignments, sealed contributions, independent review and idempotent release",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 180000 },
  async t => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `/alumni_level3_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { gamers, cc, teams } = await pilotFixture(1),
        teamId = teams[0].id,
        enrollmentId = `academy:${teamId}`;
      await githubFixture(t,[cc]);
      await academyAction(cc,{teamId,action:'SET_TEAM_REPOSITORY',version:0,repository:{url:'https://github.com/college/alumni',ownerEmail:'college-git@example.edu'}});
      await models.User.updateMany(
        { _id: { $in: gamers.slice(3).map((p) => p._id) } },
        { $set: { active: false } },
      );
      for (const level of [1, 2]) {
        await academyAction(gamers[0], {
          teamId,
          action: "ENTER_LEVEL",
          level,
        });
        await models.AcademyWork.updateMany(
          { enrollmentId, level },
          {
            $set: {
              state: "ACCEPTED",
              evidence: {
                explanation:
                  "Synthetic accepted foundation learning note for this fixture.",
              },
              levelReview: { decision: "ACCEPT", stars: 3 },
            },
          },
        );
      }
      const oldProject =
        await models.AcademyProject.findById(enrollmentId).lean();
      // A team created before this release adopts only when it has no Level 3+ work.
      await models.AcademyEnrollment.updateOne(
        { _id: enrollmentId },
        {
          $set: {
            definition: {
              levels: foundationLevels(academyLevels, teamFoundationVersion),
              stack: ["React", "Express", "MongoDB"],
            },
          },
        },
      );
      assert.equal(
        (await academySnapshot(gamers[0], teamId)).levels[2].name,
        "Membership and onboarding",
      );
      await academyAction(gamers[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 3,
      });
      await academyAction(gamers[0], {
        teamId,
        action: "ENTER_LEVEL",
        level: 3,
      });
      let snap = await academySnapshot(cc, teamId),
        rows = snap.works.filter((w) => w.level === 3);
      assert.equal(rows.length, 25);
      assert.deepEqual(
        gamers
          .slice(0, 3)
          .map((p) => rows.filter((w) => w.userId === p._id).length),
        [9, 8, 8],
      );
      assert.equal(snap.levels[2].name, "Membership and onboarding");
      assert.equal(snap.levels[3].unlocked, false);
      assert.deepEqual(
        (await models.AcademyProject.findById(enrollmentId).lean()).files,
        oldProject.files,
      );
      let project = await academyProject(gamers[0], teamId);
      assert.ok(project.files["COURSE_REQUIREMENTS.md"]);
      const target = rows.find((w) => w.userId === gamers[0]._id);
      const map = await scopedAcademyMap(gamers[0], teamId);
      const mappedTask = map.levels[2].tasks.find((w) => w._id === target._id);
      assert.equal(mappedTask.title, target.brief.title);
      assert.equal(mappedTask.taskNumber, target.taskNumber);
      assert.equal(mappedTask.taskCount, 9);
      const pulse = {
        visible: true,
        active: true,
        page: "CODE_LAB",
        workId: target._id,
      };
      await monitorPulse(gamers[0], pulse);
      const timeId = `${target._id}:${gamers[0]._id}`;
      await models.AcademyTaskTime.updateOne(
        { _id: timeId },
        { $set: { lastPulseAt: new Date(Date.now() - 10000), running: true } },
      );
      await monitorPulse(gamers[0], pulse);
      assert.ok(
        (await models.AcademyTaskTime.findById(timeId)).activeMs >= 10000,
      );
      await monitorPulse(gamers[0], { ...pulse, visible: false });
      assert.equal(
        (await models.AcademyTaskTime.findById(timeId)).running,
        false,
      );
      const evidence = {
        summary:
          "I implemented this checkpoint and learned how its integration contract works.",
        testEvidence:
          "Actual synthetic test evidence recorded for staff validation of this checkpoint.",
        contributionUrl: "https://github.com/college/alumni/commit/abcdef1234567",
      };
      const submit = () =>
        academyAction(gamers[0], {
          teamId,
          level: 3,
          action: "SUBMIT",
          workId: target._id,
          version: 0,
          evidence,
        });
      await assert.rejects(academyAction(gamers[0], {
        teamId,
        action: "SAVE_PROJECT",
        version: project.version,
        files: {
          ...project.files,
          "src/App.jsx": project.files["src/App.jsx"] + "\n// unrelated edit",
        },
      }), error => error.status === 403 && /Read-only files/.test(error.message));
      await assert.rejects(submit(), /Save a change to one of this task/);
      project = await academyProject(gamers[0], teamId);
      const artifact = target.brief.artifacts[0],
        changed = {
          ...project.files,
          [artifact]: project.files[artifact] + "\n// own contribution",
        };
      assert.equal(project.fileAccess.restricted, true);
      assert.equal((await academyProject(gamers[0], teamId, project.version)).fileAccess.restricted, true,
        "unchanged source responses still refresh ownership");
      const teammateTask = rows.find(w => w.userId !== gamers[0]._id);
      const teammateFile = teammateTask.brief.artifacts[0];
      for (const operation of ["edit", "delete", "rename"]) {
        const forged = { ...changed };
        if (operation === "edit") forged[teammateFile] = "unauthorized source";
        else delete forged[teammateFile];
        if (operation === "rename") forged["src/support/onboarding-1/copied.jsx"] = project.files[teammateFile];
        await assert.rejects(academyAction(gamers[0], {
          teamId, action: "SAVE_PROJECT", version: project.version, files: forged,
        }), error => error.status === 403 && error.message.includes(teammateFile));
      }
      // A stale browser loses permission as soon as the stored task is handed off.
      await models.AcademyWork.updateOne({ _id: target._id }, { $set: { userId: gamers[1]._id } });
      await assert.rejects(academyAction(gamers[0], {
        teamId, action: "SAVE_PROJECT", version: project.version, files: changed,
      }), error => error.status === 403);
      await models.AcademyWork.updateOne({ _id: target._id }, { $set: { userId: gamers[0]._id } });
      await assert.rejects(academyAction(gamers[0], {
        teamId,
        action: "SAVE_PROJECT",
        version: project.version,
        files: { ...changed, "course-tests/onboarding.test.js": "// tampered" },
      }), error => error.status === 403 && /course-tests/.test(error.message));
      assert.equal((await academyProject(gamers[0], teamId)).version, project.version, "a rejected mixed save changes nothing");
      project = await academyProject(gamers[0], teamId);
      await academyAction(gamers[0], {
        teamId,
        action: "SAVE_PROJECT",
        version: project.version,
        files: changed,
      });
      project = await academyProject(gamers[0], teamId);
      const packageSource = project.files["package.json"];
      const bypassPackage = JSON.parse(packageSource);
      bypassPackage.scripts.test = "node -e \"console.log('pass')\"";
      await assert.rejects(academyAction(gamers[0], {
        teamId,
        action: "SAVE_PROJECT",
        version: project.version,
        files: {
          ...project.files,
          "package.json": JSON.stringify(bypassPackage),
        },
      }), error => error.status === 403);
      project = await academyProject(gamers[0], teamId);
      const submitted = await submit();
      assert.equal(submitted.work.state, "REVIEW");
      await assert.rejects(
        submit(),
        /changed|working|submitted|current|version/i,
      );
      const frozen = await academySubmission(cc, teamId, target._id);
      assert.equal(frozen.evidence.files[artifact], changed[artifact]);
      project = await academyProject(gamers[0], teamId);
      await assert.rejects(academyAction(gamers[0], {
        teamId,
        action: "SAVE_PROJECT",
        version: project.version,
        files: {
          ...project.files,
          [artifact]: project.files[artifact] + "\n// later shared draft",
        },
      }), error => error.status === 403 && /Read-only files/.test(error.message));
      assert.equal(
        (await academySubmission(cc, teamId, target._id)).evidence.files[
          artifact
        ],
        changed[artifact],
      );
      await assert.rejects(
        academyAction(cc, {
          teamId,
          action: "REVIEW",
          workId: target._id,
          version: submitted.work.version,
          decision: "ACCEPT",
          checks: [true],
          reason: "Reviewed this learner's evidence and code.",
        }),
        /Verify every level criterion/,
      );
      await academyAction(cc, {
        teamId,
        action: "REVIEW",
        workId: target._id,
        version: submitted.work.version,
        decision: "ACCEPT",
        checks: target.brief.requirements.map(() => true),
      });
      await models.AcademyWork.updateMany(
        { enrollmentId, level: 3, _id: { $ne: target._id } },
        {
          $set: { state: "ACCEPTED", evidence: { summary: evidence.summary } },
        },
      );
      snap = await academySnapshot(cc, teamId);
      assert.equal(snap.levels[2].complete, false);
      assert.equal(snap.levels[2].approvalPending, true);
      await approveFixtureLevel(cc, teamId, 3);
      snap = await academySnapshot(cc, teamId);
      assert.equal(snap.levels[2].complete, true);
      const rewards = await models.AcademyReward.find({ enrollmentId }).lean();
      await approveFixtureLevel(cc, teamId, 3);
      assert.deepEqual(
        await models.AcademyReward.find({ enrollmentId }).lean(),
        rewards,
      );
      assert.equal(snap.levels[3].unlocked,true,"Level 4 becomes available after all Level 3 approvals");
      await models.User.updateOne(
        { _id: gamers[0]._id },
        { $set: { energy: 3, hp: 5 } },
      );
      const originals = await models.AcademyWork.find({
        enrollmentId,
        level: 3,
        core: true,
      })
        .sort({ _id: 1 })
        .lean();
      snap = await academySnapshot(gamers[0], teamId);
      const retry = await academyAction(gamers[0], {
        teamId,
        action: "RETRY_LEVEL",
        level: 3,
        version: snap.enrollmentVersion,
      });
      assert.equal(retry.energySpent, 1);
      const copies = await models.AcademyWork.find({
        enrollmentId,
        level: 3,
        retryAttempt: retry.attempt,
      }).lean();
      assert.equal(copies.length, 9);
      assert.ok(
        copies.every((w) => w.assignmentVersion === alumniVersion && !w.core),
      );
      await academyAction(gamers[0], {
        teamId,
        action: "CANCEL_RETRY",
        level: 3,
        attempt: retry.attempt,
      });
      assert.deepEqual(
        await models.AcademyWork.find({ enrollmentId, level: 3, core: true })
          .sort({ _id: 1 })
          .lean(),
        originals,
      );
      const pending = originals.find((w) => w.userId === gamers[1]._id);
      await models.AcademyWork.updateOne(
        { _id: pending._id },
        { $set: { state: "WORKING" }, $unset: { levelReview: 1 } },
      );
      const request = {
        teamId,
        cohortId: "alpha",
        userId: gamers[1]._id,
        action: "DISCONTINUE",
        reason: "Synthetic alumni handoff verification",
        preview: true,
      };
      const preview = await teamMembershipChange(cc, request);
      assert.ok(
        preview.moves.some(
          (m) => m.id === pending._id && m.level === 3 && m.to,
        ),
      );
      await teamMembershipChange(cc, {
        ...request,
        preview: false,
        token: preview.token,
      });
      const moved = await models.AcademyWork.findById(pending._id).lean();
      assert.notEqual(moved.userId, gamers[1]._id);
      assert.equal(moved.assignmentId, pending.assignmentId);
      assert.equal(moved.originalUserId, gamers[1]._id);
      assert.ok(moved.ownershipHistory.length);
      assert.equal(
        (
          await models.AcademyWork.findById(
            originals.find(
              (w) => w.userId === gamers[1]._id && w._id !== pending._id,
            )._id,
          )
        ).state,
        "ACCEPTED",
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
