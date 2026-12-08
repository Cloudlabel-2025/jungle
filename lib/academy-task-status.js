export function academyTaskStatus(work) {
  if (work.state === "WORKING" && work.review?.decision === "RETURN")
    return "Returned for corrections";
  return (
    {
      ACCEPTED: "Completed",
      REVIEW: "Awaiting review",
      WORKING: "In progress",
    }[work.state] || work.state
  );
}
