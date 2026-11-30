"use client";
import { useEffect, useState } from "react";
import { UserMinus, UserPlus, ArrowRight, ShieldCheck } from "lucide-react";
import fetch from "@/lib/college-fetch.js";
import { Modal } from "./ui";
import {
  programmeTimeInput,
  programmeTimeValue,
} from "@/lib/programme-setup.js";

export default function TeamMembershipDialog({
  player,
  team,
  action = "DISCONTINUE",
  endpoint = "/api/teams/membership",
  headers = {},
  onClose,
  onComplete,
}) {
  const [reason, setReason] = useState(""),
    [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [deadlines, setDeadlines] = useState({});
  const stamp = (value) =>
    value
      ? new Date(value).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "No deadline";
  const removing = action === "DISCONTINUE";
  useEffect(() => setPreview(null), [reason]);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId: team.id || team._id,
          cohortId: team.cohortId,
          userId: player.id || player._id,
          action,
          reason,
          preview: !preview?.token,
          deadlines,
          ...(preview?.token ? { token: preview.token } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw Error(result.error || "Could not update team membership.");
      if (result.preview) setPreview(result);
      else {
        onComplete?.();
        window.dispatchEvent(
          new CustomEvent("codewild:balance-changed", {
            detail: { source: "membership" },
          }),
        );
        onClose();
      }
    } catch (e) {
      setError(e.message);
      setPreview((p) => (p ? { ...p, token: null } : null));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      portal
      title={
        removing ? "Discontinue team membership" : "Restore team membership"
      }
      kicker={`${player.name} · ${team.name}`}
      close={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="team-membership-dialog"
        onSubmit={submit}
        aria-busy={busy}
      >
        <p>
          {removing
            ? "Remove this player from the active team and distribute unfinished work among the remaining members."
            : "Restore this player to the team if an active place is available."}
        </p>
        <div className="team-membership-preserved">
          <ShieldCheck size={19} />
          <span>
            The player's college account is retained. Personal levels, saved
            answers, submitted work and earned rewards are preserved. Current
            team workspace access follows membership.
          </span>
        </div>
        <label>
          Reason
          <textarea
            required
            minLength={5}
            maxLength={1000}
            rows={3}
            value={reason}
            disabled={busy}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        {(player.membershipHistory || player.teamMembershipHistory)?.length >
          0 && (
          <details className="team-membership-records">
            <summary>Membership history</summary>
            <ul>
              {[...(player.membershipHistory || player.teamMembershipHistory)]
                .reverse()
                .map((entry, i) => (
                  <li key={i}>
                    <strong>
                      {entry.action === "RESTORE" ? "Restored" : "Discontinued"}{" "}
                      · {entry.teamName}
                    </strong>
                    <p>{entry.reason}</p>
                    <small>
                      {entry.actorName || "Staff"} ·{" "}
                      {new Date(entry.at).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                    </small>
                  </li>
                ))}
            </ul>
          </details>
        )}
        {preview && (
          <section
            className="team-membership-preview"
            aria-label="Membership change preview"
          >
            <h3>
              {preview.activeCount} active{" "}
              {preview.activeCount === 1 ? "member" : "members"} · capacity 5
            </h3>
            {preview.paused && (
              <p>
                No active members remain. The team will be paused and its saved
                work retained.
              </p>
            )}
            <p>
              {preview.preservedSubmissions} pending submissions keep their
              original author for staff review. Level timers and attempt
              deadlines stay intact. You can extend individual task deadlines
              below.
            </p>
            <h4>Phase 2 responsibilities</h4>
            <ul>
              {preview.assignments.map((a) => (
                <li key={a.userId}>
                  <strong>{a.name}</strong>
                  <span>{a.responsibilityLabels.join(" · ")}</span>
                </li>
              ))}
            </ul>
            <p>Roles start after flight clearance and rotate each sprint.</p>
            <h4>Unfinished work · {preview.moves.length}</h4>
            {preview.moves.length > 0 && (
              <p className="team-sharing-summary">
                Shared with{" "}
                {preview.assignments.map((a) => a.name).join(", ") ||
                  "no active members yet"}
                . Everyone on the active team can contribute to the same task.
                One coordinator stays accountable; any active teammate can
                submit the shared result for review. Completion is recorded
                once.
              </p>
            )}
            <ul className="team-handoff-list">
              {preview.moves.map((move) => (
                <li key={`${move.kind}:${move.id}`}>
                  <div className="team-handoff-heading">
                    <strong>{move.title}</strong>
                    <span>
                      <ArrowRight size={14} /> Coordinator:{" "}
                      {preview.assignments.find((a) => a.userId === move.to)
                        ?.name || "Unassigned"}
                    </span>
                  </div>
                  <small>
                    Current deadline: {stamp(move.currentDueAt)} ·{" "}
                    {new Date(move.currentDueAt) <= new Date(preview.serverTime)
                      ? "Overdue"
                      : "Scheduled"}
                  </small>
                  {move.canExtend ? (
                    <label>
                      Extend deadline (optional, India time / IST)
                      <input
                        type="datetime-local"
                        value={programmeTimeInput(
                          deadlines[`${move.kind}:${move.id}`],
                        )}
                        min={programmeTimeInput(
                          new Date(
                            Math.max(
                              +new Date(move.currentDueAt),
                              +new Date(preview.serverTime),
                            ) + 60000,
                          ).toISOString(),
                        )}
                        disabled={busy}
                        onChange={(e) => {
                          const value = programmeTimeValue(e.target.value),
                            key = `${move.kind}:${move.id}`;
                          setDeadlines((old) => {
                            const next = { ...old };
                            if (value) next[key] = value;
                            else delete next[key];
                            return next;
                          });
                          setPreview((old) => ({ ...old, token: null }));
                        }}
                      />
                      <small>
                        CC or the assigned MC can approve extra time, even after
                        the original deadline. Sprint and level clocks are
                        preserved.
                      </small>
                    </label>
                  ) : (
                    <small>The current deadline is kept.</small>
                  )}
                  {deadlines[`${move.kind}:${move.id}`] && (
                    <small className="team-handoff-proposed">
                      Proposed deadline:{" "}
                      {stamp(deadlines[`${move.kind}:${move.id}`])}
                    </small>
                  )}
                </li>
              ))}
            </ul>
            {!preview.moves.length && (
              <p>No unfinished tasks need reassignment.</p>
            )}
          </section>
        )}
        {error && (
          <p className="calendar-feedback is-error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {removing ? <UserMinus size={16} /> : <UserPlus size={16} />}{" "}
            {busy
              ? "Processing…"
              : preview?.token
                ? removing
                  ? "Discontinue from team"
                  : "Restore membership"
                : preview
                  ? "Update preview"
                  : "Preview change"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
