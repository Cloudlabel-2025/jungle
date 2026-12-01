import test from "node:test";
import assert from "node:assert/strict";
import { EditorState, Transaction } from "@codemirror/state";
import { history, undo, redo } from "@codemirror/commands";
import {
  assessedEditorProtection,
  assessedContentAttributes,
  applicationCodeLoad,
} from "../lib/assessed-editor.js";
import {
  inputEventSignal,
  sanitizeInputCounts,
} from "../lib/assessed-input-policy.js";

function setup(options = {}) {
  const signals = [],
    config = { assessed: true, disabled: false, ...options };
  let state = EditorState.create({
    doc: "saved repair",
    extensions: [
      history(),
      assessedEditorProtection(
        () => config,
        (kind) => signals.push(kind),
      ),
    ],
  });
  return {
    signals,
    config,
    get state() {
      return state;
    },
    apply(spec) {
      state = state.update(spec).state;
    },
    get target() {
      return {
        get state() {
          return state;
        },
        dispatch(transaction) {
          state = transaction.state;
        },
      };
    },
  };
}

test("assessed document rejects pasted, dragged, cut and external replacement transactions", () => {
  const editor = setup();
  for (const userEvent of [
    "input.paste",
    "input.paste.custom",
    "input.drop",
    "delete.cut",
    "move.drop",
    "input.replace",
  ]) {
    editor.apply({
      changes: {
        from: 0,
        to: editor.state.doc.length,
        insert: "external code",
      },
      userEvent,
    });
    assert.equal(editor.state.doc.toString(), "saved repair", userEvent);
  }
  assert.equal(editor.signals.length, 6);
});

test("typing, real undo/redo, completions and IME remain usable; large edits are observed without blocking", () => {
  const editor = setup();
  editor.apply({ changes: { from: 12, insert: "!" }, userEvent: "input.type" });
  assert.equal(editor.state.doc.toString(), "saved repair!");
  assert.equal(undo(editor.target), true);
  assert.equal(editor.state.doc.toString(), "saved repair");
  assert.equal(redo(editor.target), true);
  assert.equal(editor.state.doc.toString(), "saved repair!");
  editor.apply({
    changes: { from: 0, insert: "தமிழ்".repeat(60) },
    userEvent: "input.type.compose",
  });
  assert.equal(editor.signals.length, 0);
  editor.apply({
    changes: { from: 0, insert: "x".repeat(250) },
    userEvent: "input.complete",
  });
  assert.equal(editor.state.doc.sliceString(0, 250), "x".repeat(250));
  assert.deepEqual(editor.signals, ["LARGE_EDIT"]);
});

test("application draft loads and resets bypass input controls without producing review signals", () => {
  const editor = setup({ disabled: true });
  editor.apply({
    changes: { from: 0, insert: "cannot change sealed code" },
    userEvent: "input.type",
  });
  assert.equal(editor.state.doc.toString(), "saved repair");
  const loaded = "restored starter\n".repeat(50);
  editor.apply({
    changes: { from: 0, to: 12, insert: loaded },
    annotations: [applicationCodeLoad.of(true), Transaction.remote.of(true)],
  });
  assert.equal(editor.state.doc.toString(), loaded);
  assert.deepEqual(editor.signals, []);
  editor.config.disabled = false;
  editor.config.assessed = false;
  editor.apply({
    changes: { from: 0, insert: "shared studio paste" },
    userEvent: "input.paste",
  });
  assert.ok(editor.state.doc.toString().startsWith("shared studio paste"));
  assert.deepEqual(editor.signals, []);
});

test("clipboard paths and synthetic replacement are restricted without blocking AltGraph, IME, native keyboard replacements or save/undo shortcuts", () => {
  for (const inputType of [
    "insertFromPaste",
    "insertFromPasteAsQuotation",
    "insertFromYank",
    "insertFromDrop",
    "deleteByDrag",
    "deleteByCut",
    "insertReplacementText",
  ])
    assert.ok(
      inputEventSignal({ type: "beforeinput", inputType, isTrusted: false }),
      inputType,
    );
  assert.equal(
    inputEventSignal({
      type: "beforeinput",
      inputType: "insertReplacementText",
      isTrusted: true,
    }),
    null,
  );
  assert.equal(
    inputEventSignal({
      type: "beforeinput",
      inputType: "insertReplacementText",
      isComposing: true,
    }),
    null,
  );
  assert.equal(
    inputEventSignal(
      { type: "beforeinput", inputType: "insertReplacementText" },
      true,
    ),
    null,
  );
  assert.equal(
    inputEventSignal({
      type: "beforeinput",
      inputType: "insertCompositionText",
    }),
    null,
  );
  for (const key of ["s", "z", "y"])
    assert.equal(
      inputEventSignal({ type: "keydown", ctrlKey: true, key }),
      null,
    );
  assert.equal(
    inputEventSignal({
      type: "keydown",
      ctrlKey: true,
      altKey: true,
      key: "c",
    }),
    null,
  );
  assert.equal(
    inputEventSignal({ type: "keydown", ctrlKey: true, key: "v" }),
    "PASTE_BLOCKED",
  );
  assert.equal(
    inputEventSignal({ type: "keydown", shiftKey: true, key: "Insert" }),
    "PASTE_BLOCKED",
  );
  assert.equal(
    inputEventSignal({ type: "keydown", shiftKey: true, key: "Delete" }),
    "CUT_BLOCKED",
  );
  assert.equal(inputEventSignal({ type: "copy" }), "COPY_BLOCKED");
});

test("writing-assistant opt-outs are scoped to assessed fields; review payloads accept only bounded action counts", () => {
  const attrs = assessedContentAttributes(true, "camp.html");
  assert.equal(attrs.spellcheck, "false");
  assert.equal(attrs["data-enable-grammarly"], "false");
  assert.equal(
    assessedContentAttributes(false, "studio.js")["data-enable-grammarly"],
    undefined,
  );
  assert.deepEqual(sanitizeInputCounts({ PASTE_BLOCKED: 3, LARGE_EDIT: 1 }), {
    PASTE_BLOCKED: 3,
    LARGE_EDIT: 1,
  });
  for (const value of [
    null,
    [],
    {},
    { PASTE_BLOCKED: 101 },
    { PASTE_BLOCKED: -1 },
    { PASTE_BLOCKED: 1.5 },
    { clipboard: "private content" },
  ])
    assert.throws(() => sanitizeInputCounts(value));
});
