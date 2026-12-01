import { taskGuidanceFor } from "./academy-task-guidance.js";
// Authored clues describe concepts, never reference answers or missing positions.
export function conversationPlayer(player, workspacePlayer) {
  if (!player) return workspacePlayer;
  const playerId = player._id || player.id,
    workspaceId = workspacePlayer?._id || workspacePlayer?.id;
  if (!playerId || !workspaceId || String(playerId) !== String(workspaceId))
    return player;
  return {
    ...workspacePlayer,
    ...player,
    avatar: player.avatar || workspacePlayer.avatar,
  };
}

export function conversationExpression({
  kind,
  reply = "start",
  tier = 0,
  step = 0,
  stale = false,
} = {}) {
  if (stale || kind === "request-error")
    return { mood: "reassuring", label: "We've got time to investigate" };
  if (kind === "input-policy")
    return { mood: "reassuring", label: "Your work is safe" };
  if (kind === "walkthrough")
    return [
      { mood: "wave", label: "Welcome aboard" },
      { mood: "curious", label: "Let's explore" },
      { mood: "thinking", label: "Watch what happens" },
      { mood: "determined", label: "Follow the evidence" },
      { mood: "cheer", label: "You've got this" },
    ][Math.min(4, Math.max(0, step))];
  if (reply === "locate")
    return { mood: "determined", label: "Let's trace it" };
  if (reply === "clue")
    return tier > 0
      ? { mood: "thinking", label: "Thinking it through" }
      : { mood: "curious", label: "A little curiosity" };
  if (reply === "finish")
    return { mood: "determined", label: "One step at a time" };
  if (kind === "celebrate")
    return { mood: "celebrate", label: "Mission cleared" };
  if (kind === "passed") return { mood: "cheer", label: "Nice work" };
  if (kind === "failed")
    return { mood: "reassuring", label: "Let's try another angle" };
  return { mood: "wave", label: "Here with you" };
}
const clues = [
  [
    /\.html$/,
    [
      "A screen can look right while one of its controls is disconnected. What happens when you try the action the mission describes?",
      "Think of the label, control and browser handler as a chain. Compare what each link expects from the next.",
      "Read the screen's structure alongside Required output. Check how controls are identified and how the page connects to its behaviour.",
    ],
  ],
  [
    /\.css$/,
    [
      "Try changing the preview width or using the keyboard. Is the screen giving you the same clues in both cases?",
      "Look at how layout and focus rules work together. A rule can be present without reaching the element you expect.",
      "Compare the supplied responsive and focus styles with the screen behaviour. Follow the selector before changing its declarations.",
    ],
  ],
  [
    /public\/.*\.js$/,
    [
      "Follow one user action. At what point does the screen stop responding the way you expected?",
      "Trace the input through the event, validation and request, then back into the displayed result. Keep an eye on where the value changes shape.",
      "Read the browser handler beside the API contract. Compare what leaves the screen with what comes back, including an invalid input.",
    ],
  ],
  [
    /server\/model\.js$/,
    [
      "The screen may accept a value that the storage layer should refuse. Which boundary is responsible for deciding?",
      "Compare a valid record with one just outside the allowed limits. Think about where those limits should remain true even without the screen.",
      "Read the schema against Required output. Trace what is required, what shape a value has and who owns the record.",
    ],
  ],
  [
    /server\/database\.js$/,
    [
      "A data path has more than one mode. Does each mode still keep the same promises to its caller?",
      "Follow how the storage mode is selected and how readiness is reported. Consider what should happen when a connection cannot be made.",
      "Compare the connection lifecycle and returned storage operations with the repository contract. Use disposable practice data when testing.",
    ],
  ],
  [
    /server\/repository\.js$/,
    [
      "Two people can ask for similar data. What should keep their records separate?",
      "Trace one record through create, list and update. At which boundary must its owner still matter?",
      "Inspect how records are selected before they are returned or changed. Compare an owner's request with another owner's request.",
    ],
  ],
  [
    /server\/.*\.js$/,
    [
      "Follow a request from arrival to response. Which step might be skipped even though the route still exists?",
      "Think about the order: reading the request, identifying its owner, checking its values and producing the response. Does each stage receive what it needs?",
      "Compare a valid request, an invalid request and a request from another owner. Trace where their outcomes should diverge.",
    ],
  ],
];

export function conversationFailures(work, result) {
  return (result?.checks || [])
    .filter((check) => !check.passed)
    .flatMap((check) =>
      check.errors?.length
        ? check.errors.map((error) => ({
            file: error.file,
            label: check.label,
            syntax: error.field === "File syntax",
          }))
        : [{ label: check.label }],
    )
    .filter(
      (item) =>
        !item.file || Object.hasOwn(work.puzzle?.files || {}, item.file),
    );
}

export function foundationClue(work, result, tier = 0, index = 0) {
  const failures = conversationFailures(work, result);
  const item = failures[index % Math.max(1, failures.length)];
  const taskGuide = work.puzzle?.guidance || taskGuidanceFor(work);
  const assignedFile =
    work.puzzle?.guidance?.file || work.puzzle?.affectedFiles?.[0];
  const file =
    item?.file ||
    (!result || (item && taskGuide && item.label === taskGuide.title)
      ? assignedFile
      : undefined);
  const level = Math.min(2, Math.max(0, tier));
  const ownTask = Boolean(taskGuide && file === assignedFile);
  const hints = item?.syntax
    ? [
        "One file couldn't be read as source yet. Look for a statement whose boundary feels incomplete.",
        "Trace the surrounding quotes, brackets and statement boundaries. Read the neighbouring statements as one flow.",
        "Inspect the syntax in the affected file before investigating its behaviour. Runtime logs can help you narrow the parse failure.",
      ]
    : ownTask
      ? taskGuide.clues
      : clues.find(([pattern]) => pattern.test(file || ""))?.[1] || [
          "Compare one observed behaviour with Required output. What is the smallest difference you can reproduce?",
          "Follow that difference across the screen, API and storage layers. Test one assumption at a time.",
          "Use the failed check as a boundary to investigate. Keep the supplied setup, fictional fixtures and tests intact while tracing the application.",
        ];
  return {
    text:
      ownTask && item?.syntax
        ? `${work.puzzle?.title || work.assignmentId}: ${hints[level]}`
        : hints[level],
    file,
    total: failures.length,
    label: item?.label,
  };
}

export function foundationFeedbackKey(result, files) {
  let hash = 2166136261;
  const source = JSON.stringify([
    result?.passed,
    result?.checks?.map((check) => [
      check.label,
      check.passed,
      check.errors?.map((error) => error.file),
    ]),
    files,
  ]);
  for (let i = 0; i < source.length; i++)
    hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
  return hash >>> 0;
}
