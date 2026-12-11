"use client";
import { useState } from "react";
import { WorkspaceAnchor } from "./WorkspaceLink";
export default function ScheduledExecutionStatus({
  data,
  team,
  user,
  Action,
  run,
  onTaskSelect,
}) {
  const [section, setSection] = useState("gates");
  const execution = data.execution?.find((row) => row.teamId === team?.teamId);
  if (!execution) return null;
  const cc = user.role === "CENTRE_COMMAND";
  const names = data.names || {};
  const stamp = (value) =>
    value
      ? new Date(value).toLocaleString("en-IN", {
          timeZone: data.sprint.data.calendar.timeZone,
        })
      : "No separate deadline configured";
  const tasks = data.tasks.filter(
    (row) => row.teamId === team.teamId && !row.data.extensionId,
  );
  const active =
    team.kickoff &&
    !["CLOSED", "NOT_ACCEPTED", "DRAFT"].includes(data.sprint.state);
  const field = (name, label, type = "textarea") => ({ name, label, type });
  return (
    <section className="panel" aria-label="Scheduled sprint execution">
      <h2>Sprint execution and acceptance</h2>
      <p>
        Frozen contract {execution.manifest.version} ·{" "}
        {execution.manifest.taskCount} core cards · {execution.requiredGates}{" "}
        independent CC gates. Optional extensions remain separate.
      </p>
      <p role="status">
        {execution.keyCurrent
          ? "CC key is current for the saved evidence."
          : "A current CC key has not been verified for this evidence."}{" "}
        Saved progress and previous decisions are retained.
      </p>
      <div
        className="button-row"
        role="group"
        aria-label="Sprint execution sections"
      >
        {[
          ["gates", "CC gates"],
          ["dependencies", "Dependencies and handovers"],
          ["reviews", "Reviews and appeals"],
          ["clients", "Client interruptions"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="btn"
            aria-pressed={section === value}
            onClick={() => setSection(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {section === "gates" && (
        <>
          <p>
            Task acceptance does not pass a client gate. CC records an executed
            test and evidence for each gate. Changed evidence requires renewed
            verification; historical PASS is not a current PASS.
          </p>
          {execution.gates.map((gate) => (
            <section key={gate.code}>
              <h3>
                {gate.code} · {gate.label}
              </h3>
              <p>
                {gate.decision === "NOT_RECORDED"
                  ? "Not recorded"
                  : gate.decision === "PASS" && !gate.current
                    ? "PASS recorded · Review required: evidence or reviewer authority changed"
                    : `${gate.decision}${gate.current ? " · Current evidence" : " · Historical evidence"}`}{" "}
                · {gate.previousDecisions} previous decisions retained
              </p>
              {gate.by && (
                <p>
                  CC: {names[gate.by] || gate.by} · {stamp(gate.at)}
                </p>
              )}
              {gate.evidence && (
                <WorkspaceAnchor
                  href={gate.evidence}
                  target="_blank"
                  rel="noreferrer"
                >
                  Inspect recorded gate evidence
                </WorkspaceAnchor>
              )}
              {cc && active && (
                <Action
                  run={run}
                  action="gate"
                  values={{
                    teamId: team.teamId,
                    index: Number(gate.code.slice(3)),
                  }}
                  fields={[
                    {
                      name: "decision",
                      label: "Independent gate finding",
                      options: ["PASS", "FAIL", "BLOCKED"].map((value) => ({
                        value,
                        label: value,
                      })),
                    },
                    field("evidence", "Executed test evidence URL", "url"),
                    field("reason", "Observed result and supporting evidence"),
                  ]}
                  label={`Record ${gate.code} finding`}
                />
              )}
            </section>
          ))}
          <p>
            All seven latest gates must pass against current evidence before CC
            issues the key. Pending reviews, appeals and client interruptions
            must be resolved first. A saved FAIL or BLOCKED is a finding to
            address, not an automatic player removal.
          </p>
        </>
      )}
      {section === "dependencies" && (
        <>
          <p>
            Start after prerequisites are accepted. Work crossing owners also
            requires receipt of the current one-working-hour handover. Deadlines
            use the saved working calendar, including breaks and date overrides.
          </p>
          {tasks.map((task) => (
            <section key={task._id}>
              <h3>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onTaskSelect(task._id)}
                >
                  {task.data.code} · {task.data.title}
                </button>
              </h3>
              <p>
                {task.state} · Owner: {names[task.userId] || task.userId} · Due{" "}
                {stamp(task.data.dueAt)}
              </p>
              {!task.data.depends.length && <p>No task prerequisites.</p>}
              {task.data.depends.map((code) => {
                const source = tasks.find((row) => row.data.code === code);
                const receipt = data.handovers.find(
                  (row) =>
                    row.data.from === source?._id &&
                    row.data.to === task._id &&
                    row.data.sourceAcceptedAt === source?.data.acceptedAt &&
                    row.userId === task.userId,
                );
                return (
                  <p key={code}>
                    {code}:{" "}
                    {source?.state !== "Accepted"
                      ? "Awaiting prerequisite acceptance"
                      : source.userId === task.userId
                        ? "Accepted · Same owner"
                        : receipt?.state === "RECEIVED"
                          ? "Current handover received"
                          : receipt
                            ? `Handover in transit · Ready ${stamp(receipt.data.readyAt)}`
                            : "Accepted · Current handover needed"}
                  </p>
                );
              })}
            </section>
          ))}
        </>
      )}
      {section === "reviews" && (
        <>
          <p>
            Understand and Design: two working hours each; Build + Unit
            checkpoint: four; final MC review: eight. TL-owned/shared work is
            reviewed independently. MC findings go to independent CC on appeal;
            original reviewers cannot decide their own appeals.
          </p>
          <p>
            Players have three formal reassessment requests across the game. CC
            audits are separate and do not consume a player's quota. Revised
            evidence supersedes obsolete pending reviews; follow the current
            review. No separate appeal deadline is invented.
          </p>
          {data.reviews
            .filter(
              (row) => row.teamId === team.teamId && row.state === "PENDING",
            )
            .map((row) => (
              <p key={row._id}>
                {row.data.kind} ·{" "}
                {tasks.find((task) => task._id === row.data.taskId)?.data
                  .code || row.data.taskId}{" "}
                · Reviewer:{" "}
                {row.data.reviewerRole === "CENTRE_COMMAND"
                  ? "Independent CC"
                  : names[row.data.reviewerId] || row.data.reviewerId}{" "}
                · {stamp(row.data.dueAt)}
              </p>
            ))}
          <p>
            Use the independent review queue below to inspect evidence and
            record the assigned finding. Appeal controls remain on each decided
            task review.
          </p>
        </>
      )}
      {section === "clients" && (
        <>
          <p>
            MC recommends; CC publishes the common approved event, or records an
            explicit assignment override. The weekly cap is frozen from complete
            core marks at kickoff; 82.0 averages allow three, above 82 allows
            five. Missing scores use three. Bonuses and Quest points do not
            increase it.
          </p>
          <p>
            At most two ASSIGNED/WORKING/REWORK interruptions per team;
            IN_REVIEW frees a slot. Rework needs an available slot. Evidence
            changes on QA-06/QA-08 require a fresh independent release gate
            before deployment starts.
          </p>
          <p>
            Saved weekly cap: {team.clCap ?? "Not frozen until kickoff"} ·
            Active slots:{" "}
            {
              data.clients.filter(
                (row) =>
                  row.teamId === team.teamId &&
                  ["ASSIGNED", "WORKING", "REWORK"].includes(row.state),
              ).length
            }
            /2
          </p>
        </>
      )}
    </section>
  );
}
