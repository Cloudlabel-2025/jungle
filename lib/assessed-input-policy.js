// Signals describe observed editor actions, not extension detection or cheating.
export const inputSignalLabels = {
  COPY_BLOCKED: "Copy blocked",
  CUT_BLOCKED: "Cut blocked",
  PASTE_BLOCKED: "Paste blocked",
  DROP_BLOCKED: "Code dragging blocked",
  REPLACEMENT_BLOCKED: "External replacement blocked",
  LARGE_EDIT: "Large edit observed",
};
export const inputPolicyMessage = (kind) =>
  ({
    COPY_BLOCKED:
      "Copying is disabled for this assessed code. Your work is still here.",
    CUT_BLOCKED:
      "Cutting is disabled. Use Backspace or Delete to edit your repair.",
    PASTE_BLOCKED:
      "Pasting is disabled for this task. Type your repair in the editor.",
    DROP_BLOCKED: "Dragging code is disabled. Type your changes in the editor.",
    REPLACEMENT_BLOCKED:
      "External replacement text is restricted. Disable writing assistants for this site and type your repair here.",
    LARGE_EDIT:
      "A large edit was observed. This is a review signal, not a failed task.",
  })[kind];

export function inputEventSignal(event, composing = false) {
  if (event.type === "keydown") {
    const key = String(event.key).toLowerCase();
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      if (key === "c" || key === "insert") return "COPY_BLOCKED";
      if (key === "x") return "CUT_BLOCKED";
      if (key === "v") return "PASTE_BLOCKED";
    }
    if (event.shiftKey && !event.ctrlKey && !event.metaKey) {
      if (key === "insert") return "PASTE_BLOCKED";
      if (key === "delete") return "CUT_BLOCKED";
    }
    return null;
  }
  const direct = {
    copy: "COPY_BLOCKED",
    cut: "CUT_BLOCKED",
    paste: "PASTE_BLOCKED",
    dragstart: "DROP_BLOCKED",
    drop: "DROP_BLOCKED",
  };
  if (direct[event.type]) return direct[event.type];
  if (event.type !== "beforeinput") return null;
  if (
    [
      "insertFromPaste",
      "insertFromPasteAsQuotation",
      "insertFromYank",
    ].includes(event.inputType)
  )
    return "PASTE_BLOCKED";
  if (["insertFromDrop", "deleteByDrag"].includes(event.inputType))
    return "DROP_BLOCKED";
  if (event.inputType === "deleteByCut") return "CUT_BLOCKED";
  // Native IME, dictation and mobile-keyboard replacements remain usable.
  if (
    event.inputType === "insertReplacementText" &&
    !event.isTrusted &&
    !event.isComposing &&
    !composing
  )
    return "REPLACEMENT_BLOCKED";
  return null;
}

export function sanitizeInputCounts(counts) {
  if (!counts || typeof counts !== "object" || Array.isArray(counts))
    throw Error("Invalid input signal counts.");
  const entries = Object.entries(counts);
  if (!entries.length || entries.length > Object.keys(inputSignalLabels).length)
    throw Error("Invalid input signal counts.");
  for (const [kind, count] of entries)
    if (
      !Object.hasOwn(inputSignalLabels, kind) ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 100
    )
      throw Error("Invalid input signal counts.");
  return Object.fromEntries(entries);
}
