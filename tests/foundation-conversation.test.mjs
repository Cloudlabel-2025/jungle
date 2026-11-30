import test from "node:test";
import assert from "node:assert/strict";
import {
  foundationClue,
  conversationFailures,
  foundationFeedbackKey,
  conversationPlayer,
  conversationExpression,
} from "../lib/foundation-conversation.js";
import { defaultAvatar } from "../lib/avatar.js";
import { stickerSvg } from "../lib/avatar-stickers.js";

test("each player retains their own customization, including when a matching workspace has the complete profile", () => {
  const avatar = {
    ...defaultAvatar("female"),
    skin: "#653d2c",
    hair: "braids",
    outfit: "sari",
    topColor: "#795d9b",
  };
  const workspace = { _id: "own", name: "Explorer", avatar },
    before = structuredClone(workspace);
  assert.equal(conversationPlayer({ _id: "own" }, workspace).avatar, avatar);
  assert.equal(
    conversationPlayer({ _id: "someone-else" }, workspace).avatar,
    undefined,
    "Never borrow another player's likeness",
  );
  const selected = {
    ...defaultAvatar(),
    skin: "#43291f",
    hair: "curls",
    outfit: "hoodie",
  };
  assert.equal(
    conversationPlayer({ _id: "own", avatar: selected }, workspace).avatar,
    selected,
    "Explicit player customization wins",
  );
  const rendered = ["thinking", "curious", "reassuring"].map((mood) =>
    stickerSvg(avatar, { mood, profile: false }),
  );
  assert.equal(
    new Set(rendered).size,
    3,
    "Expressions must produce visibly distinct facial geometry",
  );
  rendered.forEach((svg) => {
    for (const color of [avatar.skin, avatar.topColor, avatar.hairColor])
      assert.ok(svg.includes(color));
    assert.doesNotMatch(svg, /undefined|NaN|sticker-tear/);
  });
  assert.deepEqual(
    workspace,
    before,
    "Rendering expressions never rewrites the profile",
  );
});

test("expressions follow the conversation rather than staying celebratory through a hint or technical failure", () => {
  assert.equal(conversationExpression({ kind: "failed" }).mood, "reassuring");
  assert.equal(
    conversationExpression({ kind: "failed", reply: "clue" }).mood,
    "curious",
  );
  assert.equal(
    conversationExpression({ kind: "failed", reply: "clue", tier: 1 }).mood,
    "thinking",
  );
  assert.equal(
    conversationExpression({ kind: "celebrate", reply: "locate" }).mood,
    "determined",
  );
  assert.equal(conversationExpression({ kind: "passed" }).mood, "cheer");
  assert.equal(conversationExpression({ kind: "celebrate" }).mood, "celebrate");
  assert.equal(
    conversationExpression({ kind: "passed", stale: true }).mood,
    "reassuring",
  );
  assert.equal(
    conversationExpression({ kind: "request-error" }).mood,
    "reassuring",
  );
  assert.equal(
    conversationExpression({ kind: "walkthrough", step: 0 }).mood,
    "wave",
  );
  assert.equal(
    conversationExpression({ kind: "walkthrough", step: 2 }).mood,
    "thinking",
  );
});

test("clues follow the actual failing layer, remain bounded and never publish a repair", () => {
  const files = {
      "server/repository.js": "owner code",
      "public/app.js": "browser code",
    },
    work = { puzzle: { files } };
  const result = {
    passed: false,
    checks: [
      {
        label: "Data",
        passed: false,
        errors: [
          {
            file: "server/repository.js",
            line: 42,
            expected: "return referenceSolution;",
          },
          { file: "../../secret" },
        ],
      },
      { label: "Browser", passed: true, errors: [{ file: "public/app.js" }] },
    ],
  };
  assert.equal(conversationFailures(work, result).length, 1);
  for (const tier of [0, 1, 2, 99]) {
    const clue = foundationClue(work, result, tier);
    assert.equal(clue.file, "server/repository.js");
    assert.doesNotMatch(
      clue.text,
      /referenceSolution|42|return |owner code|browser code/,
    );
    assert.match(clue.text, /record|owner/);
  }
  assert.equal(
    foundationClue(work, result, 2).text,
    foundationClue(work, result, 99).text,
  );
  assert.equal(
    foundationClue(work, {
      passed: false,
      checks: [
        {
          passed: false,
          errors: [{ file: "public/app.js", field: "File syntax" }],
        },
      ],
    }).text.includes("couldn't be read"),
    true,
  );
});

test("feedback identity changes when code or check outcomes change, without mutating work", () => {
  const result = {
      passed: false,
      checks: [
        { label: "API", passed: false, errors: [{ file: "server/app.js" }] },
      ],
    },
    files = { "server/app.js": "original" },
    before = structuredClone({ result, files });
  assert.equal(
    foundationFeedbackKey(result, files),
    foundationFeedbackKey(structuredClone(result), { ...files }),
  );
  assert.notEqual(
    foundationFeedbackKey(result, files),
    foundationFeedbackKey(result, { "server/app.js": "new edit" }),
  );
  assert.notEqual(
    foundationFeedbackKey(result, files),
    foundationFeedbackKey({ passed: true, checks: [] }, files),
  );
  assert.deepEqual({ result, files }, before);
});
