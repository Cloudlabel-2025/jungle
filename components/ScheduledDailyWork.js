"use client";

import { useContext, useState } from "react";
import Link from "./WorkspaceLink";
import { WorkspaceContext } from "./WorkspaceContext";
import ProgrammeRewardsGuide from "./ProgrammeRewardsGuide";
import {
  dailyRecordKinds,
  scheduledDailyFlow,
} from "../lib/scheduled-daily-flow.js";

const note = (label, name = "note", type = "textarea") => ({
  name,
  label,
  type,
});
const choice = (name, label, values) => ({
  name,
  label,
  options: values.map((value) => ({ value, label: value })),
});
export default function ScheduledDailyWork({
  data,
  team,
  user,
  mode,
  run,
  Action,
}) {
  const workspace = useContext(WorkspaceContext);
  const [kind, setKind] = useState("SOD");
  const [section, setSection] = useState(
    mode === "board"
      ? "overview"
      : ["daily", "journal"].includes(mode)
        ? "records"
        : mode === "reports"
          ? "reports"
          : mode === "rewards"
            ? "rules"
            : mode === "help"
              ? "help"
              : "recovery",
  );
  const flow = scheduledDailyFlow(data, team, user);
  if (!flow) return null;
  const staff = user.role !== "GAMER",
    cc = user.role === "CENTRE_COMMAND";
  const names = data.names || {};
  const definition = dailyRecordKinds.find((record) => record.kind === kind);
  const record = flow.today.find((row) => row.state === kind);
  const time = (value) =>
    value
      ? new Date(value).toLocaleString("en-IN", { timeZone: flow.timeZone })
      : "Not recorded";
  const prefix = cc ? "centre-command" : staff ? "commander" : "gamer";
  return (
    <section aria-label="Scheduled daily work" className="panel">
      <h2>Your daily next step</h2>
      <p>
        {flow.day} · {flow.timeZone} ·{" "}
        {flow.working
          ? "Within configured working time"
          : "Outside configured working time"}
      </p>
      <p role="status">{flow.next}</p>
      <p>
        Staff MC: {names[team.commanderId] || "Assigned MC"} · Temporary TL:{" "}
        {names[team.leaderId] || "Selected at kickoff"}
      </p>
      <nav aria-label="Daily work destinations" className="button-row">
        <Link
          className="btn"
          href={
            staff
              ? `/${prefix}/dashboard?programme=board`
              : "/gamer/sprint-board?board=programme"
          }
        >
          Open sprint work
        </Link>
        {!staff && (
          <Link className="btn" href="/gamer/week-one-ask-mc">
            Open Ask MC conversations
          </Link>
        )}
        {!staff && workspace?.openAttendance ? (
          <button
            type="button"
            className="btn"
            onClick={workspace.openAttendance}
          >
            Open attendance check-in
          </button>
        ) : (
          <Link
            className="btn"
            href={`/${prefix}/${staff ? "attendance" : "dashboard"}`}
          >
            {staff ? "Open attendance register" : "Open attendance check-in"}
          </Link>
        )}
      </nav>
      <div className="button-row" role="group" aria-label="Daily work sections">
        {[
          ["overview", "Next action"],
          ["records", "Daily records"],
          ["reports", "Agenda and team reports"],
          ...(!staff ? [["spark", "Daily Spark"]] : []),
          ["help", "Ask MC and help"],
          ["energy", "Attendance and energy"],
          ["rules", "Rewards and penalties"],
          ["recovery", "Individual recovery"],
        ].map(([value, label]) => (
          <button
            type="button"
            className="btn"
            key={value}
            aria-pressed={section === value}
            onClick={() => setSection(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {section === "rules" && <>
        <p>Current shared balance: {data.player?.hp ?? "Unavailable"} lives · {data.player?.energy ?? "Unavailable"} energy. A CLOCK note does not clock you in; use attendance check-in.</p>
        <ProgrammeRewardsGuide data={data} user={user} attendance={workspace?.data?.playSession} sprintOnly />
      </>}
      {section === "overview" && (
        <p>
          Choose a section above for daily records, support or recovery.
          Assigned tasks, notices and incoming handovers remain on the board
          below.
        </p>
      )}
      {section === "records" && (
        <>
          <section aria-label="Daily records">
            <h3>
              {staff ? "Daily record responsibilities" : "Your daily records"}
            </h3>
            <p>
              Each player records SOD/EOD and their own learning evidence. The
              TL summarises the team; MC records exceptions and the next
              owner/action. These reports do not replace one another or grant
              assessment clearance.
            </p>
            {staff && (
              <table>
                <caption>
                  Today's planning/report evidence · {flow.day}; not attendance
                  or marks
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Player</th>
                    <th scope="col">SOD</th>
                    <th scope="col">EOD</th>
                  </tr>
                </thead>
                <tbody>
                  {team.members.map((id) => (
                    <tr key={id}>
                      <th scope="row">{names[id] || id}</th>
                      {["SOD", "EOD"].map((state) => {
                        const saved = (data.daily || []).find(
                          (row) =>
                            row.teamId === team.teamId &&
                            row.userId === id &&
                            row.state === state &&
                            row.data.day === flow.day,
                        );
                        return (
                          <td key={state}>
                            {saved ? saved.data.note : "No record for this day"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!staff && (
              <>
                <div
                  className="button-row"
                  role="group"
                  aria-label="Choose daily record"
                >
                  {dailyRecordKinds.map((item) => (
                    <button
                      type="button"
                      className="btn"
                      key={item.kind}
                      aria-pressed={kind === item.kind}
                      onClick={() => setKind(item.kind)}
                    >
                      {item.label}
                      {flow.today.some((row) => row.state === item.kind)
                        ? " · Saved"
                        : ""}
                    </button>
                  ))}
                </div>
                <h4>{definition.label}</h4>
                <p>{definition.purpose}</p>
                {record ? (
                  <p>
                    Saved {time(record.data.at)} ·{" "}
                    {record.data.timely
                      ? "Within working time"
                      : "Outside working time"}
                    : {record.data.note}
                  </p>
                ) : (
                  <p>No {definition.label.toLowerCase()} saved for this day.</p>
                )}
                {flow.active && (
                  <Action
                    key={`${team.teamId}:${flow.day}:${kind}:${record?.data.at || "new"}`}
                    run={run}
                    action="daily"
                    values={{ teamId: team.teamId, kind }}
                    initial={{ note: record?.data.note || "" }}
                    fields={[note(definition.purpose)]}
                    label={`Save ${definition.label}`}
                  />
                )}
                <p>
                  Revisions retain earlier evidence. No new attendance or
                  scoring consequence is introduced by this screen.
                </p>
                <h4>Saved daily history</h4>
                {(data.daily || [])
                  .filter(
                    (row) =>
                      row.teamId === team.teamId &&
                      row.userId === user._id &&
                      dailyRecordKinds.some((item) => item.kind === row.state),
                  )
                  .map((row) => (
                    <p key={row._id}>
                      {row.data.day} ·{" "}
                      {
                        dailyRecordKinds.find((item) => item.kind === row.state)
                          .label
                      }{" "}
                      · {row.data.note} · {(row.data.history || []).length}{" "}
                      previous revisions
                    </p>
                  ))}
              </>
            )}
            {(data.policies || [])
              .filter((policy) => policy.state === "RULEBOOK")
              .map((policy) => (
                <section key={policy._id}>
                  <h4>Rulebook {policy.data.version}</h4>
                  <ol>
                    {policy.data.value.map((rule, index) => (
                      <li key={index}>{rule}</li>
                    ))}
                  </ol>
                </section>
              ))}
          </section>
        </>
      )}
      {section === "reports" && (
        <section aria-label="Agenda and team reports">
          <h3>Published agenda and team reports</h3>
          <p>
            The staff-published agenda sets meeting priorities. Your agenda
            acknowledgement records understanding; your SOD records your own
            plan.
          </p>
          {(data.meetings || [])
            .filter((row) => row.teamId === team.teamId)
            .map((row) => (
              <p key={row._id}>
                {row.state === "MEETING"
                  ? "Published agenda"
                  : row.state === "TEAM_EOD"
                    ? "TL team EOD"
                    : "MC exceptions"}{" "}
                · {row.data.day} · {row.data.agenda || row.data.note}
              </p>
            ))}
          {flow.active && (staff || team.leaderId === user._id) && (
            <Action
              key={`${team.teamId}:report`}
              run={run}
              action="daily-report"
              values={{
                teamId: team.teamId,
                kind: staff ? "MC_EXCEPTIONS" : "TEAM_EOD",
              }}
              fields={[
                note(
                  staff
                    ? "Exceptions, evidence, next owner and next action"
                    : "Team done, in progress, blocked, help needed and tomorrow",
                ),
              ]}
              label={staff ? "Save MC exceptions report" : "Save TL team EOD"}
            />
          )}
          {staff && flow.active && (
            <Action
              key={`${team.teamId}:agenda`}
              run={run}
              action="meeting-publish"
              values={{ teamId: team.teamId }}
              fields={[
                note("Meeting time with timezone", "startAt", "text"),
                note("Published SOD agenda", "agenda"),
              ]}
              label="Publish team meeting agenda"
            />
          )}
        </section>
      )}
      {section === "spark" && !staff && (
        <section aria-label="Daily Spark">
          <h3>Daily Spark</h3>
          <p>
            Identify a teammate's task owner to earn a separate daily star.
            Spark does not change competency marks, attendance or recovery
            clearance.
          </p>
          {(data.sparks || [])
            .filter((spark) => spark.teamId === team.teamId && spark.text)
            .map((spark) => (
              <div key={spark.teamId}>
                <p>{spark.text}</p>
                {spark.answered ? (
                  <p>Your daily star is recorded.</p>
                ) : flow.sparkAvailable ? (
                  <Action
                    run={run}
                    action="spark"
                    values={{ teamId: team.teamId }}
                    fields={[
                      {
                        name: "answer",
                        label: "Task owner",
                        options: spark.choices.map((id) => ({
                          value: id,
                          label: names[id] || id,
                        })),
                      },
                    ]}
                    label="Answer Daily Spark"
                  />
                ) : (
                  <p>
                    Spark answers open during active working time up to the
                    saved sprint deadline.
                  </p>
                )}
              </div>
            ))}
        </section>
      )}
      {section === "help" && (
        <section aria-label="Ask MC and help status">
          <h3>Ask MC and Help Desk</h3>
          <p>
            Use Ask MC for programme questions and conversation. Use the Help
            Desk below for a tracked blocker or intervention. Essential help
            remains available without optional Help Pass charges; optional
            coaching/resources follow the saved sprint policy.
          </p>
          <p>
            The one-working-hour target is for the first response, not
            resolution. Dates follow each ticket's saved calendar. Showing an
            overdue ticket does not apply a penalty.
          </p>
          {!staff && (
            <Link className="btn" href="/gamer/team-room">
              Open Campfire Help Desk conversations
            </Link>
          )}
          {!staff && flow.active && (
            <Action
              key={`${team.teamId}:help`}
              run={run}
              action="help"
              values={{ teamId: team.teamId, package: "ESSENTIAL" }}
              fields={[
                choice("category", "Support umbrella", [
                  "EXPERIENCE",
                  "COGNITION",
                  "EXPERT_INTERVENTION_NEEDED",
                ]),
                note("Context, blocker, evidence and help needed", "reason"),
              ]}
              label="Ask MC for essential help"
            />
          )}
          <p>
            Recent Help Desk requests (up to 50 across your permitted scheduled
            teams):
          </p>
          {!flow.help.length && <p>No requests in this list.</p>}
          {flow.help.map((ticket) => (
            <p key={ticket._id}>
              {staff ? `${names[ticket.createdBy] || ticket.createdBy} · ` : ""}
              Request {ticket._id} · {ticket.state} · Owner:{" "}
              {names[ticket.assignedTo] || "Awaiting assignment"} ·{" "}
              {ticket.firstResponseAt
                ? `First response recorded ${time(ticket.firstResponseAt)}`
                : ["RESOLVED", "CLOSED"].includes(ticket.state)
                  ? "Closed without a recorded first response"
                  : `First response due ${time(ticket.dueAt)}${ticket.dueAt && Date.parse(ticket.dueAt) < Date.parse(flow.now) ? " · Overdue" : ""}`}
            </p>
          ))}
          {staff && (
            <p>
              Open the existing Player help inbox to respond, assign or resolve
              requests. This summary does not replace the private conversation.
            </p>
          )}
        </section>
      )}
      {section === "energy" && (
        <section aria-label="Attendance and energy">
          <h3>Attendance and energy</h3>
          <p>
            Use the attendance check-in/session controls for actual attendance.
            A CLOCK note, SOD, agenda acknowledgement or Spark answer does not
            clock you in. Attendance review and corrections stay in the existing
            register.
          </p>
          {!staff && (
            <p>
              Current shared balance: {data.player?.hp ?? "Unavailable"} lives ·{" "}
              {data.player?.energy ?? "Unavailable"} energy.{" "}
              {flow.rescue
                ? "Human-verified energy recovery is pending; contact MC for a plan and CC verification."
                : "No energy recovery hold is reported."}
            </p>
          )}
          <p>
            Energy, support credits, stars, Quest points and competency marks
            remain separate. MC/staff evidence proposals and independent CC
            energy decisions follow the existing approved policy.
          </p>
        </section>
      )}
      {section === "recovery" && (
        <section aria-label="Individual recovery next actions">
          <h3>Individual recovery</h3>
          {!flow.recoveries.length && (
            <p>
              No individual midpoint recovery case is recorded for this scope.
            </p>
          )}
          {flow.recoveries.map((row) => (
            <section key={row._id}>
              <h4>
                {staff ? `${names[row.userId] || row.userId} · ` : ""}
                {row.state}
              </h4>
              <p>
                {row.data.attempts.length}/2 attempts submitted.{" "}
                {row.state === "OPEN"
                  ? "Player submits evidence; independent MC/CC verifies."
                  : row.state === "PENDING"
                    ? "Awaiting independent MC/CC verification."
                    : row.state === "HUMAN_DISPOSITION_REQUIRED"
                      ? "CC must record an individual human disposition. No automatic removal."
                      : row.state === "DISPOSED"
                        ? "CC disposition recorded; follow the saved participation decision."
                        : "Independent recovery clearance recorded."}
              </p>
              {row.userId === user._id &&
                flow.active &&
                row.state === "OPEN" &&
                row.data.attempts.length < 2 && (
                  <Action
                    run={run}
                    action="midpoint-submit"
                    values={{ teamId: team.teamId, userId: user._id }}
                    fields={[
                      note("Recovery evidence URL", "evidence", "url"),
                      note("Recovery explanation", "reason"),
                    ]}
                    label="Submit individual recovery attempt"
                  />
                )}
              {staff && flow.active && row.state === "PENDING" && (
                <Action
                  run={run}
                  action="midpoint-review"
                  values={{ teamId: team.teamId, userId: row.userId }}
                  fields={[
                    choice("decision", "Independent outcome", ["PASS", "FAIL"]),
                    note("Independent verification evidence", "reason"),
                  ]}
                  label="Verify individual recovery attempt"
                />
              )}
              {cc &&
                flow.active &&
                row.state === "HUMAN_DISPOSITION_REQUIRED" && (
                  <Action
                    run={run}
                    action="midpoint-dispose"
                    values={{ teamId: team.teamId, userId: row.userId }}
                    fields={[
                      note("Human participation decision", "decision", "text"),
                      note("Individual verified disposition", "reason"),
                    ]}
                    label="Record CC recovery disposition"
                  />
                )}
            </section>
          ))}
        </section>
      )}
    </section>
  );
}
