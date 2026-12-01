import { Annotation, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { inputEventSignal } from "./assessed-input-policy.js";

// Internal application loads/resets are explicitly annotated. This distinction
// protects drafts; it is not a security boundary against privileged extensions.
export const applicationCodeLoad = Annotation.define();
export function assessedEditorProtection(current, report) {
  return [
    EditorState.transactionFilter.of((transaction) => {
      if (
        !transaction.docChanged ||
        transaction.annotation(applicationCodeLoad)
      )
        return transaction;
      if (current().disabled) return [];
      if (!current().assessed) return transaction;
      const blocked = [
        ["input.paste", "PASTE_BLOCKED"],
        ["input.drop", "DROP_BLOCKED"],
        ["delete.cut", "CUT_BLOCKED"],
        ["move.drop", "DROP_BLOCKED"],
        ["input.replace", "REPLACEMENT_BLOCKED"],
      ].find(([event]) => transaction.isUserEvent(event));
      if (blocked) {
        report(blocked[1]);
        return [];
      }
      // Large typing, search/replace and completion edits can be legitimate.
      // Observe them without blocking, inspecting contents or applying penalties.
      if (
        !transaction.isUserEvent("undo") &&
        !transaction.isUserEvent("redo") &&
        !transaction.isUserEvent("input.type.compose")
      ) {
        let inserted = 0;
        transaction.changes.iterChanges((_a, _b, _c, _d, text) => {
          inserted += text.length;
        });
        if (inserted >= 200) report("LARGE_EDIT");
      }
      return transaction;
    }),
    EditorView.domEventHandlers(
      Object.fromEntries(
        [
          "copy",
          "cut",
          "paste",
          "dragstart",
          "dragover",
          "drop",
          "keydown",
          "beforeinput",
        ].map((name) => [
          name,
          (event, view) => {
            if (!current().assessed) return false;
            if (name === "dragover") {
              event.preventDefault();
              return true;
            }
            const kind = inputEventSignal(event, view.composing);
            if (!kind) return false;
            event.preventDefault();
            report(kind);
            return true;
          },
        ]),
      ),
    ),
  ];
}

export function assessedContentAttributes(assessed, path) {
  return {
    "aria-label": `Edit ${path}`,
    draggable: "false",
    ...(assessed
      ? {
          spellcheck: "false",
          autocorrect: "off",
          autocapitalize: "off",
          autocomplete: "off",
          // Advisory opt-outs only. Managed-browser policy supplies enforcement.
          "data-gramm": "false",
          "data-gramm_editor": "false",
          "data-enable-grammarly": "false",
          "data-lt-active": "false",
          style: "-webkit-user-drag:none;",
        }
      : {}),
  };
}
