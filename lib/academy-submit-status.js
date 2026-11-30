export function repairSubmissionStatus(result, explanation = "", busy = false) {
  if (busy) return { ready: false, message: "Saving or checking your work…" };
  if (!result)
    return {
      ready: false,
      message: "Run checks on your current code before submitting.",
    };
  const failed = (result.checks || []).filter((check) => !check.passed);
  if (!result.passed)
    return {
      ready: false,
      message: `Fix ${failed.length || "the"} failed check${failed.length === 1 ? "" : "s"}, then run checks again.`,
    };
  const length = explanation.trim().length;
  if (length < 30)
    return {
      ready: false,
      message: `Checks passed. Add ${30 - length} more character${30 - length === 1 ? "" : "s"} to your explanation to submit.`,
    };
  return {
    ready: true,
    message:
      "All checks passed and your explanation is ready. Click Complete to submit.",
  };
}
