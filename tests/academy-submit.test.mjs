import test from "node:test";
import assert from "node:assert/strict";
import { referencePuzzle, checkInvestigation } from "../lib/academy-puzzles.js";
import {
  foundationReference,
  checkFoundation,
} from "../lib/academy-foundation-project.js";
import { repairSubmissionStatus } from "../lib/academy-submit-status.js";

const screenshot = `<section class="camp">
<h1>Trail camp</h1>
<label for="resource-4">Resource URL</label>
<input
  id="resource-4" name="url" />
<button type="button">Join Trail camp</button>
<output aria-live="polite">Ready to explore</output>
</section>`;
test("the screenshot identifies the two unmet requirements without blaming its correct label or exposing missing positions", () => {
  const result = checkInvestigation({ level: 1, slot: 4 }, screenshot);
  assert.equal(result.passed, false);
  assert.deepEqual(
    result.checks.filter((c) => !c.passed).map((c) => c.label),
    ["Supporting paragraph", "Required url input"],
  );
  assert.match(
    result.checks.find((c) => c.label === "Required url input").message,
    /name attribute does not/,
  );
  assert.ok(!JSON.stringify(result).includes("lineNumber"));
});
test("a corrected screenshot, multiline inputs, extra names, comments and browser-equivalent HTML all pass", () => {
  const repaired = screenshot
    .replace("<label", "<p>Join your expedition crew.</p>\n<label")
    .replace(
      'id="resource-4" name="url"',
      'required type="url"\n id="resource-4" name="url"',
    );
  assert.equal(
    checkInvestigation({ level: 1, slot: 4 }, repaired).passed,
    true,
  );
  for (let slot = 0; slot < 5; slot++) {
    const source = referencePuzzle(1, slot)
      .lines.join("\n")
      .replace("<input ", '<!-- investigate -->\n<input\n name="response"\n ')
      .replace(" required>", ' required="required" />')
      .replace("Join your expedition crew.", "Join&#32;your expedition crew.");
    assert.equal(checkInvestigation({ level: 1, slot }, source).passed, true);
    for (const broken of [
      source.replace(/ required="required"/, " disabled"),
      source.replace('class="camp"', 'class="camp" hidden'),
      source + "<script>throw new Error()</script>",
      source.replace(/<p>.*?<\/p>/, ""),
    ]) {
      assert.equal(
        checkInvestigation({ level: 1, slot }, broken).passed,
        false,
      );
    }
  }
});
test("new foundation HTML checks also accept void-tag spelling, attribute order and class order without accepting incomplete controls", () => {
  for (const level of [1, 2]) {
    const work = {
      level,
      slot: 4,
      taskIndex: 0,
      originalUserId: "format-student",
      seed: "format-seed",
      missionRole: "FRONTEND",
    };
    const files = foundationReference(work).files;
    files["public/index.html"] = files["public/index.html"]
      .replace('class="row g-4"', 'class="g-4 row"')
      .replace(/<input ([^>]+)>/g, "<input\n $1\n />")
      .replace("<main ", "<!-- normal HTML formatting -->\n<main ");
    assert.equal(checkFoundation(work, files).passed, true);
    files["public/index.html"] = files["public/index.html"].replace(
      " required",
      "",
    );
    assert.equal(checkFoundation(work, files).passed, false);
  }
});
test("submission status explains every disabled state and enables valid work after the explanation", () => {
  const failed = checkInvestigation({ level: 1, slot: 4 }, screenshot);
  assert.match(
    repairSubmissionStatus(null, "A long explanation explaining the repair.")
      .message,
    /Run checks/,
  );
  assert.match(
    repairSubmissionStatus(failed, "A long explanation explaining the repair.")
      .message,
    /2 failed checks/,
  );
  assert.equal(
    repairSubmissionStatus(failed, "A long explanation explaining the repair.")
      .ready,
    false,
  );
  assert.match(
    repairSubmissionStatus({ passed: true, checks: [] }, "Short").message,
    /25 more/,
  );
  assert.equal(
    repairSubmissionStatus(
      { passed: true },
      "A sufficiently detailed explanation of this repaired behaviour.",
    ).ready,
    true,
  );
  assert.equal(
    repairSubmissionStatus(
      { passed: true },
      "A sufficiently detailed explanation of this repaired behaviour.",
      true,
    ).ready,
    false,
  );
});
