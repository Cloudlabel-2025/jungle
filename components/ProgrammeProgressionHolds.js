"use client";
import { WeekForm, textField, weekTime } from "./WeekOneShared";

export default function ProgrammeProgressionHolds({ data, act }) {
  const p = data.weekOneProgram;
  if (p?.authority !== "scheduled-mc-cc-v1") return null;
  const cc = data.user.role === "CENTRE_COMMAND", mc = data.user.role === "MISSION_COMMANDER";
  const canManage = !Array.isArray(data.user.permissions) || data.user.permissions.includes("game:write");
  const released = Boolean(p.recovery?.published);
  const holds = p.progressionHolds || [];
  if (!cc && !mc && !holds.length) return null;
  return <section aria-label="Progression review holds">
    <h3>Progression review holds</h3>
    <p>MC records the evidence concern and next support step. CC resolves the hold after review. A hold pauses team eligibility and preserves marks and saved work.</p>
    {holds.map(hold => <article key={hold.id}>
      <h4>{p.results.find(row => row.userId === hold.userId)?.name || "Your progression review"} · {hold.status === "HELD" ? "Awaiting review" : "Resolved"}</h4>
      <p>{hold.reason}</p><p>Next step: {hold.nextAction}</p>
      <p className="muted">Recorded {weekTime(hold.at)}</p>
      {hold.resolution && <p>Resolution: {hold.resolution.reason}</p>}
      {cc && canManage && !released && hold.status === "HELD" && <WeekForm action="progression-resolve-hold" act={act}
        values={{ userId: hold.userId }} fields={[textField("reason", "Review evidence and resolution")]} submit="Resolve progression hold" />}
    </article>)}
    {released && (mc || cc) && <p>CC must open an audited roster amendment before changing progression holds.</p>}
    {mc && canManage && !released && p.results.some(row => !holds.some(hold => hold.userId === row.userId && hold.status === "HELD")) && <WeekForm action="progression-hold" act={act} fields={[
      { name: "userId", label: "Player requiring a progression review", options: p.results
        .filter(row => !holds.some(hold => hold.userId === row.userId && hold.status === "HELD"))
        .map(row => ({ value: row.userId, label: row.name })) },
      textField("reason", "Evidence concern and reason for the hold"),
      textField("nextAction", "Next review or support step"),
    ]} submit="Record progression hold" />}
    {!holds.length && <p className="muted">No progression holds recorded.</p>}
  </section>;
}
