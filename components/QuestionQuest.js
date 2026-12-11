"use client";
import { useEffect, useRef, useState } from "react";
import fetch, { collegeStorageKey } from "@/lib/college-fetch.js";
import QuestionQuestResults from "./QuestionQuestResults";
import { createForegroundUpdates } from "@/lib/foreground-updates.js";
import LiveUpdateStatus from "./LiveUpdateStatus";
import Link from "./WorkspaceLink";
import { prefix } from "@/lib/catalog.js";
import PrivateLiveRegion from "./PrivateLiveRegion";

export default function QuestionQuest({ user }) {
  const [data, setData] = useState(null),
    [week, setWeek] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState("checking"),
    [fresh, setFresh] = useState(false);
  const generation = useRef(0),
    live = useRef(null),
    pending = useRef(false);
  const scope = collegeStorageKey(
    `quest:${user._id}:${user.role}:${user.cohortId || "alpha"}`,
  );
  async function load(
    before,
    append = false,
    signal,
    alive = () => true,
    poll = false,
  ) {
    const token = ++generation.current;
    const params = new URLSearchParams();
    if (week) params.set("week", String(week));
    if (before) params.set("before", before);
    let response = await fetch(`/api/question-quest?${params}`, {
      cache: "no-store",
      signal,
    });
    let result = await response.json();
    if (response.status === 403 && user.role === "MISSION_COMMANDER") {
      params.set("view", "results");
      response = await fetch(`/api/question-quest?${params}`, {
        cache: "no-store",
        signal,
      });
      result = await response.json();
      if (response.ok) result.privateQueueUnavailable = true;
    }
    if (token !== generation.current || !alive()) return;
    if (!response.ok) {
      setData(null);
      throw Object.assign(Error(result.error), { status: response.status });
    }
    setData((old) =>
      append
        ? {
            ...result,
            scope,
            privateRead: token,
            questions: [
              ...(old?.scope === scope ? old.questions : []),
              ...result.questions,
            ],
          }
        : {
            ...result,
            scope,
            privateRead: token,
            questions:
              poll && old?.scope === scope && old.week === result.week
                ? [
                    ...new Map(
                      [
                        ...old.questions.filter((q) =>
                          result.groups?.some((g) => g.id === q.groupId),
                        ),
                        ...result.questions,
                      ].map((q) => [q.id, q]),
                    ).values(),
                  ].sort(
                    (a, b) =>
                      Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
                      b.id.localeCompare(a.id),
                  )
                : result.questions,
          },
    );
    setError("");
  }
  useEffect(() => {
    setData(null);
    setError("");
    setFresh(false);
    const transport = createForegroundUpdates({
      blocked: () => pending.current,
      read: (signal, alive) => load(null, false, signal, alive, true),
      interval: 4000,
      onStatus: (next) => {
        setStatus(next);
        if (next === "live") setFresh(true);
        else if (
          ["offline", "paused", "retrying", "access-ended"].includes(next)
        )
          setFresh(false);
      },
      onError: (error) =>
        setError(error.message || "Quest updates are unavailable."),
      onSessionEnd: () => {
        generation.current++;
        setFresh(false);
        setData(null);
        setError("Question Quest access ended. Reload the workspace to check your current session and permissions.");
      },
    });
    live.current = transport;
    return () => {
      generation.current++;
      transport.stop();
      if (live.current === transport) live.current = null;
    };
  }, [scope, week]); // Reset all private content when account, college, cohort or week changes.
  async function command(action, body = {}) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError("");
    const token = generation.current;
    try {
      const response = await fetch("/api/question-quest", {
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
      pending.current = false;
      setBusy(false);
    }
  }
  if (!data || data.scope !== scope)
    return error ? (
      <section className="panel">
        <h2>Question Quest</h2>
        <p role="alert">{error}</p>
        <LiveUpdateStatus status={status}/><button className="btn" onClick={() => status==="access-ended"?window.location.reload():live.current?.refresh()}>
          {status==="access-ended"?"Reload workspace":"Retry"}
        </button>
      </section>
    ) : null;
  if (data.state === "UNCONFIGURED" && !data.canPrepare) return null;
  return (
    <div className="quest-panel">
      <LiveUpdateStatus status={status} />
      <PrivateLiveRegion ready={fresh}>
        <QuestPanel
          key={`${scope}:${data.week}`}
          user={user}
          data={data}
          busy={busy}
          error={error}
          command={command}
          load={load}
          setWeek={setWeek}
          scope={scope}
          setError={setError}
        />
      </PrivateLiveRegion>
    </div>
  );
}
export function QuestPanel({
  user,
  data,
  busy = false,
  error = "",
  command,
  load,
  setWeek,
  scope = "quest",
  setError,
}) {
  const cc = user.role === "CENTRE_COMMAND",
    mc = user.role === "MISSION_COMMANDER";
  const [text, setText] = useState(""),
    [kind, setKind] = useState("HELP"),
    [groupMCs, setMCs] = useState({}),
    [sprintId, setSprint] = useState("");
  const [reason, setReason] = useState("");
  const request = useRef(null);
  if (cc && !data.canPrepare) return null;
  if (!cc && data.state === "UNCONFIGURED") return null;
  return (
    <section className="panel quest-panel" aria-label="Private Question Quest">
      <h2>Question Quest · private questions</h2>
      <Link className="btn" href={`/${prefix(user.role)}/question-quest`}>
        Open focused Quest view
      </Link>
      <p>
        Week {data.week} · {data.state.replaceAll("_", " ")}
        {data.timeZone ? ` · ${data.timeZone}` : ""}
      </p>
      <nav className="button-row" aria-label="Quest weeks">
        {(cc ? [1, 2, 3, 4, 5, 6] : data.weeks.map((w) => w.week)).map((w) => (
          <button
            className="btn"
            key={w}
            aria-pressed={data.week === w}
            disabled={busy}
            onClick={() => setWeek(w)}
          >
            Week {w}
          </button>
        ))}
      </nav>
      {error && <p role="alert">{error}</p>}
      {data.state === "BASELINE_PENDING" ? (
        <>
          <p>
            Submit and seal your independent baseline, then obtain CC usability
            verification. No minimum mark is required.
          </p>
          {data.baseline?.submitted && !data.baseline.sealed && (
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                command("seal-baseline", { version: data.baseline.version })
              }
            >
              Seal submitted baseline
            </button>
          )}
          {data.baseline?.sealed && (
            <p>
              Your baseline is sealed. CC must verify access to its current
              submission.
            </p>
          )}
        </>
      ) : (
        <>
          <QuestionQuestResults
            key={`${scope}:${data.week}`}
            data={data}
            user={user}
            busy={busy}
            command={command}
          />
          {data.privateQueueUnavailable && (
            <p>
              No private queue is assigned to you for this week. Cohort results
              remain visible.
            </p>
          )}
          {cc && (
            <>
              {data.state === "UNCONFIGURED" && (
                <>
                  <p>
                    Prepare from saved groups and the released programme. This
                    does not change assignments or deadlines.
                  </p>
                  {data.week === 1 ? (
                    (data.preparationGroups || []).map((g) => (
                      <fieldset key={g.id}>
                        <legend>{g.name}</legend>
                        <div className="button-row">
                          {(data.commanders || []).map((m) => (
                            <button
                              className="btn"
                              key={m._id}
                              aria-pressed={groupMCs[g.id] === m._id}
                              onClick={() =>
                                setMCs((old) => ({ ...old, [g.id]: m._id }))
                              }
                            >
                              {m.name}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    ))
                  ) : (
                    <div className="button-row">
                      {(data.sprints || [])
                        .filter((s) => s.data.number === data.week - 1)
                        .map((s) => (
                          <button
                            className="btn"
                            key={s._id}
                            aria-pressed={sprintId === s._id}
                            onClick={() => setSprint(s._id)}
                          >
                            Sprint {s.data.number} · {s._id}
                          </button>
                        ))}
                    </div>
                  )}
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => command("prepare", { groupMCs, sprintId })}
                  >
                    Prepare weekly Quest
                  </button>
                </>
              )}
              {["PREPARED", "OPEN"].includes(data.state) && (
                <>
                  <label>
                    Release or closure reason
                    <textarea
                      maxLength={4000}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                  <button
                    className="btn"
                    disabled={busy || reason.trim().length < 10}
                    onClick={() =>
                      command(data.state === "PREPARED" ? "open" : "close", {
                        reason,
                      })
                    }
                  >
                    {data.state === "PREPARED"
                      ? "Release Quest"
                      : "Close Quest submissions"}
                  </button>
                  {data.state === "PREPARED" && (
                    <button
                      className="btn"
                      disabled={busy || reason.trim().length < 10}
                      onClick={() =>
                        command("prepare", {
                          reason,
                          groupMCs: data.groupMCs,
                          sprintId: data.sprintId,
                        })
                      }
                    >
                      Refresh prepared source with reason
                    </button>
                  )}
                </>
              )}
              {data.groups?.length > 0 && data.state !== "FINALIZED" && (
                <section aria-label="Private queue staffing">
                  <h3>Private queue staffing</h3>
                  <p>
                    Changing the MC keeps the saved weekly roster and award
                    history.
                  </p>
                  {data.groups.map((g) => (
                    <fieldset key={g.id}>
                      <legend>{g.name}</legend>
                      <label>
                        Staff assignment reason
                        <textarea
                          value={reason}
                          maxLength={4000}
                          onChange={(e) => setReason(e.target.value)}
                        />
                      </label>
                      <div className="button-row">
                        {(data.commanders || []).map((m) => (
                          <button
                            className="btn"
                            key={m._id}
                            disabled={busy || reason.trim().length < 10}
                            onClick={() =>
                              command("assign-mc", {
                                groupId: g.id,
                                commanderId: m._id,
                                reason,
                              })
                            }
                          >
                            Assign {m.name}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                </section>
              )}
            </>
          )}
          {!cc && !mc && (
            <>
              <p>
                {data.slotsUsed || 0}/2 competition slots used. Successful
                competition submissions use a slot, including zero awards.
                Private help questions have no weekly quota.
              </p>
              {data.canSubmit && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    request.current ||= crypto.randomUUID();
                    if (
                      await command("submit", {
                        text,
                        entryKind: kind,
                        requestId: request.current,
                      })
                    ) {
                      setText("");
                      request.current = null;
                    }
                  }}
                >
                  <div className="button-row">
                    {["HELP", "COMPETITION"].map((k) => (
                      <button
                        type="button"
                        className="btn"
                        key={k}
                        aria-pressed={kind === k}
                        disabled={busy}
                        onClick={() => {
                          setKind(k);
                          request.current = null;
                        }}
                      >
                        {k === "HELP" ? "Private help" : "Competition question"}
                      </button>
                    ))}
                  </div>
                  <label>
                    Your question
                    <textarea
                      required
                      minLength={10}
                      maxLength={6000}
                      value={text}
                      disabled={busy}
                      onChange={(e) => {
                        setText(e.target.value);
                        request.current = null;
                      }}
                    />
                  </label>
                  <button
                    className="btn"
                    disabled={
                      busy || (kind === "COMPETITION" && data.slotsUsed >= 2)
                    }
                  >
                    Submit privately
                  </button>
                </form>
              )}
            </>
          )}
          {(data.questions || []).map((q) => (
            <QuestThread
              key={`${scope}:${q.id}`}
              question={q}
              cc={cc}
              mc={mc}
              busy={busy}
              command={command}
              state={data.state}
              canCorrect={
                data.state !== "UNDER_REVIEW" ||
                data.results?.affectedQuestionIds?.includes(q.id)
              }
              weekVersion={data.version}
              wall={data.results?.wall || []}
              today={data.today}
            />
          ))}
          {data.next && (
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                load(data.next, true).catch((e) => setError(e.message))
              }
            >
              Load older questions
            </button>
          )}
          <button
            className="btn"
            disabled={busy}
            onClick={() => load().catch((e) => setError(e.message))}
          >
            Refresh private queue
          </button>
        </>
      )}
    </section>
  );
}
function QuestThread({
  question: q,
  cc,
  mc,
  busy,
  command,
  state,
  canCorrect = true,
  weekVersion,
  wall,
  today,
}) {
  const [reply, setReply] = useState(""),
    [note, setNote] = useState(""),
    [grade, setGrade] = useState("ZERO"),
    [sincere, setSincere] = useState(true),
    [mode, setMode] = useState("TEXT");
  return (
    <article className="panel">
      <h3>
        {q.entryKind === "HELP"
          ? "Private help"
          : `Competition · slot ${q.slot}`}
        {cc || mc ? ` · ${q.gamerId}` : ""}
      </h3>
      <p style={{ whiteSpace: "pre-wrap" }}>{q.text}</p>
      {q.award && (
        <p>
          {q.award.grade} · {q.award.points} Quest points ·{" "}
          {q.award.sincere
            ? "Genuine participation"
            : "Not genuine participation"}
          <br />
          {q.award.reason}
        </p>
      )}
      {(q.judgements || []).length > 1 && (
        <section aria-label="Judgement history">
          <h4>Judgement history</h4>
          {q.judgements.map((j, i) => (
            <p key={i}>
              {j.operation} · {j.grade} · {j.points} points · {j.reason}
            </p>
          ))}
        </section>
      )}
      {q.entryKind === "COMPETITION" &&
        state !== "FINALIZED" &&
        ((mc && !q.award) || (cc && q.award && canCorrect)) && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await command(cc ? "correct" : "judge", {
                  id: q.id,
                  version: q.version,
                  grade,
                  sincere,
                  reason: note,
                })
              )
                setNote("");
            }}
          >
            <div className="button-row">
              {["ZERO", "GOOD", "STRONG", "OUTSTANDING"].map((g) => (
                <button
                  className="btn"
                  type="button"
                  key={g}
                  aria-pressed={grade === g}
                  onClick={() => setGrade(g)}
                >
                  {g}
                </button>
              ))}
            </div>
            <label>
              <input
                type="checkbox"
                checked={sincere}
                onChange={(e) => setSincere(e.target.checked)}
              />
              Genuine participation (a sincere zero counts)
            </label>
            <label>
              Evidence and reason
              <textarea
                required
                minLength={10}
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <button className="btn" disabled={busy}>
              {cc ? "Record audited correction" : "Record judgement"}
            </button>
          </form>
        )}
      <section aria-label="Private follow-up">
        {q.replies.map((r) => (
          <p key={r.id}>
            <strong>
              {r.role === "GAMER"
                ? "Player"
                : r.role === "MISSION_COMMANDER"
                  ? "MC"
                  : "CC"}
              {r.mode === "ONE_TO_ONE_NOTE" ? " · 1:1 note" : ""}:
            </strong>{" "}
            {r.text}
          </p>
        ))}
      </section>
      {mc && state === "OPEN" && q.award && q.entryKind === "COMPETITION" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await command("select-wall", {
              id: q.id,
              weekVersion,
              questionVersion: q.version,
              wallVersion: wall.find((w) => w.dayKey === today)?.version,
              reason: note,
            });
          }}
        >
          <label>
            Question of the Day selection/replacement reason
            <textarea
              required
              minLength={10}
              maxLength={4000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button className="btn" disabled={busy}>
            Select as today's public question
          </button>
        </form>
      )}
      {["OPEN", "CLOSED"].includes(state) && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await command("reply", {
                id: q.id,
                version: q.version,
                text: reply,
                mode,
              })
            )
              setReply("");
          }}
        >
          {(cc || mc) && (
            <div className="button-row">
              {["TEXT", "ONE_TO_ONE_NOTE"].map((m) => (
                <button
                  type="button"
                  className="btn"
                  key={m}
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                >
                  {m === "TEXT" ? "Private reply" : "Document private 1:1"}
                </button>
              ))}
            </div>
          )}
          <label>
            Private follow-up
            <textarea
              required
              maxLength={4000}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
            />
          </label>
          <button className="btn" disabled={busy}>
            Save private follow-up
          </button>
        </form>
      )}
    </article>
  );
}
