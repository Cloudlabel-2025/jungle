import { sprintContributor } from "./shared-team-work.js";
// Presentation only: saved records and current server time determine guidance.
// This never grants access, marks attendance, or changes progression/balances.
export const dailyRecordKinds = [
  {
    kind: "SOD",
    label: "SOD plan",
    purpose:
      "Before work: record your commitments, priorities and help needed.",
  },
  {
    kind: "EOD",
    label: "EOD report",
    purpose:
      "After work: record done, in progress, blocked, help needed and tomorrow's plan.",
  },
  {
    kind: "JOURNAL",
    label: "Learning journal",
    purpose: "Reflect on what you learned and the evidence behind it.",
  },
  {
    kind: "AGENDA",
    label: "Agenda acknowledgement",
    purpose: "Record your understanding of the staff-published meeting agenda.",
  },
  {
    kind: "CLOCK",
    label: "Attendance note",
    purpose:
      "Explain attendance circumstances. This note does not clock you in or change attendance.",
  },
  {
    kind: "RULE_ACK",
    label: "Rule acknowledgement",
    purpose:
      "Acknowledge the published rulebook and record questions or clarification.",
  },
];

export function scheduledDailyFlow(data, team, user) {
  const context = data?.scheduledDaily;
  if (!context || !context.teamIds.includes(team?.teamId)) return null;
  const staff = user.role !== "GAMER";
  const today = (data.daily || []).filter(
    (row) =>
      row.teamId === team.teamId &&
      row.userId === user._id &&
      row.data.day === context.day,
  );
  const tasks = (data.tasks || []).filter(
    (row) =>
      row.teamId === team.teamId &&
      row.state !== "Accepted" &&
      (staff || sprintContributor(row, user)),
  );
  const recoveries = (data.recoveries || []).filter(
    (row) => row.teamId === team.teamId && (staff || row.userId === user._id),
  );
  const help = context.help.filter(
    (row) =>
      row.teamId === team.teamId && (staff || row.createdBy === user._id),
  );
  const closed = ["CLOSED", "NOT_ACCEPTED"].includes(data.sprint.state);
  const active =
    !closed &&
    data.sprint.state !== "DRAFT" &&
    Boolean(team.kickoff) &&
    Date.parse(context.now) >= Date.parse(data.sprint.data.kickoffEnd);
  const recovery = recoveries.find((row) =>
    ["OPEN", "PENDING", "HUMAN_DISPOSITION_REQUIRED"].includes(row.state),
  );
  let next = closed
    ? "This sprint is closed. Review its saved evidence and follow the approved next release."
    : !active
      ? "Read-only preview: read the agenda and assigned work. Execution opens after the approved kickoff is recorded."
      : staff
        ? "Review help requests, team blockers and pending recovery evidence; record exceptions with the next owner and action."
        : context.rescue
          ? "Energy recovery needs human verification. Ask MC for the recovery plan; CC records the approved energy recovery. Help and daily reporting remain available."
          : recovery?.state === "OPEN"
            ? "Submit evidence for your individual recovery attempt below; an independent MC/CC verifies it."
            : recovery?.state === "PENDING"
              ? "Your recovery evidence is awaiting independent MC/CC review. Follow up through Ask MC."
              : recovery?.state === "HUMAN_DISPOSITION_REQUIRED"
                ? "Recovery attempts are exhausted. CC must record the human disposition; this does not automatically remove you."
                : !today.some((row) => row.state === "SOD")
                  ? "Record your SOD plan, then open your assigned work. SOD is a planning record, not assessment clearance."
                  : tasks.length
                    ? "Continue your assigned work, respond to review feedback and raise blockers early. Record your EOD before finishing."
                    : "Review incoming handovers and feedback, then record your EOD and learning journal.";
  return {
    ...context,
    today,
    tasks,
    recoveries,
    help,
    active,
    next,
    sparkAvailable:
      active &&
      context.working &&
      Date.parse(context.now) <= Date.parse(data.sprint.data.dueAt),
  };
}
