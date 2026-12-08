import {
  foundationPrerequisite,
  foundationTaskPosition,
} from "./academy-foundation.js";
import { projectTaskPosition } from "./academy-workspace.js";
import { preferredAcademyWork } from "./academy-navigation.js";

// Used by normal cancellation and scoped operator recovery. Original assignments
// are never rewritten: only the selected voluntary retry is retired.
export function academyRetryCancellationPlan(
  works,
  { userId, level, attempt, paidAttempts = [] },
) {
  const active = works.filter((w) => !w.archivedAt);
  const rows = active.filter(
    (w) =>
      w.userId === userId && w.level === level && w.retryAttempt === attempt,
  );
  if (!Number.isInteger(attempt) || attempt < 1)
    throw Object.assign(Error("Choose an active retry to quit."), {
      status: 400,
    });
  if (!rows.length)
    throw Object.assign(
      Error(
        "This retry was already quit or is no longer active. Refresh saved status.",
      ),
      { status: 409 },
    );
  if (
    paidAttempts.includes(attempt) ||
    rows.every(
      (w) =>
        w.state === "ACCEPTED" &&
        (!w.staffApprovalRequired || w.levelReview?.decision === "ACCEPT"),
    )
  )
    throw Object.assign(
      Error("An approved retry is a preserved result and cannot be quit."),
      { status: 409 },
    );
  const originals = active
    .filter((w) => w.userId === userId && w.level === level && !w.retryAttempt)
    .map((w) => ({
      ...w,
      locked: !foundationPrerequisite(w, active),
      ...(w.kind === "FOUNDATION"
        ? foundationTaskPosition(w, active)
        : projectTaskPosition(w, active)),
    }));
  const resume = preferredAcademyWork(originals, level, userId);
  return {
    rows,
    workId: resume?._id || null,
    resumeTaskNumber:
      resume?.state === "WORKING" && !resume.locked ? resume.taskNumber : null,
  };
}
