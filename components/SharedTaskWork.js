"use client";
import { Form } from "./ui";
import { projectContributor } from "@/lib/shared-team-work.js";

export default function SharedTaskWork({ task, data, act, staff = false }) {
  if (!task.sharedWithTeam) return null;
  const contributor = projectContributor(task, data.user);
  if (!contributor && !staff) return null;
  const name = (id) =>
    data.roster.find((p) => p._id === id)?.name || "Previous teammate";
  return (
    <section className="challenge-record">
      <h3>Shared team task</h3>
      <p>
        Coordinator: {name(task.assigneeId)}. Every active teammate can add work
        and submit the shared result. Completion is recorded once.
      </p>
      {(task.contributionHistory || []).map((entry) => (
        <article key={entry.id}>
          <strong>{name(entry.by)}</strong>
          <p>{entry.summary}</p>
          <ul>
            {entry.evidenceReferences.map((ref, i) => (
              <li key={i}>{ref}</li>
            ))}
          </ul>
          <small>
            {new Date(entry.at).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            })}{" "}
            IST
          </small>
        </article>
      ))}
      {contributor &&
        !staff &&
        !task.membershipPaused &&
        !["Review", "Done"].includes(task.status) && (
          <Form
            quest
            fields={[
              {
                name: "summary",
                label: "What did you build or verify?",
                type: "textarea",
                min: 10,
              },
              {
                name: "evidence",
                label: "Evidence references · one per line",
                type: "textarea",
                min: 3,
              },
            ]}
            submit="Add my work to the shared task"
            onSubmit={({ evidence, summary }) =>
              act("teams/tasks/contribute", {
                taskId: task._id,
                version: task.workVersion || 0,
                summary,
                evidenceReferences: evidence
                  .split(/\r?\n/)
                  .map((v) => v.trim())
                  .filter(Boolean),
              })
            }
          />
        )}
    </section>
  );
}
