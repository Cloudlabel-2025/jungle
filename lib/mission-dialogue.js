import {
  foundationRoleLabels,
  teamFoundationVersion,
} from "./academy-foundation.js";

// Authored dialogue uses observed results only. It never invents a test pass,
// spends energy, changes progress or sends code to an AI service.
export function missionDialogue(
  work,
  {
    topic = "brief",
    step = 0,
    result,
    busy = false,
    explanation = "",
    level,
    cue,
  } = {},
) {
  const puzzle = work.puzzle || {},
    foundation = work.kind === "FOUNDATION",
    build = work.kind === "BUILD";
  const title =
    puzzle.title || work.feature || level?.name || "Our next mission";
  const role =
    puzzle.roleLabel ||
    foundationRoleLabels[work.missionRole] ||
    level?.skills ||
    (puzzle.language === "html"
      ? "HTML investigation"
      : "JavaScript investigation");
  const goal =
    puzzle.goal ||
    level?.mission ||
    "Investigate the task, build your solution and verify what works.";
  const requirements = puzzle.requirements || level?.criteria || [goal];
  const pages = {
    brief: [
      { text: `We've reached ${title}. ${goal}`, mood: "wave" },
      {
        text: `Our responsibility is ${role}. ${foundation ? (work.assignmentVersion === teamFoundationVersion ? "We have five different responsibilities, one for each task. Our private repairs join the shared team build after successful submission." : "We have five individual tasks in this level. Our responsibility rotates after every two tasks across Levels 1 and 2.") : "Let's focus on our own saved assignment and help the crew move forward."}`,
        mood: "ready",
      },
      {
        text: build
          ? "Let's build in the project studio, save our contribution, then bring real test evidence back for review."
          : "Let's inspect the evidence, repair the code and run checks. We can work at our own pace; our saved progress stays with this task.",
        mood: "determined",
      },
    ],
    investigate: (foundation
      ? [
          "Let's reproduce the problem before changing anything. Read the project files and compare the application with our mission checklist.",
          "Follow one action from its HTML control into browser JavaScript, then through the Express route and repository to the schema. Our responsibility tells us which layer to investigate first.",
          "The missing statements aren't marked. Use the failed checks and file markers as evidence. They describe unmet requirements without giving away missing-line positions.",
          "Run app opens our private practice app. Test runtime checks behaviour in the isolated runner. Check solution validates the current code for submission.",
        ]
      : build
        ? [
            "Let's read the mission criteria and choose a small, testable change in our feature.",
            "Build in the project studio and save the contribution. Our submission needs evidence from that saved source.",
            "Describe what works, include actual test results and repository details, then submit for our Guide to verify.",
          ]
        : [
            "Let's compare the code and preview with the mission requirements. A screen can look nearly correct while a required attribute or behaviour is still missing.",
            "Follow the structure and trace the input and output. Type our own repair, then run checks to see what still needs attention.",
            "When the checks pass, explain what changed and why, then complete the repair. Editing the code means we need fresh checks.",
          ]
    ).map((text) => ({ text, mood: "determined" })),
    checklist: requirements.map((text, index) => ({
      text: `Mission requirement ${index + 1}: ${text}`,
      mood: "ready",
    })),
    reflect: [
      {
        text: build
          ? "Let's explain our feature and how we tested it. Our Guide needs real evidence from the saved project."
          : `Let's tell the story of our repair: what was broken, how we investigated it and why the change works. ${explanation.trim().length >= 30 ? "Our explanation is ready for submission." : `${30 - explanation.trim().length} more characters are needed for the explanation.`}`,
        mood: "ready",
      },
    ],
  };
  if (busy)
    return {
      title,
      role,
      text: "I'm securing our progress or checking our work. Give me a moment—we'll continue right here.",
      mood: "determined",
      page: 1,
      total: 1,
      topic: "working",
    };
  if (cue?.targetWorkId === work._id)
    return {
      title,
      role,
      text: `We cleared ${cue.taskName}! ${cue.reward ? `We earned ${cue.reward.xp} XP and ${cue.reward.trophies} trophies. ` : ""}${cue.role && cue.role !== work.missionRole ? `We're switching to ${role} now. ` : ""}Let's take on our next task.`,
      mood: "celebrate",
      page: 1,
      total: 1,
      topic: "celebration",
    };
  if (work.state === "ACCEPTED")
    return {
      title,
      role,
      text: "Our work is accepted. Nice job! We can inspect the saved result here or continue the next available mission.",
      mood: "celebrate",
      page: 1,
      total: 1,
      topic: "accepted",
    };
  if (build && work.state === "REVIEW")
    return {
      title,
      role,
      text: "Our saved feature has been submitted. Our Guide will verify the source and evidence. We can inspect our submission while we wait for the result.",
      mood: "determined",
      page: 1,
      total: 1,
      topic: "review",
    };
  const failures = (result?.checks || [])
    .filter((check) => !check.passed)
    .flatMap((check) =>
      check.errors?.length
        ? check.errors
        : [
            {
              field: check.target?.field || check.label,
              message: check.message,
              details: check.details,
            },
          ],
    );
  pages.status = build
    ? [
        {
          text:
            work.review?.decision === "RETURN"
              ? `Our Guide has asked us to revise the feature. ${work.review.reason || "Let's inspect the review feedback, update the project and submit fresh evidence."}`
              : "Let's save our feature in the project studio, record the actual test results and submit the saved source for our Guide to review.",
          mood: work.review?.decision === "RETURN" ? "sad" : "ready",
        },
      ]
    : !result
      ? [
          {
            text: "We haven't checked this edit yet. When we're ready, use Run checks. I'll help us understand any unmet requirements.",
            mood: "ready",
          },
        ]
      : result.passed
        ? [
            {
              text:
                explanation.trim().length >= 30
                  ? "Our checks passed and our explanation is ready. Let's complete the task when we're happy with the repair."
                  : "Our checks passed! Now let's explain what we repaired and why. Then we can complete this task.",
              mood: "cheer",
            },
          ]
        : failures.map((error) => ({
            text: `We found something to investigate: ${error.field}. ${error.details?.found || error.message || "This requirement hasn't passed yet."} ${error.details?.fix || "Let's inspect the marked field or file, make the repair and run checks again."}`,
            mood: "sad",
          }));
  const selected = pages[topic]?.length ? pages[topic] : pages.brief,
    index = Math.min(Math.max(step, 0), selected.length - 1);
  return {
    title,
    role,
    ...selected[index],
    page: index + 1,
    total: selected.length,
    topic,
  };
}
