"use client";
import { useEffect, useRef, useState } from "react";
import {
  Radio,
  MonitorPlay,
  Film,
  Search,
  RefreshCw,
  ExternalLink,
  Maximize,
  Users,
} from "lucide-react";
import { monitorApi } from "./monitor-api.js";
import FoundationPanel from "./FoundationPanel";
import AcademyLevelMission from "./AcademyLevelMission";
import { useWorkspace } from "./WorkspaceContext";
import AvatarPortrait from "./AvatarPortrait";

function LiveViewer({ player, onClose }) {
  const video = useRef(null),
    surface = useRef(null),
    [state, setState] = useState("Connecting to the shared game tab…"),
    [error, setError] = useState("");
  useEffect(() => {
    let disposed = false,
      room,
      lease,
      timer;
    const detach = () => {
      if (video.current) video.current.srcObject = null;
    };
    async function close() {
      clearTimeout(timer);
      detach();
      room?.disconnect();
      if (lease)
        await monitorApi({
          action: "leave",
          sessionId: player.session.id,
          viewerId: lease,
        }).catch(() => {});
    }
    async function pulse() {
      try {
        await monitorApi({
          action: "viewer-pulse",
          sessionId: player.session.id,
          viewerId: lease,
        });
        if (!disposed) timer = setTimeout(pulse, 10000);
      } catch (e) {
        if (!disposed) {
          setError(e.message);
          await close();
        }
      }
    }
    async function open() {
      try {
        const sdk = await import("livekit-client");
        if (disposed) return;
        const credentials = await monitorApi({
          action: "join",
          sessionId: player.session.id,
        });
        lease = credentials.viewerId;
        if (disposed) {
          await close();
          return;
        }
        room = new sdk.Room({ adaptiveStream: true });
        room.on(sdk.RoomEvent.TrackSubscribed, (track) => {
          if (!disposed && track.kind === "video") {
            track.attach(video.current);
            setState("Live · read-only");
          }
        });
        room.on(sdk.RoomEvent.TrackUnsubscribed, () => {
          detach();
          if (!disposed) setState("The player stopped sharing this track.");
        });
        room.on(sdk.RoomEvent.Disconnected, () => {
          detach();
          if (!disposed)
            setState("Live view disconnected. Close and reopen to reconnect.");
        });
        await room.connect(credentials.url, credentials.token);
        if (disposed) {
          await close();
          return;
        }
        pulse();
      } catch (e) {
        if (!disposed) {
          setError(e.message);
          await close();
        }
      }
    }
    open();
    return () => {
      disposed = true;
      close();
    };
  }, [player.session.id]);
  return (
    <FoundationPanel title={`Live view · ${player.name}`} onClose={onClose}>
      <section className="monitor-viewer" ref={surface}>
        <div className="monitor-viewer-bar">
          <span role="status">{error || state}</span>
          <button
            className="lab-tool"
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : surface.current?.requestFullscreen?.()
            }
          >
            <Maximize size={17} /> Fullscreen
          </button>
        </div>
        <video
          ref={video}
          autoPlay
          playsInline
          muted
          aria-label={`${player.name}'s shared game tab`}
        />
        <p className="monitor-muted">
          Only the player’s explicitly shared screen is shown. Watching cannot
          change their code or progress.
        </p>
      </section>
    </FoundationPanel>
  );
}
function Replay({ player, onClose }) {
  const [rows, setRows] = useState(null),
    [error, setError] = useState(""),
    [url, setUrl] = useState(""),
    [selected, setSelected] = useState(null),
    [speed, setSpeed] = useState(1);
  const video = useRef(null),
    position = useRef(0);
  useEffect(() => {
    let gone = false;
    monitorApi(null, `?view=recordings&userId=${encodeURIComponent(player.id)}`)
      .then((r) => {
        if (!gone) setRows(r.recordings);
      })
      .catch((e) => {
        if (!gone) setError(e.message);
      });
    return () => {
      gone = true;
    };
  }, [player.id]);
  async function play(row) {
    setError("");
    try {
      position.current =
        selected?.id === row.id
          ? video.current?.currentTime || position.current
          : 0;
      const result = await monitorApi(
        null,
        `?view=recordings&userId=${encodeURIComponent(player.id)}&recordingId=${encodeURIComponent(row.id)}`,
      );
      setSelected(row);
      setUrl(result.url);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <FoundationPanel title={`Replay · ${player.name}`} onClose={onClose}>
      {error && <p role="status">{error}</p>}
      {!rows && !error && <p>Checking saved recordings…</p>}
      {rows?.length === 0 && (
        <p>
          No screen recordings yet. Replays become available after the player
          consents to recording and ends sharing. Existing code submissions
          remain in Project reviews.
        </p>
      )}
      <div className="monitor-replays">
        {rows?.map((row) => (
          <button
            type="button"
            className="lab-tool"
            key={row.id}
            disabled={row.state !== "READY"}
            onClick={() => play(row)}
          >
            <Film size={17} />
            {new Date(row.createdAt).toLocaleString()} ·{" "}
            {row.state.toLowerCase()}
            <small>
              Expires {new Date(row.expiresAt).toLocaleDateString()}
            </small>
          </button>
        ))}
      </div>
      {url && (
        <section className="monitor-viewer">
          <video
            controls
            playsInline
            ref={video}
            src={url}
            onLoadedMetadata={() => {
              video.current.currentTime = position.current;
              video.current.playbackRate = speed;
            }}
            onError={() =>
              setError(
                "Playback link expired or recording is unavailable. Refresh playback to continue.",
              )
            }
          />
          <div className="monitor-actions">
            {[0.5, 1, 1.5, 2].map((n) => (
              <button
                type="button"
                className="lab-tool"
                key={n}
                aria-pressed={speed === n}
                onClick={() => {
                  setSpeed(n);
                  if (video.current) video.current.playbackRate = n;
                }}
              >
                {n}×
              </button>
            ))}
            <button className="lab-tool" onClick={() => play(selected)}>
              <RefreshCw size={16} /> Refresh playback
            </button>
          </div>
        </section>
      )}
    </FoundationPanel>
  );
}
export default function PlayerMonitor() {
  const { user } = useWorkspace();
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [revision, setRevision] = useState(0),
    [view, setView] = useState(null),
    [busy, setBusy] = useState(null);
  useEffect(() => {
    let gone = false,
      timer;
    async function load() {
      if (!document.hidden)
        try {
          const result = await monitorApi();
          if (!gone) {
            setData(result);
            setError("");
          }
        } catch (e) {
          if (!gone) setError(e.message);
        }
      if (!gone) timer = setTimeout(load, 10000);
    }
    load();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [revision]);
  async function live(player) {
    setBusy(player.id);
    try {
      if (player.session?.state === "SHARING")
        setView({ kind: "live", player });
      else {
        await monitorApi({ action: "request", userId: player.id });
        setRevision((n) => n + 1);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }
  const rows =
    data?.players.filter((p) =>
      `${p.name} ${p.team}`.toLowerCase().includes(query.toLowerCase()),
    ) || [];
  return (
    <section className="player-monitor">
      <header className="monitor-heading">
        <div>
          <small>PHASE 2 / COMMAND OVERVIEW</small>
          <h1>
            <Radio size={25} /> Player monitor
          </h1>
          <p>
            Follow each player’s checkpoint, offer help and review their work.
          </p>
        </div>
        <div className="monitor-summary">
          <Users size={19} />
          {data?.players.filter((p) => p.status === "ACTIVE").length || 0}{" "}
          active · {data?.players.length || 0} players
        </div>
      </header>
      {data && !data.configuration.live && (
        <p className="monitor-config" role="status">
          Crew status is available. Connect LiveKit Cloud to enable live
          viewing. Recordings also require private storage and player consent.
        </p>
      )}
      {error && (
        <p className="monitor-config" role="alert">
          {error}
        </p>
      )}
      <div className="monitor-toolbar">
        <label>
          <Search size={18} />
          <input
            aria-label="Find player or team"
            placeholder="Find player or team"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="lab-tool"
          onClick={() => setRevision((n) => n + 1)}
        >
          <RefreshCw size={17} /> Refresh
        </button>
        <small>
          Updates every 10s ·{" "}
          {data
            ? new Date(data.serverTime).toLocaleTimeString()
            : "Connecting…"}
        </small>
      </div>
      <div className="monitor-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Player / team</th>
              <th>Presence</th>
              <th>Current task</th>
              <th>Progress</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="monitor-person">
                    <AvatarPortrait
                      className="monitor-avatar"
                      avatar={p.avatar}
                      alt=""
                    />
                    <div>
                      <strong>{p.name}</strong>
                      <small>{p.team}</small>
                    </div>
                  </div>
                </td>
                <td>
                  <span
                    className={`monitor-presence ${p.status.toLowerCase()}`}
                  >
                    {p.status.toLowerCase()}
                  </span>
                  <small>
                    {p.help === "NEED_HELP"
                      ? "Needs help"
                      : p.help === "AVAILABLE"
                        ? "Available to help"
                        : p.lastActiveAt
                          ? `Last active ${new Date(p.lastActiveAt).toLocaleTimeString()}`
                          : "No activity reported"}
                  </small>
                </td>
                <td>
                  Level {p.level}
                  {p.task ? ` · Task ${p.task}` : ""}
                  <small>{p.role || "Preparing"}</small>
                </td>
                <td>
                  <progress
                    max={p.total}
                    value={p.completed}
                    aria-label={`${p.name}'s task progress`}
                  />
                  <small>
                    {p.completed}/{p.total} tasks · {p.stars} stars ·{" "}
                    {p.published} published
                  </small>
                </td>
                <td>
                  <div className="monitor-row-actions">
                    <button
                      type="button"
                      className="lab-tool"
                      disabled={
                        !data.configuration.live ||
                        p.status === "OFFLINE" ||
                        busy === p.id
                      }
                      onClick={() => live(p)}
                    >
                      <MonitorPlay size={16} />
                      {p.session?.state === "SHARING"
                        ? "Live view"
                        : p.session
                          ? "Awaiting sharing"
                          : "Request live view"}
                    </button>
                    <button
                      type="button"
                      className="lab-tool"
                      onClick={() => setView({ kind: "replay", player: p })}
                    >
                      <Film size={16} /> Replay
                    </button>
                    <button
                      type="button"
                      className="lab-tool"
                      onClick={() => setView({ kind: "review", player: p })}
                    >
                      <ExternalLink size={16} /> Review work
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && rows.length === 0 && (
          <p className="monitor-empty">
            No players match this view. MCs see assigned teams; CCs see the
            selected college and cohort.
          </p>
        )}
      </div>
      <p className="monitor-muted">
        Presence describes recent interaction, not attendance. Idle or offline
        status never removes energy or changes results.
      </p>
      {view?.kind === "live" && (
        <LiveViewer
          key={view.player.session.id}
          player={view.player}
          onClose={() => setView(null)}
        />
      )}
      {view?.kind === "replay" && (
        <Replay player={view.player} onClose={() => setView(null)} />
      )}
      {view?.kind === "review" && (
        <AcademyLevelMission
          user={user}
          initialPlayerId={view.player.id}
          teamId={view.player.teamId}
          level={{
            number: view.player.level,
            name: `${view.player.name}'s checkpoint`,
          }}
          close={() => setView(null)}
        />
      )}
    </section>
  );
}
