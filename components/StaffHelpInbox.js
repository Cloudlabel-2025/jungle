"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  MessageSquare,
  AlertCircle,
  Send,
  RefreshCw,
  Headset,
  ChevronRight,
  ShieldCheck,
  Clock3,
  UserRound,
} from "lucide-react";
import fetch from "@/lib/college-fetch.js";

export function useStaffHelpInbox({ user, scopeKey }) {
  const enabled =
    !user?.mustChangePassword &&
    ["CENTRE_COMMAND", "MISSION_COMMANDER"].includes(user?.role);
  const [open, setOpen] = useState(false),
    [data, setData] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [notice, setNotice] = useState(false),
    [view, setView] = useState("open"),
    [page, setPage] = useState(0);
  const request = useRef(null),
    generation = useRef(0),
    previous = useRef(null),
    identity = `${scopeKey}:${user?._id}:${user?.role}`;
  const reload = useCallback(async () => {
    if (!enabled) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const current = ++generation.current;
    const timer = setTimeout(() => controller.abort(), 15000);
    setLoading(true);
    try {
      const response = await fetch(
          `/api/staff-help?view=${view}&page=${page}`,
          { cache: "no-store", signal: controller.signal },
        ),
        result = await response.json();
      if (current !== generation.current || controller.signal.aborted) return;
      if (!response.ok) {
        if ([401, 403].includes(response.status)) setData(null);
        throw Error(result.error || "Player help could not be loaded.");
      }
      setData({ ...result, identity });
      setError("");
      const latest = +new Date(result.latestRequestAt) || 0;
      if (
        previous.current !== null &&
        (result.counts.pending > previous.current.pending ||
          latest > previous.current.latest)
      )
        setNotice(true);
      if (!result.counts.pending) setNotice(false);
      previous.current = {
        pending: result.counts.pending,
        latest: Math.max(previous.current?.latest || 0, latest),
      };
    } catch (failure) {
      if (current === generation.current)
        setError(
          controller.signal.aborted
            ? "Player help took too long to load. Please retry."
            : failure.message,
        );
    } finally {
      clearTimeout(timer);
      if (current === generation.current) setLoading(false);
    }
  }, [enabled, identity, view, page]);
  useEffect(() => {
    setData(null);
    setOpen(false);
    setNotice(false);
    previous.current = null;
  }, [identity]);
  useEffect(() => {
    if (!enabled) return;
    reload();
    const resume = () => {
      if (document.visibilityState === "visible") reload();
    };
    const timer = setInterval(resume, 30000);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      generation.current++;
      request.current?.abort();
    };
  }, [enabled, reload]);
  return {
    enabled,
    open: enabled && open,
    setOpen,
    data: enabled && data?.identity === identity ? data : null,
    error,
    loading,
    reload,
    view,
    page,
    setView: (value) => {
      setView(value);
      setPage(0);
      setData(null);
    },
    setPage: (value) => {
      setPage(value);
      setData(null);
    },
    notice,
    show: () => {
      setNotice(false);
      setOpen(true);
    },
    dismissNotice: () => setNotice(false),
  };
}
export function StaffHelpButton({ help }) {
  if (!help.enabled) return null;
  return (
    <button
      type="button"
      className={`staff-help-trigger${help.data?.counts.pending ? " needs-attention" : ""}`}
      aria-pressed={help.open}
      aria-label={`Player Help${help.data ? ` (${help.data.counts.pending} awaiting reply)` : help.error ? " (unable to refresh)" : " (loading)"}`}
      onClick={help.show}
    >
      <span className="staff-help-emblem" aria-hidden="true"><Headset size={22} /><i /></span>
      <span className="staff-help-trigger-label">Player Help<small>{help.error ? "Refresh needed" : help.data?.counts.pending ? "Your crew is waiting" : "Crew support"}</small></span>
      {help.data && <strong>{help.data.counts.pending}</strong>}
    </button>
  );
}
export function StaffHelpBanner({ help, compact = false }) {
  if (!help.enabled || help.open) return null;
  if (compact && !help.notice) return null;
  return (
    <section
      className="staff-help-banner"
      role={help.notice ? "status" : undefined}
      aria-label="Player help requests"
    >
      <span className="staff-help-emblem" aria-hidden="true"><Headset size={25} /><i /></span>
      <div>
        <strong>
          {help.notice
            ? "New player help needs your attention"
            : help.data
              ? `${help.data.counts.pending} player ${help.data.counts.pending === 1 ? "request needs" : "requests need"} a reply`
              : "Player Help"}
        </strong>
        <p>
          {help.error
            ? "The help queue could not refresh. Open it to retry."
            : help.data
              ? `${help.data.counts.unassigned} unassigned · ${help.data.counts.overdue} overdue · Tickets and Ask MC in one inbox.`
              : "Loading tickets and Ask MC questions…"}
        </p>
      </div>
      <button className="btn primary" onClick={help.show}>
        View & respond
      </button>
      {compact && (
        <button className="btn small" onClick={help.dismissNotice}>
          Dismiss
        </button>
      )}
    </section>
  );
}
const stamp = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
export default function StaffHelpInbox({ help }) {
  const [selected, setSelected] = useState(null),
    [reading, setReading] = useState(false),
    [visibleRequests, setVisibleRequests] = useState(6),
    [drafts, setDrafts] = useState({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [category, setCategory] = useState("EXPERIENCE");
  const sending = useRef(false),
    rows = help.data?.rows || [],
    row = rows.find((r) => r.key === selected) || rows[0],
    draft = drafts[row?.key] || "",
    cc = help.data?.role === "CENTRE_COMMAND";
  const pageNode = useRef(null),
    threadNode = useRef(null),
    composerNode = useRef(null);
  useEffect(() => {
    const input = composerNode.current;
    if (!input || !help.open) return;
    const resize = () => {
      input.style.height = "auto";
      input.style.height = `${input.scrollHeight}px`;
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [draft, help.open, row?.key, reading]);
  useEffect(() => {
    if (help.open) {
      pageNode.current?.focus({ preventScroll: true });
      pageNode.current?.scrollIntoView({ block: "start" });
    }
  }, [help.open]);
  useEffect(() => {
    if (selected && reading) {
      threadNode.current?.focus({ preventScroll: true });
      threadNode.current?.scrollIntoView({ block: "start" });
    }
  }, [selected, reading]);
  useEffect(() => {
    setVisibleRequests(6);
    setReading(false);
  }, [help.view, help.page]);
  async function send(route, body, message, clear = false) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(`/api/${route}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        }),
        result = await response.json();
      if (!response.ok)
        throw Error(result.error || "Your response could not be saved.");
      if (clear) setDrafts((previous) => ({ ...previous, [row.key]: "" }));
      setSuccess(`${message} (${row.name})`);
      await help.reload();
    } catch (failure) {
      setError(
        controller.signal.aborted
          ? "The response was not confirmed. Refresh the thread before trying again. Your draft is kept here."
          : failure.message,
      );
    } finally {
      sending.current = false;
      clearTimeout(timer);
      setBusy(false);
    }
  }
  const canReply =
    row &&
    (row.kind === "question"
      ? row.status !== "RESOLVED"
      : ["ASSIGNED", "IN_PROGRESS", "RESPONDED"].includes(row.status));
  return (
    <section
      className={`staff-help-inbox${reading ? " is-reading" : ""}`}
      aria-label="Player Help inbox"
      ref={pageNode}
      tabIndex={-1}
    >
      <header className="staff-help-heading">
        <div className="staff-help-title">
          <span className="staff-help-crest" aria-hidden="true"><Headset size={34} /><span /></span>
          <div>
          <span className="eyebrow">CREW SUPPORT / CC & MC</span>
          <h1>
            Player Help
          </h1>
          <p>A little guidance. A player back on their journey.</p>
          </div>
        </div>
        <button
          className="btn"
          disabled={busy}
          onClick={() => help.setOpen(false)}
        >
          <ArrowLeft size={16} />
          Back to workspace
        </button>
      </header>
      <div className="staff-help-summary">
        <span>
          <MessageSquare size={18} aria-hidden="true" /><strong>{help.data?.counts.pending ?? "—"}</strong> awaiting reply
        </span>
        <span>
          <UserRound size={16} aria-hidden="true" /><strong>{help.data?.counts.unassigned ?? "—"}</strong> unassigned
          tickets
        </span>
        <span>
          <Clock3 size={16} aria-hidden="true" /><strong>{help.data?.counts.overdue ?? "—"}</strong> overdue
        </span>
      </div>
      <nav className="staff-help-filters" aria-label="Help queue">
        <div>
          {[
            ["open", "Open requests"],
            ["resolved", "Resolved"],
            ["all", "All requests"],
          ].map(([id, title]) => (
            <button
              className="btn"
              key={id}
              aria-pressed={help.view === id}
              disabled={busy || help.loading}
              onClick={() => {
                setSelected(null);
                setReading(false);
                setError("");
                setSuccess("");
                help.setView(id);
              }}
            >
              {title}
            </button>
          ))}
        </div>
        <button
          className="btn small"
          disabled={help.loading || busy}
          onClick={help.reload}
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </nav>
      {help.error && (
        <p role="alert" className="staff-help-error">
          {help.error}{" "}
          <button className="btn small" onClick={help.reload}>
            Retry
          </button>
        </p>
      )}
      {!help.data && help.loading && (
        <p role="status">Loading player requests…</p>
      )}
      {help.data && (
        <div className="staff-help-layout">
          <nav className="staff-help-queue" aria-label="Player requests">
            <h2 className="staff-help-queue-title">Player requests</h2>
            <p className="staff-help-queue-count">
              {help.data.total} requests · Page {help.page + 1} of{" "}
              {help.data.pages}
            </p>
            {!rows.length && (
              <p className="staff-help-empty">No requests in this queue.</p>
            )}
            {rows.slice(0, visibleRequests).map((item) => (
              <button
                className={`staff-help-request${row?.key === item.key ? " is-selected" : ""}`}
                key={item.key}
                aria-pressed={row?.key === item.key}
                disabled={busy}
                onClick={() => {
                  setSelected(item.key);
                  setReading(true);
                  setError("");
                  setSuccess("");
                }}
              >
                <span>
                  {item.kind === "ticket" ? "PRIVATE TICKET" : "ASK MC"}
                  {item.pending && <b>Needs reply</b>}
                </span>
                <strong><span className="staff-help-initial" aria-hidden="true">{item.name?.trim().charAt(0) || "P"}</span>{item.name}<ChevronRight size={16} aria-hidden="true" /></strong>
                <p>{item.text}</p>
                <small>
                  {item.status.replaceAll("_", " ")} · {stamp(item.createdAt)}
                  {item.overdue ? " · OVERDUE" : ""}
                  {item.escalated ? " · ESCALATED" : ""}
                </small>
              </button>
            ))}
            {rows.length > visibleRequests && <button className="staff-help-show-more" onClick={() => setVisibleRequests(count => count + 6)}>Show more requests <span>{rows.length - visibleRequests} more</span></button>}
            {help.data.pages > 1 && (
              <div className="staff-help-paging">
                <button
                  className="btn small"
                  disabled={busy || help.page === 0 || help.loading}
                  onClick={() => help.setPage(help.page - 1)}
                >
                  Previous
                </button>
                <button
                  className="btn small"
                  disabled={
                    busy || help.page + 1 >= help.data.pages || help.loading
                  }
                  onClick={() => help.setPage(help.page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </nav>
          <article
            className="staff-help-conversation"
            aria-label="Request and reply"
            ref={threadNode}
            tabIndex={-1}
          >
            <button type="button" className="btn small staff-help-back-to-list" onClick={() => {
              setReading(false);
              pageNode.current?.focus({ preventScroll: true });
              pageNode.current?.scrollIntoView({ block: "start" });
            }}><ArrowLeft size={16} />All player requests</button>
            {row ? (
              <>
                <header className="staff-help-conversation-heading">
                  <span className="staff-help-person" aria-hidden="true">{row.name?.trim().charAt(0) || "P"}</span>
                  <div>
                  <span className="eyebrow">
                    {row.kind === "ticket"
                      ? "PRIVATE SUPPORT TICKET"
                      : "ASK MC QUESTION"}
                  </span>
                  <h2>Request from {row.name}</h2>
                  <p>
                    {row.ownerName} · {row.status.replaceAll("_", " ")}
                  </p>
                  </div>
                </header>
                <div className="staff-help-player-message">
                  <MessageSquare size={18} />
                  <div>
                    <strong>{row.name}</strong>
                    <p>{row.text}</p>
                    <small>{stamp(row.createdAt)}</small>
                  </div>
                </div>
                <div className="staff-help-thread" aria-label="Responses">
                  {!!row.replies.length && <h3>Conversation</h3>}
                  {row.replies.map((reply) => (
                    <div key={reply.id}>
                      <strong>{reply.by}</strong>
                      <p>{reply.text}</p>
                      <small>{stamp(reply.at)}</small>
                    </div>
                  ))}
                </div>
                {cc &&
                  row.kind === "ticket" &&
                  !row.assignedTo &&
                  !["RESOLVED", "CLOSED"].includes(row.status) && (
                    <section className="staff-help-triage">
                      <h3>Prepare this request for a reply</h3>
                      {!row.category ? (
                        <>
                          <p>Choose a category first.</p>
                          <div className="staff-help-category-buttons">
                            {[
                              ["EXPERIENCE", "Experience"],
                              ["COGNITION", "Learning & understanding"],
                              ["EXPERT_INTERVENTION_NEEDED", "Expert help"],
                            ].map(([id, title]) => (
                              <button
                                className="btn small"
                                key={id}
                                aria-pressed={category === id}
                                disabled={busy}
                                onClick={() => setCategory(id)}
                              >
                                {title}
                              </button>
                            ))}
                          </div>
                          <button
                            className="btn"
                            disabled={busy}
                            onClick={() =>
                              send(
                                "support/ticket-classify",
                                {
                                  ticketId: row.id,
                                  category,
                                  tags: [],
                                  reason:
                                    "Classified from the Player Help inbox.",
                                },
                                "Category saved. Now assign an owner.",
                              )
                            }
                          >
                            Save category
                          </button>
                        </>
                      ) : (
                        <>
                          <p>
                            Assign an owner. Choose yourself to respond as CC.
                          </p>
                          <div className="staff-help-owner-buttons">
                            {help.data.operators.map((operator) => (
                              <button
                                className="btn small"
                                key={operator._id}
                                disabled={busy}
                                onClick={() =>
                                  send(
                                    "support/ticket-assign",
                                    {
                                      ticketId: row.id,
                                      userId: operator._id,
                                      reason:
                                        "Assigned from the Player Help inbox.",
                                    },
                                    "Owner assigned. You can now reply here.",
                                  )
                                }
                              >
                                Assign to {operator.name}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </section>
                  )}
                {error && (
                  <p role="alert" className="staff-help-error">
                    {error}
                  </p>
                )}
                {success && (
                  <p role="status" className="staff-help-success">
                    {success}
                  </p>
                )}
                {canReply ? (
                  <form
                    className="staff-help-composer"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const minimum = row.kind === "ticket" ? 20 : 5;
                      if (draft.trim().length < minimum) {
                        setError(
                          `Enter at least ${minimum} characters of useful guidance.`,
                        );
                        return;
                      }
                      return send(
                        row.kind === "ticket"
                          ? "support/ticket-response"
                          : "week1/program/reply",
                        row.kind === "ticket"
                          ? { ticketId: row.id, guidance: draft }
                          : { ticketId: row.id, text: draft, resolve: false },
                        "Reply saved. It is visible to the player.",
                        true,
                      );
                    }}
                  >
                    <label htmlFor="player-help-reply">
                      <Send size={17} aria-hidden="true" />Your response to {row.name}
                    </label>
                    <textarea
                      id="player-help-reply"
                      ref={composerNode}
                      maxLength={4000}
                      required
                      disabled={busy}
                      rows={5}
                      value={draft}
                      onChange={(event) =>
                        setDrafts((previous) => ({
                          ...previous,
                          [row.key]: event.target.value,
                        }))
                      }
                      placeholder="Explain what to do next, or ask for the details you need…"
                    />
                    <div>
                      <button className="btn primary" disabled={busy}>
                        <Send size={16} />
                        {busy ? "Saving…" : "Send reply"}
                      </button>
                      {row.kind === "question" && (
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() => {
                            if (draft.trim().length < 5) {
                              setError(
                                "Enter at least 5 characters for your answer.",
                              );
                              return;
                            }
                            return send(
                              "week1/program/reply",
                              { ticketId: row.id, text: draft, resolve: true },
                              "Answer saved and question resolved.",
                              true,
                            );
                          }}
                        >
                          Send & resolve
                        </button>
                      )}
                    </div>
                    <small>
                      <ShieldCheck size={14} aria-hidden="true" />
                      Your response stays private. Sending a reply does not
                      approve a task or change rewards.
                    </small>
                  </form>
                ) : (
                  <p className="staff-help-empty">
                    <AlertCircle size={16} />
                    {row.kind === "ticket" && !row.assignedTo
                      ? "Assign this ticket before replying."
                      : "This request cannot receive a reply in its current state."}
                  </p>
                )}
              </>
            ) : (
              <p className="staff-help-empty">
                Select a request to read and respond.
              </p>
            )}
          </article>
        </div>
      )}
    </section>
  );
}
