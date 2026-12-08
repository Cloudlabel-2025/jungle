import { demand } from "./access-scope.js";

export function academyReviewFeedback(value) {
  demand(
    value === undefined || (typeof value === "string" && value.length <= 4000),
    "Feedback must be text of at most 4,000 characters.",
    400,
  );
  return (value || "").trim();
}
