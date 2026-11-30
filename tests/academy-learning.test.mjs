import test from "node:test";
import assert from "node:assert/strict";
import { transform } from "esbuild";
import { learningCatalog } from "../lib/academy-learning-catalog.js";
import {
  learningVersion,
  individualRoles,
  individualRole,
  foundationLevels,
} from "../lib/academy-foundation.js";
import { academyLevels } from "../lib/academy-curriculum.js";
import {
  foundationReference,
  foundationFiles,
  checkFoundation,
  publicFoundation,
} from "../lib/academy-foundation-project.js";
import { playerLevelGuide } from "../lib/academy-player-guide.js";

test("the teaching order has 25 unique objectives per level, ten React tasks and stable pair rotation", async () => {
  assert.equal(learningCatalog.length, 50);
  const seen = new Set();
  for (const level of [1, 2]) {
    const rows = learningCatalog.filter((row) => row.level === level);
    for (const role of individualRoles)
      assert.equal(rows.filter((row) => row.role === role).length, 5);
    let common;
    for (let slot = 0; slot < 5; slot++)
      for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
        const work = {
            assignmentVersion: learningVersion,
            enrollmentId: "same-code",
            level,
            slot,
            taskIndex,
            missionRole: individualRole(level, taskIndex, slot),
            seed: `${slot}-${taskIndex}`,
          },
          ref = foundationReference(work),
          pub = publicFoundation(work);
        assert.ok(!seen.has(ref.task.id), ref.task.id);
        seen.add(ref.task.id);
        const files = { ...ref.files };
        delete files["public/assignment.json"];
        common ??= files;
        assert.deepEqual(files, common);
        assert.equal(checkFoundation(work, ref.files).passed, true);
        const starter = foundationFiles(work);
        assert.equal(checkFoundation(work, starter).passed, false);
        assert.deepEqual(
          Object.keys(starter).filter(
            (path) => starter[path] !== ref.files[path],
          ),
          [ref.task.file],
        );
        assert.equal(
          ref.files[ref.task.file].split("\n").length -
            starter[ref.task.file].split("\n").length,
          level === 1 ? 2 : 3,
        );
        assert.equal(
          pub.roleLabel.includes("Node.js"),
          level === 2 && ref.task.role === "BACKEND",
        );
        if (slot === 0 && taskIndex === 0) {
          const pkg = JSON.parse(files["package.json"]);
          assert.equal(Boolean(pkg.dependencies.react), level === 2);
          for (const [path, source] of Object.entries(files))
            if (/\.(js|jsx)$/.test(path))
              await transform(source, {
                loader: path.endsWith(".jsx") ? "jsx" : "js",
              });
        }
      }
    if (level === 1) {
      assert.ok(rows.some((row) => row.kind === "html"));
      assert.ok(rows.some((row) => row.kind === "css"));
      assert.equal(
        rows.some(
          (row) => row.kind === "react" || row.source.includes("from 'node:"),
        ),
        false,
      );
    }
  }
  assert.equal(seen.size, 50);
  assert.equal(
    learningCatalog.filter((row) => row.kind === "react").length,
    10,
  );
  for (let slot = 0; slot < 5; slot++)
    for (let step = 0; step < 10; step += 2)
      assert.equal(
        individualRole(step < 5 ? 1 : 2, step % 5, slot),
        individualRole(step + 1 < 5 ? 1 : 2, (step + 1) % 5, slot),
      );
  const levels = foundationLevels(academyLevels, learningVersion);
  assert.ok(!levels[0].skills.includes("Node.js"));
  assert.ok(levels[1].skills.includes("React"));
  assert.ok(
    playerLevelGuide(1, "academy", learningVersion)
      .steps.join(" ")
      .includes("Express"),
  );
  assert.ok(
    playerLevelGuide(2, "academy", learningVersion)
      .steps.join(" ")
      .includes("React"),
  );
});
