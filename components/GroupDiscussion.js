"use client";
import { useEffect, useRef, useState } from "react";
import fetch, { collegeStorageKey } from "@/lib/college-fetch.js";
import TeamMessages from "./TeamMessages";
import { createForegroundUpdates } from "@/lib/foreground-updates.js";
import LiveUpdateStatus from "./LiveUpdateStatus";
import PrivateLiveRegion from "./PrivateLiveRegion";

export default function GroupDiscussion({ user }) {
  const [data, setData] = useState(null),
    [week, setWeek] = useState(null),
    [room, setRoom] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState("checking"),
    [fresh, setFresh] = useState(false);
  const generation = useRef(0),
    pending = useRef(false),
    live = useRef(null);
  const scope = collegeStorageKey(
    `discussion:${user._id}:${user.role}:${user.cohortId || "alpha"}`,
  );
  async function load(signal, alive = () => true) {
    const token = ++generation.current;
    const response = await fetch(
      `/api/group-discussion${week ? `?week=${week}` : ""}`,
      { cache: "no-store", signal },
    );
    const result = await response.json();
    if (token !== generation.current || !alive()) return;
    if (!response.ok) {
      setData(null);
      throw Object.assign(Error(result.error), { status: response.status });
    }
    setData({ ...result, scope });
    setRoom((previous) =>
      result.rooms.some((r) => r._id === previous)
        ? previous
        : result.rooms[0]?._id || null,
    );
    setError("");
  }
  useEffect(() => {
    setData(null);
    setRoom(null);
    setError("");
    setFresh(false);
    const transport = createForegroundUpdates({
      blocked: () => pending.current,
      read: load,
      interval: 10000,
      onStatus: (next) => {
        setStatus(next);
        if (next === "live") setFresh(true);
        else if (
          ["offline", "paused", "retrying", "access-ended"].includes(next)
        )
          setFresh(false);
      },
      onError: (error) =>
        setError(error.message || "Discussion updates are unavailable."),
      onSessionEnd: () => {
        generation.current++;
        setFresh(false);
        setData(null);
        setError("Discussion access ended. Reload the workspace or contact CC to check your group access.");
      },
    });
    live.current = transport;
    return () => {
      transport.stop();
      if (live.current === transport) live.current = null;
      generation.current++;
    };
  }, [scope, week]);
  async function command(action, body = {}) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError("");
    const token = generation.current;
    try {
      const response = await fetch("/api/group-discussion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          week: data?.week,
          version: data?.version,
          ...body,
        }),
      });
      const result = await response.json();
      if (token !== generation.current) return false;
      if (!response.ok) throw Error(result.error);
      await load();
      return true;
    } catch (e) {
      if (token === generation.current) setError(e.message);
      return false;
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  if (!data || data.scope !== scope)
    return (
      <section className="panel">
        <h2>Group discussion</h2>
        <LiveUpdateStatus status={status}/>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <p>Loading your assigned rooms…</p>
        )}
        <button className="btn" onClick={() => status==="access-ended"?window.location.reload():live.current?.refresh()}>
          {status==="access-ended"?"Reload workspace":"Refresh rooms"}
        </button>
      </section>
    );
  if (data.state === "UNCONFIGURED") return null;
  if (data.state === "BASELINE_PENDING")
    return (
      <section className="panel">
        <h2>Group discussion pending</h2>
        <p>{data.message}</p>
        <p>
          Contact MC for a protected catch-up after your baseline clearance.
        </p>
        {data.catchUp && (
          <p>
            Support is planned for{" "}
            {new Date(data.catchUp.plannedAt).toLocaleString("en-IN")}. Your
            baseline clearance is still required before joining coaching.
          </p>
        )}
      </section>
    );
  return (
    <section className="panel group-discussion" aria-label="Group discussion">
      <LiveUpdateStatus status={status} />
      <PrivateLiveRegion ready={fresh}>
        <h2>Group discussion · Week {data.week}</h2>
        <nav className="button-row" aria-label="Discussion weeks">
          {data.weeks.map((w) => (
            <button
              className="btn"
              key={w}
              disabled={busy}
              aria-pressed={w === data.week}
              onClick={() => setWeek(w)}
            >
              Week {w}
            </button>
          ))}
        </nav>
        {error && <p role="alert">{error}</p>}
        <DiscussionControls
          key={`${scope}:${data.week}`}
          data={data}
          user={user}
          command={command}
          busy={busy}
        />
        <nav className="button-row" aria-label="Assigned group rooms">
          {data.rooms.map((r) => (
            <button
              className="btn"
              key={r._id}
              aria-pressed={room === r._id}
              onClick={() => setRoom(r._id)}
            >
              {r.name}
            </button>
          ))}
        </nav>
        {room && (
          <TeamMessages
            key={`${scope}:${data.week}:${room}`}
            user={user}
            embedded
            discussionWeek={data.week}
            initialChannel={room}
          />
        )}
      </PrivateLiveRegion>
    </section>
  );
}
export function DiscussionControls({ data, user, command, busy }) {
  const cc = user.role === "CENTRE_COMMAND",
    mc = user.role === "MISSION_COMMANDER";
  const [reason, setReason] = useState(""),
    [facilitatorId, setFacilitator] = useState(""),
    [startAt, setStart] = useState(""),
    [date, setDate] = useState("");
  const [summary, setSummary] = useState("");
  const [endedAt, setEnd] = useState(""),
    [playerId, setPlayer] = useState(""),
    [catchAt, setCatch] = useState("");
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const format = (at) =>
    new Date(at).toLocaleString("en-IN", { timeZone: data.timeZone });
  return (
    <>
      <section aria-label="Question Hour">
        <h3>15-minute Question Hour</h3>
        <p>
          MC facilitates the selected Question of the Day. Learners awaiting
          baseline clearance join through a protected catch-up after clearance.
        </p>
        {data.questionHours.map((h) => (
          <article key={h.date}>
            <h4>
              {h.date} · {h.state}
            </h4>
            <p>
              {format(h.startAt)}–{format(h.endAt)} · {data.timeZone}
            </p>
            {h.summary && <p>{h.summary}</p>}
            {mc && h.facilitatorId === user._id && h.state === "SCHEDULED" && (
              <button
                className="btn"
                disabled={busy || reason.trim().length < 10}
                onClick={() => command("start-hour", { date: h.date, reason })}
              >
                Start Question Hour
              </button>
            )}
            {mc && h.facilitatorId === user._id && h.state === "STARTED" && (
              <>
                <label>
                  Public summary of the selected question only
                  <textarea
                    minLength={10}
                    maxLength={2000}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                  />
                </label>
                <label>
                  Observed end time (ISO timestamp with timezone)
                  <input
                    value={endedAt}
                    onChange={(e) => setEnd(e.target.value)}
                    placeholder="2026-12-11T11:15:00+05:30"
                  />
                </label>
                <button
                  className="btn"
                  disabled={busy || !endedAt || summary.trim().length < 10}
                  onClick={() =>
                    command("complete-hour", {
                      date: h.date,
                      endedAt,
                      reason: summary,
                    })
                  }
                >
                  Record observed completion
                </button>
              </>
            )}
          </article>
        ))}
        {!data.questionHours.length && (
          <p>No session scheduled for this week.</p>
        )}
        {(cc || mc) && (
          <label>
            Private coordination or scheduling note
            <textarea
              minLength={10}
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}
        {cc && (
          <>
            <label>
              Session start (ISO timestamp with timezone)
              <input
                value={startAt}
                onChange={(e) => setStart(e.target.value)}
                placeholder="2026-12-11T11:00:00+05:30"
              />
            </label>
            <div className="button-row">
              {data.facilitators.map((m) => (
                <button
                  className="btn"
                  key={m._id}
                  aria-pressed={facilitatorId === m._id}
                  onClick={() => setFacilitator(m._id)}
                >
                  {m.name}
                </button>
              ))}
            </div>
            <button
              className="btn"
              disabled={
                busy || !startAt || !facilitatorId || reason.trim().length < 10
              }
              onClick={() =>
                command("schedule-hour", { startAt, facilitatorId, reason })
              }
            >
              Schedule 15-minute Question Hour
            </button>
          </>
        )}
      </section>
      {(cc || mc) && (
        <section aria-label="Protected catch-up">
          <h3>Baseline clearance and protected catch-up</h3>
          {data.players.map((p) => (
            <p key={p.id}>
              {p.name} ·{" "}
              {p.baselineReady ? "Baseline cleared" : "Baseline pending"}
              {p.catchUp ? ` · Catch-up ${format(p.catchUp.plannedAt)}` : ""}
              <button
                className="btn"
                aria-pressed={playerId === p.id}
                onClick={() => setPlayer(p.id)}
              >
                Plan support for {p.name}
              </button>
            </p>
          ))}
          <label>
            Catch-up time (ISO timestamp with timezone)
            <input value={catchAt} onChange={(e) => setCatch(e.target.value)} />
          </label>
          <button
            className="btn"
            disabled={
              busy || !playerId || !catchAt || reason.trim().length < 10
            }
            onClick={() =>
              command("catch-up", {
                userId: playerId,
                plannedAt: catchAt,
                reason,
              })
            }
          >
            Save protected catch-up plan
          </button>
        </section>
      )}
      {data.catchUp && (
        <p>Your catch-up is scheduled for {format(data.catchUp.plannedAt)}.</p>
      )}
      {cc && (
        <section aria-label="Lecturer access">
          <h3>Lecturer discussion-only access</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await command("create-lecturer", {
                  name,
                  email,
                  initialPassword: password,
                })
              ) {
                setPassword("");
                setName("");
                setEmail("");
              }
            }}
          >
            <label>
              Name
              <input
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Email
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Initial password
              <input
                required
                type="password"
                minLength={8}
                maxLength={256}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button className="btn" disabled={busy}>
              Create discussion-only account
            </button>
          </form>
          <p>
            Use the existing college sign-in. The lecturer must change the
            initial password. Grant access separately below; existing accounts
            are never converted.
          </p>
          <label>
            Access decision reason
            <textarea
              value={reason}
              maxLength={2000}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {data.lecturers.map((l) => (
            <fieldset key={l._id}>
              <legend>
                {l.name} · {l.email}
              </legend>
              {data.rooms.map((room) => {
                const grant = data.grants.find(
                  (g) => g.userId === l._id && g.groupId === room.groupId,
                );
                return (
                  <p key={room._id}>
                    {room.name} · {grant?.active ? "Granted" : "Not granted"}
                    <button
                      className="btn"
                      disabled={busy || reason.trim().length < 10}
                      onClick={() =>
                        command(grant?.active ? "revoke" : "grant", {
                          userId: l._id,
                          groupId: room.groupId,
                          version: grant?.version || 0,
                          reason,
                        })
                      }
                    >
                      {grant?.active ? "Revoke" : "Grant"} {room.name}
                    </button>
                  </p>
                );
              })}
            </fieldset>
          ))}
        </section>
      )}
    </>
  );
}
