"use client";
import { useRef, useState } from "react";
import Link from "./WorkspaceLink";
import {
  Users,
  ArrowRight,
  Flag,
  Search,
  AlertCircle,
  LockKeyhole,
} from "lucide-react";
import MissionStars from "./MissionStars";
import { weekTime } from "./WeekOneShared";
export default function CohortFlightRelease({ data, act, onInspect }) {
  const flow = data.weekOneProgram.graduation;
  const approvalRequest = useRef(null);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [note, setNote] = useState(
      "Approved all eligible players after checking the cohort results and attention list.",
    ),
    [filter, setFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [hold, setHold] = useState(null),
    [holdReason, setHoldReason] = useState("");
  if (!flow?.enabled) return null;
  const cc = data.user.role === "CENTRE_COMMAND",
    pub = flow.publication;
  const rows = flow.rows.filter(
    (r) =>
      (!search || r.name.toLowerCase().includes(search.toLowerCase())) &&
      (filter === "all" ||
        (filter === "attention" && ["INCOMPLETE", "HELD"].includes(r.status)) ||
        (filter === "ready" && ["READY", "REVIEWED"].includes(r.status)) ||
        (filter === "released" && r.status === "RELEASED")),
  );
  const run = async (action, body) => {
    if (busy) return;
    setBusy(action);
    setError("");
    try {
      const ok = await act(
        `week1/program/${action}`,
        { ...body, reason: note },
        action === "flight-approve-phase-two"
          ? "Eligible players approved and released to Phase 2."
          : "Cohort release step saved.",
        { throwOnError: true },
      );
      if (!ok)
        throw Error("The action was not confirmed. Your current view is kept.");
      setHold(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };
  const approveAll = () => {
    if (busy) return;
    if (approvalRequest.current?.digest !== flow.approvalDigest)
      approvalRequest.current = {
        digest: flow.approvalDigest,
        requestId: crypto.randomUUID(),
      };
    return run("flight-approve-phase-two", approvalRequest.current);
  };
  const label = {
    READY: "Ready for approval",
    REVIEWED: "Staff reviewed",
    INCOMPLETE: "Levels remaining",
    HELD: "Staff hold",
    RELEASED: "Phase 2 released",
  };
  return (
    <section
      className="cohort-flight-release"
      aria-label="Cohort review and Phase 2 release"
    >
      <header className="cohort-release-heading">
        <div>
          <span>FLIGHT → INTO THE WILD</span>
          <h2>Review once. Release the next chapter.</h2>
          <p>
            All five levels completed + approval by MC or CC. Earned stars stay
            unchanged. Individual validation is optional.
          </p>
        </div>
        <div className="cohort-release-roster">
          <Users size={21} />
          <strong>{flow.counts.total}</strong>
          <span>active players</span>
        </div>
      </header>
      <div className="cohort-release-counts">
        <span>
          <strong>{flow.counts.ready}</strong> ready for review
        </span>
        <span>
          <strong>{flow.counts.reviewed}</strong> reviewed
        </span>
        <span>
          <strong>{flow.counts.needsAttention}</strong> need attention
        </span>
        <span>
          <strong>{flow.counts.released}</strong> released
        </span>
      </div>
      <section
        className="cohort-release-approval"
        aria-label="Approve and release all eligible players"
      >
        <div className="release-step-mark">
          <Flag size={24} />
        </div>
        <div>
          <span>MC OR CC · ONE CLICK</span>
          <h3>Approve all &amp; release Phase 2</h3>
          <p>
            Approve the completed players, publish their results and release
            their crews together. Players with unfinished levels or a staff hold
            stay in flight learning.
          </p>
          <small>
            {flow.eligibleCount ?? flow.counts.ready + flow.counts.reviewed}{" "}
            eligible players · Crews of 1–5 · Earned stars stay unchanged
          </small>
        </div>
        <button
          type="button"
          className="btn primary"
          disabled={Boolean(busy) || !flow.canApprove}
          onClick={approveAll}
        >
          <Flag size={18} />
          {busy === "flight-approve-phase-two"
            ? "Approving & releasing…"
            : "Approve all & release Phase 2"}
        </button>
        {!flow.canApprove && (
          <p className="cohort-approval-hint">
            {flow.counts.released === flow.counts.total && flow.counts.total > 0
              ? "All current players are released. Newly completed players can join in a later batch."
              : "At least 3 eligible players are needed to form a new crew. Check the attention list for players still learning or on hold."}
          </p>
        )}
      </section>
      {pub?.released && (
        <div className="cohort-release-next">
          <p>
            Crews are released. Configure and release their weekly jungle sprint
            to open coding tasks.
          </p>
          {cc && (
            <Link
              className="btn"
              href="/centre-command/setup?programme=setup#programme-setup"
            >
              Set up jungle sprint <ArrowRight size={16} />
            </Link>
          )}
        </div>
      )}
      <label className="cohort-release-note">
        Approval note
        <input
          value={note}
          maxLength={4000}
          disabled={Boolean(busy)}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {error && (
        <p className="cohort-release-error" role="alert">
          <AlertCircle size={17} />
          {error}
        </p>
      )}
      {pub && (
        <section
          className="cohort-team-preview"
          aria-label="Published crew preview"
        >
          <div>
            <h3>
              {pub.released
                ? "Released crews"
                : "Published crews · ready for approval"}
            </h3>
            <p>
              Publication {pub.version} · {pub.rows.length} players ·{" "}
              {weekTime(pub.at)}
            </p>
          </div>
          <ul>
            {pub.teams.map((team) => (
              <li key={team.id}>
                <strong>
                  <Users size={16} />
                  {team.name}
                </strong>
                <span>
                  {team.members
                    .map(
                      (id) =>
                        flow.rows.find((r) => r.userId === id)?.name || id,
                    )
                    .join(" · ")}
                </span>
                <small>MC: {team.commanderName || "Assigned MC"}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="cohort-result-toolbar">
        <div role="group" aria-label="Filter cohort results">
          {[
            ["all", "All players"],
            ["attention", "Needs attention"],
            ["ready", "Ready & reviewed"],
            ["released", "Released"],
          ].map(([id, text]) => (
            <button
              type="button"
              key={id}
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {text}
            </button>
          ))}
        </div>
        <label>
          <Search size={16} />
          <input
            aria-label="Find a player"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a player…"
          />
        </label>
      </div>
      <div className="cohort-results-table">
        <table>
          <thead>
            <tr>
              <th>Player</th>
              {[1, 2, 3, 4, 5].map((day) => (
                <th key={day}>Level {day}</th>
              ))}
              <th>Release status</th>
              <th>Optional actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.userId}>
                <th scope="row">
                  {row.name}
                  <small>{row.completedLevels}/5 levels completed</small>
                </th>
                {row.results.map((level) => (
                  <td key={level.day}>
                    <MissionStars stars={level.stars} />
                    <small>
                      {level.completed
                        ? `${level.stars}/3 stars`
                        : "Incomplete"}
                    </small>
                  </td>
                ))}
                <td>
                  <span
                    className={`cohort-release-status is-${row.status.toLowerCase()}`}
                  >
                    {row.status === "RELEASED" ? (
                      <Flag size={13} />
                    ) : row.status === "HELD" ? (
                      <LockKeyhole size={13} />
                    ) : null}
                    {label[row.status]}
                  </span>
                  {row.hold && <small>{row.hold.reason}</small>}
                  {row.review && <small>Reviewed by {row.review.name}</small>}
                </td>
                <td>
                  <div className="cohort-row-actions">
                    {data.weekOneProgram.levelTargets?.members?.some(
                      (m) => m._id === row.userId,
                    ) && (
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => onInspect(row.userId)}
                      >
                        Inspect / correct
                      </button>
                    )}
                    {!row.released &&
                      (row.hold ? (
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            run("flight-hold", {
                              userId: row.userId,
                              hold: false,
                            })
                          }
                        >
                          Remove hold
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => {
                            setHold(row.userId);
                            setHoldReason("");
                          }}
                        >
                          Keep in review
                        </button>
                      ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p>No players match this filter.</p>}
      </div>
      {hold && (
        <div className="cohort-hold-editor">
          <h3>
            Keep {flow.rows.find((r) => r.userId === hold)?.name} in review
          </h3>
          <label>
            Reason
            <input
              value={holdReason}
              maxLength={4000}
              onChange={(e) => setHoldReason(e.target.value)}
            />
          </label>
          <div>
            <button
              type="button"
              className="btn"
              disabled={Boolean(busy)}
              onClick={() => setHold(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn"
              disabled={Boolean(busy) || holdReason.trim().length < 10}
              onClick={async () => {
                if (busy) return;
                setBusy("flight-hold");
                setError("");
                try {
                  const ok = await act(
                    "week1/program/flight-hold",
                    { userId: hold, hold: true, reason: holdReason },
                    "Player kept in review.",
                    { throwOnError: true },
                  );
                  if (ok) setHold(null);
                } catch (e) {
                  setError(e.message);
                } finally {
                  setBusy("");
                }
              }}
            >
              Save hold
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
