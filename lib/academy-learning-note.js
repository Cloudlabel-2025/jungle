// Preserve the learner's own text, including line breaks, without using task requirements.
export function academyLearningNote(work) {
  const evidence = work.submittedUnderstanding || work.evidence;
  return (
    [evidence?.explanation, evidence?.summary].find(
      (value) => typeof value === "string" && value.trim(),
    ) || ""
  );
}
