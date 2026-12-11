"use client";
import { useEffect, useRef, useState } from "react";
import { Radio, Send, Users, Flag, RefreshCw } from "lucide-react";
import fetch, { collegeStorageKey } from "@/lib/college-fetch.js";
import {
  createMessageSender,
  mergeMessages,
  messageGroups,
} from "@/lib/team-message-display.js";
import { Panel, Avatar, Badge } from "./ui";
import { createForegroundUpdates } from "@/lib/foreground-updates.js";
import LiveUpdateStatus from "./LiveUpdateStatus";
import PrivateLiveRegion from "./PrivateLiveRegion";

const clock = (value) =>
  new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export default function TeamMessages({
  user,
  initialMessages = [],
  roster = [],
  embedded = false,
  discussionWeek,
  initialChannel,
}) {
  const staff = user.role !== "GAMER";
  const [channel, setChannel] = useState(
    initialChannel || (staff ? "ALL" : user.teamId),
  );
  useEffect(() => {
    setChannel(initialChannel || (staff ? "ALL" : user.teamId));
  }, [
    user._id,
    user.cohortId,
    user.teamId,
    user.role,
    initialChannel,
    discussionWeek,
  ]);
  const [teams, setTeams] = useState([]),
    [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState(""),
    [blocker, setBlocker] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [ready, setReady] = useState(false),
    [canSend, setCanSend] = useState(false),
    [status, setStatus] = useState("checking"),
    [fresh, setFresh] = useState(false);
  const [sending, setSending] = useState(false),
    [loadingOlder, setLoadingOlder] = useState(false),
    [cursor, setCursor] = useState(null);
  const [draftLoadedKey, setDraftLoadedKey] = useState("");
  const draftKey = collegeStorageKey(
    discussionWeek
      ? `team-message-draft:${user._id}:quest:${discussionWeek}:${channel}`
      : `team-message-draft:${user._id}:${channel}`,
  );
  const generation = useRef(0),
    reads = useRef(0),
    inFlight = useRef(false),
    stream = useRef(),
    nearBottom = useRef(true),
    pageLoaded = useRef(false);
  const fetching = useRef(null);
  useEffect(() => {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(draftKey) || "null");
    } catch {}
    setDraft(
      typeof saved?.message === "string" ? saved.message.slice(0, 2000) : "",
    );
    setBlocker(saved?.blocker === true);
    setDraftLoadedKey(draftKey);
  }, [draftKey]);
  useEffect(() => {
    if (draftLoadedKey !== draftKey) return;
    try {
      if (draft)
        sessionStorage.setItem(
          draftKey,
          JSON.stringify({ message: draft, blocker }),
        );
      else sessionStorage.removeItem(draftKey);
    } catch {}
  }, [draftKey, draftLoadedKey, draft, blocker]);
  const sender = useRef();
  const senderScope = useRef();
  const sendKey = collegeStorageKey(
    discussionWeek
      ? `team-message-pending:${user._id}:quest:${discussionWeek}:${channel}`
      : `team-message-pending:${user._id}:${channel}`,
  );
  if (!sender.current || senderScope.current !== sendKey) {
    senderScope.current = sendKey;
    sender.current = createMessageSender(
      async (payload) => {
        const response = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(15000),
        });
        const result = await response.json();
        if (!response.ok)
          throw Error(
            result.error ||
              "Message could not be sent. Your draft is retained.",
          );
        return result;
      },
      undefined,
      {
        read: () => JSON.parse(sessionStorage.getItem(sendKey) || "null"),
        write: (record) =>
          sessionStorage.setItem(sendKey, JSON.stringify(record)),
        remove: () => sessionStorage.removeItem(sendKey),
      },
    );
  }
  async function load(
    before = null,
    epoch = generation.current,
    signal,
    alive = () => true,
    managed = false,
  ) {
    if (!before && fetching.current?.epoch === epoch) return;
    const read = before ? null : ++reads.current;
    const token = { epoch, read };
    if (!before) fetching.current = token;
    const query = new URLSearchParams(
      channel === "ALL" ? { audience: "ALL" } : { teamId: channel || "" },
    );
    if (before) query.set("before", before);
    if (discussionWeek) query.set("discussionWeek", String(discussionWeek));
    try {
      const response = await fetch(`/api/messages?${query}`, {
        cache: "no-store",
        signal: signal || AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (
        epoch !== generation.current ||
        (read && read !== reads.current) ||
        !alive()
      )
        return;
      if (!response.ok) {
        if ([401, 403].includes(response.status)) {
          setCanSend(false);
          setMessages([]);
        }
        throw Object.assign(
          Error(result.error || "Messages could not be loaded."),
          { status: response.status },
        );
      }
      setTeams(result.teams);
      setCanSend(result.canSend);
      setReady(true);
      setError("");
      setMessages((old) => mergeMessages(old, result.messages));
      // Refreshes must not move the older-history cursor back to the first page.
      if (before || !pageLoaded.current) setCursor(result.nextCursor);
      pageLoaded.current = true;
    } catch (e) {
      if (epoch === generation.current) setError(e.message);
      if (managed) throw e;
    } finally {
      if (fetching.current === token) fetching.current = null;
    }
  }
  useEffect(() => {
    const epoch = ++generation.current;
    setMessages([]);
    setReady(false);
    setCanSend(false);
    setCursor(null);
    setError("");
    setNotice("");
    nearBottom.current = true;
    pageLoaded.current = false;
    setFresh(false);
    const transport = createForegroundUpdates({
      blocked: () => inFlight.current,
      read: (signal, alive) => load(null, epoch, signal, alive, true),
      interval: 5000,
      onStatus: (next) => {
        setStatus(next);
        if (next === "live") setFresh(true);
        else if (
          ["offline", "paused", "retrying", "access-ended"].includes(next)
        )
          setFresh(false);
      },
      onSessionEnd: () => {
        generation.current++;
        setFresh(false);
        setMessages([]);
        setCanSend(false);
        setDraft("");
        setBlocker(false);
        sender.current = null;
        try {
          sessionStorage.removeItem(draftKey);
          sessionStorage.removeItem(sendKey);
        } catch {}
      },
    });
    return () => {
      transport.stop();
      generation.current++;
    };
  }, [channel, user._id, user.cohortId, draftKey]);
  const groups = messageGroups(messages, channel === "ALL");
  useEffect(() => {
    if (nearBottom.current && stream.current)
      stream.current.scrollTop = stream.current.scrollHeight;
  }, [messages]);
  async function send(event) {
    event.preventDefault();
    if (inFlight.current || !draft.trim() || !canSend) return;
    inFlight.current = true;
    setSending(true);
    setError("");
    setNotice("");
    const epoch = generation.current;
    try {
      const result = await sender.current({
        message: draft.trim(),
        isBlocker: !staff && blocker,
        ...(discussionWeek ? { discussionWeek } : {}),
        ...(channel === "ALL"
          ? { audience: "ALL" }
          : { audience: "TEAM", teamId: channel }),
      });
      if (result.ignored) return;
      // A send may finish after the campfire closes. Do not restore an already
      // delivered draft when the player reopens it, or clear a newer draft.
      try {
        const saved = JSON.parse(sessionStorage.getItem(draftKey) || "null");
        if (saved?.message === draft) sessionStorage.removeItem(draftKey);
      } catch {}
      if (epoch !== generation.current) return;
      setDraft("");
      setBlocker(false);
      nearBottom.current = true;
      setNotice(
        result.delivered > 1
          ? `Sent to ${result.delivered} teams.`
          : "Message delivered.",
      );
      await load();
    } catch (e) {
      if (epoch === generation.current) setError(e.message);
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }
  const selectedName = teams.find((t) => t._id === channel)?.name;
  const allLabel =
    user.role === "MISSION_COMMANDER" ? "All assigned teams" : "All teams";
  return (
    <section
      className={`team-radio ${embedded ? "is-embedded" : ""}`}
      aria-label="Team messages"
    >
      <LiveUpdateStatus status={status} />
      <PrivateLiveRegion ready={fresh}>
        {!embedded && (
          <header className="team-radio-heading">
            <span className="eyebrow">
              <Radio size={16} /> TEAM RADIO
            </span>
            <h1>Team messages</h1>
            <p>
              {user.role === "MISSION_COMMANDER"
                ? "Talk with your assigned teams, together or one crew at a time."
                : "Read each crew’s conversation or send one update to all teams in this college and cohort."}
            </p>
          </header>
        )}
        {staff && !discussionWeek && (
          <nav
            className="team-radio-channels"
            aria-label="Choose message audience"
          >
            <button
              className="btn"
              type="button"
              aria-pressed={channel === "ALL"}
              disabled={sending}
              onClick={() => setChannel("ALL")}
            >
              <Users size={16} />
              {allLabel}
              <small>{teams.length} teams</small>
            </button>
            {teams.map((team) => (
              <button
                className="btn"
                type="button"
                key={team._id}
                aria-pressed={channel === team._id}
                disabled={sending}
                onClick={() => setChannel(team._id)}
              >
                {team.name}
              </button>
            ))}
          </nav>
        )}
        <Panel
          title={
            channel === "ALL" ? allLabel : selectedName || "Team conversation"
          }
          kicker={discussionWeek ? "GROUP DISCUSSION" : staff ? "COMMAND / CREW CHANNEL" : "PRIVATE SQUAD FREQUENCY"}
          className="chat-panel team-radio-panel"
        >
          {error && (
            <div className="callout" role="alert">
              <p>{error}</p>
              <button
                type="button"
                className="btn small"
                onClick={() => load()}
              >
                <RefreshCw size={14} />
                Refresh messages
              </button>
            </div>
          )}
          {cursor && (
            <button
              className="btn small"
              type="button"
              disabled={loadingOlder}
              onClick={async () => {
                setLoadingOlder(true);
                nearBottom.current = false;
                try {
                  await load(cursor);
                } finally {
                  setLoadingOlder(false);
                }
              }}
            >
              {loadingOlder ? "Loading…" : "Earlier messages"}
            </button>
          )}
          <div
            className="chat-stream"
            ref={stream}
            role="log"
            aria-label="Team conversation"
            aria-live="polite"
            aria-relevant="additions text"
            onScroll={() => {
              const el = stream.current;
              nearBottom.current =
                el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
          >
            {!groups.length && (
              <p className="team-radio-empty">
                {ready
                  ? "The channel is open. Share an update or ask your team a question."
                  : "Tuning in to your team…"}
              </p>
            )}
            {groups.map((m) => (
              <article
                className={`chat-message ${m.senderId === user._id ? "own" : ""} ${m.isBlocker ? "blocker-message" : ""}`}
                key={m._id}
              >
                <Avatar
                  name={m.senderName}
                  player={roster.find((p) => p._id === m.senderId)}
                />
                <div>
                  <div className="message-meta">
                    <strong>{m.senderName}</strong>
                    {m.senderRole === "CENTRE_COMMAND" && <Badge>CC</Badge>}
                    {m.senderRole === "MISSION_COMMANDER" && <Badge>MC</Badge>}
                    {m.senderRole === "DISCUSSION_ONLY" && (
                      <Badge>Lecturer</Badge>
                    )}
                    <time dateTime={m.createdAt}>{clock(m.createdAt)} IST</time>
                    {m.audience === "ALL" && <Badge>Broadcast</Badge>}
                    {m.isBlocker && (
                      <Badge tone={m.resolvedAt ? "lime" : "red"}>
                        {m.resolvedAt ? "RESOLVED" : "BLOCKER"}
                      </Badge>
                    )}
                  </div>
                  {staff && channel === "ALL" && (
                    <small className="team-radio-destination">
                      {m.teamIds
                        .map((id) => teams.find((t) => t._id === id)?.name)
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  )}
                  <p>{m.message}</p>
                </div>
              </article>
            ))}
          </div>
          <form className="chat-compose" onSubmit={send}>
            <label
              className="team-radio-draft-label"
              htmlFor={`team-radio-${user._id}`}
            >
              {channel === "ALL"
                ? `Message ${allLabel.toLowerCase()}`
                : `Message ${selectedName || "your team"}`}
            </label>
            <textarea
              id={`team-radio-${user._id}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={2000}
              rows={3}
              required
              disabled={sending || !canSend}
              placeholder={
                channel === "ALL"
                  ? "One update for every team in this view…"
                  : "Transmit to your squad…"
              }
            />
            <div className="team-radio-send-row">
              {!staff && (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={blocker}
                    onChange={(e) => setBlocker(e.target.checked)}
                    disabled={sending}
                  />
                  <Flag size={13} />
                  Raise as a blocker
                </label>
              )}
              <small>{draft.length}/2000</small>
              <button
                className="btn primary"
                type="submit"
                disabled={sending || !draft.trim() || !canSend}
              >
                <Send size={16} />
                {sending
                  ? "Sending…"
                  : channel === "ALL"
                    ? `Send to ${teams.length} teams`
                    : "Send message"}
              </button>
            </div>
            {notice && (
              <p role="status" className="team-radio-delivered">
                {notice}
              </p>
            )}
            {ready && !canSend && (
              <p>
                {!teams.length
                  ? "No teams are available in your scope yet."
                  : "Read access only. Sending requires messaging permission."}
              </p>
            )}
          </form>
        </Panel>
      </PrivateLiveRegion>
    </section>
  );
}
