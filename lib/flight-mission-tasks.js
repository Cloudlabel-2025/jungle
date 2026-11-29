// Decisions are stored alongside the original answer keys, so staff can still
// review every revision. No client-provided score or success flag is trusted.
import {displayInvestigation} from "./research-investigation.js";
const prefix = "[Flight decision v1:";
const pick = (title, prompt, options, correct = [0], type = "pick") => ({ title, prompt, options, correct, type });
const order = (title, options) => pick(title, "Tap the moves in the order you would carry them out. Undo a move to change your route.", options, options.map((_, i) => i), "order");
export function missionTask(activity, variant, key) {
  if (activity.id !== "D5-F01") return null;

  if (["url", "takeaway", "reflection"].includes(key)) return null;
  const tasks = {
    frame: pick("Set your investigation target", "Choose the move that makes this case testable.", ["Identify one claim in the pinned case and decide what observation could challenge it.", "Treat the confident wording as proof that the claim is already correct.", "Change the claim whenever a test gives an inconvenient result."]),
    integrate: pick("Pack your evidence kit", "Take TWO tools that help distinguish evidence from assumption.", ["Compare the supplied observations with their source, date and conditions.", "Keep contradictory observations visible rather than discarding them.", "Count repeated AI statements as separate independent sources.", "Hide failed examples to make the explanation more convincing."], [0, 1], "multi"),
    reason: pick("Choose a reasoning route", "How will you avoid jumping to a conclusion?", ["Compare competing explanations against the clues and keep unsupported details provisional.", "Pick the first explanation that sounds familiar and stop checking.", "Assume that events happening together proves one caused the other."]),
    experiment: order("Build your test route", ["Define the claim and an observation that could disprove it.", "Choose a comparison and keep the test conditions fair.", "Run the check and record successes as well as failures.", "Compare the outcome with the prediction and revise the explanation."]),
    evidence: pick("Choose what belongs in the evidence vault", "Select TWO items you would retain for someone else to check.", ["The source or test record, including its conditions and limitations.", "Observations that contradict the preferred explanation as well as those supporting it.", "A confident conclusion with no traceable supporting record.", "Only the successful examples, with all failures removed."], [0, 1], "multi"),
    scene: pick("Recover your original mission", "Your original question is pinned beside this board. Choose how to use it.", ["Keep the same original question and compare the new investigation with the first research.", "Replace the original question so that any new answer appears to show progress.", "Ignore the original research and compare only writing length."]),
    need: pick("Choose your research objective", "Which objective would show deeper understanding?", ["Find a gap or weak assumption in my original answer and test it with a precise follow-up question.", "Ask the AI to repeat the same answer using more confident words.", "Collect the longest answer without checking whether it addresses my question."]),
    how: order("Build an explanation route", ["State the situation and the outcome the original question asks about.", "Identify the parts involved and explain how one step leads to the next.", "Check a concrete example against an independent source or observation.", "Explain where the model or analogy stops being accurate."]),
    concept: pick("Connect your flight skills", "Select TWO habits to carry into your new research.", ["Use FIRE to frame the claim, compare evidence, reason about alternatives and design a check.", "Use STORY to communicate the situation, need, mechanism, concept and limits clearly.", "Treat a familiar analogy as a complete substitute for evidence.", "Treat AI confidence as a guarantee of factual accuracy."], [0, 1], "multi"),
  };
  const task = tasks[key];
  return task ? { ...task, id: `${activity.id}/${key}`, context: "Apply this move to your pinned research question." } : null;
}
export function taskAnswer(task, selected) {
  if (!Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length || selected.some(i => !Number.isInteger(i) || !task.options[i])) throw Error("Choose valid task cards.");
  if (task.type === "order" && selected.length !== task.options.length) throw Error("Place every move on your route.");
  if (task.type === "multi" && selected.length !== task.correct.length) throw Error(`Choose ${task.correct.length} task cards.`);
  if (task.type === "pick" && selected.length !== 1) throw Error("Choose one task card.");
  return `${prefix}${task.id}:${selected.join(",")}]\n${task.title}\n${selected.map((i, n) => `${n + 1}. ${task.options[i]}`).join("\n")}`;
}
export function readTaskAnswer(task, value) {
  if (!task || typeof value !== "string" || !value.startsWith(prefix)) return null;
  const header = `${prefix}${task.id}:`;
  if (!value.startsWith(header)) throw Error("This decision belongs to another checkpoint.");
  const end = value.indexOf("]", header.length), raw = value.slice(header.length, end);
  if (end < 0 || !/^\d+(,\d+)*$/.test(raw)) throw Error("Invalid task decision.");
  const selected = raw.split(",").map(Number);
  const canonical = taskAnswer(task, selected);
  if (canonical !== value) throw Error("The task cards have changed. Choose your move again.");
  const actual = task.type === "order" ? selected : [...selected].sort((a,b)=>a-b);
  return { selected, correct: JSON.stringify(actual) === JSON.stringify(task.correct) };
}
export const isTaskAnswer = value => typeof value === "string" && value.startsWith(prefix);
export const displayTaskAnswer = value => isTaskAnswer(value) ? value.slice(value.indexOf("\n") + 1) : displayInvestigation(value);

// Permute presentation only: saved quiz answers always refer to original indices.
export function quizOptionOrder(question, questionIndex, seed) {
  let hash = 2166136261;
  for (const ch of String(seed)) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
  const count = question.options.length, first = (questionIndex + hash) % count;
  const rest = Array.from({length:count},(_,i)=>i).slice(1);
  for (let i=rest.length-1;i>0;i--) { hash=(Math.imul(hash,1664525)+1013904223)>>>0; const j=hash%(i+1); [rest[i],rest[j]]=[rest[j],rest[i]]; }
  rest.splice(first,0,0);
  return rest;
}
