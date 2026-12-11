"use client";
import { scheduledTeam, sharedSupportAllowance } from "@/lib/scheduled-team-rules.js";

const reason = { name: "reason", label: "Reason and supporting evidence", type: "textarea" };
export default function ScheduledTeamControls({ sprint, team, user, names = {}, support = [], run, Action, draft = false }) {
  const cc = user.role === "CENTRE_COMMAND", mc = user.role === "MISSION_COMMANDER";
  if (draft) {
    if (!cc || !sprint?.data.teams.some(scheduledTeam)) return null;
    return <section aria-label="Scheduled team approvals">
      <h3>Scheduled six-week team and calendar approvals</h3>
      <p>Saturday Load is preview only. Monday activation follows the approved kickoff; Sprint 1 retains its two-hour class.</p>
      {sprint.data.teams.filter(row => scheduledTeam(row) && row.members.length < 5).map(row => <section key={row.teamId}>
        <h4>{row.teamId} · {row.members.length} players</h4>
        <p>{row.members.length >= 3 ? `${sharedSupportAllowance(row.members.length)} shared support credits per working day.` : "A separate CC small-team exception and an explicit support allowance are required."}</p>
        {row.formationApproval && <p>Support approval recorded. Changed membership requires a new decision.</p>}
        <Action run={run} action="team-policy-approve" values={{ teamId: row.teamId }} label="Approve team support plan"
          fields={[{ name: "supportPlan", label: "Support plan and MC recommendation", type: "textarea" },
            ...(row.members.length < 3 ? [{ name: "reference", label: "Institution / separate exception approval reference", type: "textarea" },
              { name: "dailyCredits", label: "Approved daily shared support credits", type: "number", min: 0, max: 100 }] : []), reason]} />
      </section>)}
      <section aria-label="Schedule exception">
        <h4>CC schedule exception</h4>
        <p>Use only for an approved departure from Saturday preview or Monday activation. Match the saved kickoff date and retain the preview boundary.</p>
        {sprint.data.scheduleException && <p>Approved preview: {sprint.data.scheduleException.loadDate} · Activation: {sprint.data.scheduleException.activationDate}</p>}
        <Action run={run} action="schedule-exception" label="Approve schedule exception" fields={[
          { name: "loadDate", label: `Preview date (${sprint.data.calendar.timeZone})`, type: "date" },
          { name: "activationDate", label: `Activation date (${sprint.data.calendar.timeZone})`, type: "date" },
          { name: "reference", label: "Institution-approved calendar reference", type: "textarea" }, reason,
        ]} />
      </section>
    </section>;
  }
  if (!scheduledTeam(team)) return null;
  const balance = support.find(row => row.teamId === team.teamId);
  return <section aria-label="Scheduled team leadership and support">
    <h3>Temporary leadership and shared support</h3>
    {!team.kickoff ? <p>Read-only preview. A random unserved TL is selected at activation; no execution timers or support credits run during preview.</p> : <>
      <p>Current TL: {names[team.leaderId] || team.leaderId}. Technical work assignments rotate separately.</p>
      <ul>{(team.leadershipHistory || []).map((row, index) => <li key={row.id || index}>{names[row.leaderId] || row.leaderId} · Cycle {row.cycle} · {row.kind === "CC_REPLACEMENT" ? "CC-approved replacement" : "Random selection"}</li>)}</ul>
      {balance && <p>{balance.day}: {balance.used}/{balance.allowance} shared support credits used · {balance.remaining} remaining. Unused credits do not carry forward.</p>}
      {balance?.active && balance.approved === false && <p>CC must renew the support approval for the current membership before credits are used.</p>}
      {cc && balance?.active && team.members.length < 5 && <Action run={run} action="team-policy-approve" values={{ teamId: team.teamId }} label="Renew team support approval"
        fields={[{ name: "supportPlan", label: "Current support plan and membership review", type: "textarea" },
          ...(team.members.length < 3 ? [{ name: "reference", label: "Separate exception / institution reference", type: "textarea" },
            { name: "dailyCredits", label: "Approved daily shared support credits", type: "number", min: 0, max: 100 }] : []), reason]} />}
      {(cc || mc) && balance?.active && balance.approved !== false && balance.remaining > 0 && <Action run={run} action="support-use" values={{ teamId: team.teamId }}
        label="Record one delivered support credit" fields={[{ name: "evidence", label: "Delivered support evidence", type: "textarea" }, reason]} />}
      {mc && balance?.active && <Action run={run} action="leader-replacement-request" values={{ teamId: team.teamId }} label="Recommend TL replacement"
        fields={[{ name: "candidateId", label: "Proposed active teammate", options: team.members.filter(id => id !== team.leaderId && names[id]).map(id => ({ value: id, label: names[id] })) }, reason]} />}
      {cc && (team.replacementRequests || []).filter(row => row.status === "PENDING").map(row => <div key={row.id}>
        <p>MC recommends {names[row.to] || row.to}: {row.reason}</p>
        <Action run={run} action="leader-replacement-approve" values={{ teamId: team.teamId, replacementId: row.id }} label="Decide TL replacement"
          fields={[{ name: "approve", label: "Replacement decision", options: [{ value: "true", label: "Approve" }, { value: "false", label: "Reject" }] }, reason]}
          convert={values => ({ ...values, approve: values.approve === "true" })} />
      </div>)}
    </>}
  </section>;
}
