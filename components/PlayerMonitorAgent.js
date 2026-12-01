"use client";
import { useEffect, useRef, useState } from "react";
import { MonitorUp, Square, Users, Video } from "lucide-react";
import FoundationPanel from "./FoundationPanel";
import CrewStatus from "./CrewStatus";
import CrewTeamBuild from "./CrewTeamBuild";
import { monitorApi } from "./monitor-api.js";

export default function PlayerMonitorAgent({ user, screen }) {
  const [pulse, setPulse] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [record, setRecord] = useState(false),
    [crew, setCrew] = useState(false),
    [sharing, setSharing] = useState(false);
  const [build, setBuild] = useState(false);
  const current = useRef({}),
    lastActivity = useRef(Date.now()),
    media = useRef(null),
    disposed = useRef(false),
    screenRef = useRef(screen),
    sessionRef = useRef(null),
    stopping = useRef(false);
  screenRef.current = screen;
  sessionRef.current = pulse?.session;
  useEffect(() => {
    setRecord(false);
  }, [pulse?.session?.id]);
  async function stop() {
    const captured = media.current;
    media.current = null;
    setSharing(false);
    captured?.stream?.getTracks().forEach((t) => t.stop());
    captured?.room?.disconnect();
    if (captured?.sessionId && !stopping.current) {
      stopping.current = true;
      try {
        await monitorApi({ action: "stop", sessionId: captured.sessionId });
      } catch (e) {
        if (!disposed.current) setError(e.message);
      } finally {
        stopping.current = false;
      }
    }
  }
  useEffect(() => {
    disposed.current = false;
    let gone = false,
      timer;
    const activity = () => {
      lastActivity.current = Date.now();
    };
    const task = (e) => {
      current.current.workId = e.detail?.workId;
      current.current.level = e.detail?.level;
    };
    const help = (e) => {
      current.current.help = e.detail;
    };
    const openBuild = () => {
      setCrew(false);
      setBuild(true);
    };
    for (const type of ["pointerdown", "keydown", "touchstart"])
      window.addEventListener(type, activity, { passive: true });
    window.addEventListener("vow-monitor-task", task);
    window.addEventListener("vow-monitor-help", help);
    window.addEventListener("vow-monitor-open-build", openBuild);
    async function tick() {
      try {
        const result = await monitorApi({
          action: "pulse",
          ...current.current,
          visible: !document.hidden,
          active: !document.hidden && Date.now() - lastActivity.current < 30000,
          page: screenRef.current === "ide" ? "CODE_LAB" : "MAP",
        });
        if (!gone) {
          setPulse(result);
          if (media.current && result.session?.id !== media.current.sessionId)
            await stop();
        }
      } catch (e) {
        if (!gone && media.current) {
          setError(e.message);
          await stop();
        }
      }
      if (!gone) timer = setTimeout(tick, 10000);
    }
    tick();
    return () => {
      gone = true;
      disposed.current = true;
      clearTimeout(timer);
      for (const type of ["pointerdown", "keydown", "touchstart"])
        window.removeEventListener(type, activity);
      window.removeEventListener("vow-monitor-task", task);
      window.removeEventListener("vow-monitor-help", help);
      window.removeEventListener("vow-monitor-open-build", openBuild);
      stop();
    };
  }, [user._id, user.teamId]);
  async function share() {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError(
        "This browser cannot share a screen. Use a desktop browser; you can keep playing here.",
      );
      return;
    }
    // Capture starts directly in this click, before any network await.
    const capture = navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 10 },
      audio: false,
      preferCurrentTab: true,
    });
    const sessionId = sessionRef.current?.id;
    setBusy(true);
    setError("");
    let stream, room;
    try {
      stream = await capture;
      if (disposed.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const sdk = await import("livekit-client");
      const credentials = await monitorApi({
        action: "share",
        sessionId,
        consent: true,
        recording: record,
      });
      if (disposed.current) {
        stream.getTracks().forEach((t) => t.stop());
        await monitorApi({ action: "stop", sessionId }).catch(() => {});
        return;
      }
      room = new sdk.Room({ adaptiveStream: true, dynacast: true });
      media.current = { stream, room, sessionId };
      await room.connect(credentials.url, credentials.token, {
        autoSubscribe: false,
      });
      if (disposed.current || media.current?.room !== room) {
        room.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const track = new sdk.LocalVideoTrack(
        stream.getVideoTracks()[0],
        undefined,
        true,
      );
      track.mediaStreamTrack.addEventListener("ended", () => stop(), {
        once: true,
      });
      room.on(sdk.RoomEvent.Disconnected, () => {
        if (media.current?.room === room) stop();
      });
      await room.localParticipant.publishTrack(track, {
        source: sdk.Track.Source.ScreenShare,
      });
      await monitorApi({ action: "published", sessionId });
      if (disposed.current) {
        await stop();
        return;
      }
      setSharing(true);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      room?.disconnect();
      await stop();
      if (!disposed.current)
        setError(
          e.name === "NotAllowedError"
            ? "Sharing cancelled. You can keep playing."
            : e.message,
        );
    } finally {
      if (!disposed.current) setBusy(false);
    }
  }
  async function decline() {
    try {
      await monitorApi({ action: "decline", sessionId: pulse.session.id });
      setPulse((p) => ({ ...p, session: null }));
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      <div className="monitor-player-tools">
        <button
          type="button"
          className="lab-tool"
          onClick={() => setCrew(true)}
        >
          <Users size={18} /> Crew
        </button>
        {sharing && (
          <span role="status">
            <MonitorUp size={16} /> Sharing game tab{" "}
            {pulse?.session?.recording && (
              <>
                <Video size={15} /> Recording
              </>
            )}{" "}
            ·{" "}
            {pulse?.viewers?.length
              ? pulse.viewers.join(", ")
              : "Waiting for staff"}{" "}
            <button className="lab-tool" onClick={stop}>
              <Square size={14} /> Stop sharing
            </button>
          </span>
        )}
      </div>
      {pulse?.session?.state === "REQUESTED" && !sharing && (
        <aside
          className="monitor-consent"
          aria-label="Staff screen sharing request"
        >
          <strong>{pulse.session.requestedName} requested a live view</strong>
          <p>
            Choose your game tab. Staff can watch; they cannot control your
            screen. Microphone and camera stay off.
          </p>
          {pulse.configuration.recording && (
            <label>
              <input
                type="checkbox"
                checked={record}
                onChange={(e) => setRecord(e.target.checked)}
              />{" "}
              Also allow a recording, available to your CC/MC for{" "}
              {pulse.configuration.retentionDays} days.
            </label>
          )}
          <div className="monitor-actions">
            <button className="btn primary" disabled={busy} onClick={share}>
              <MonitorUp size={17} />
              {busy ? "Connecting…" : "Share game tab"}
            </button>
            <button className="btn" disabled={busy} onClick={decline}>
              Decline
            </button>
          </div>
        </aside>
      )}
      {error && (
        <div className="monitor-notice" role="status">
          {error}
          <button className="lab-tool" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}
      {crew && (
        <FoundationPanel title="Your crew" onClose={() => setCrew(false)}>
          <CrewStatus
            onBuild={() => {
              setCrew(false);
              setBuild(true);
            }}
          />
        </FoundationPanel>
      )}
      {build && (
        <FoundationPanel
          title="Published team build"
          onClose={() => setBuild(false)}
        >
          <CrewTeamBuild
            teamId={user.teamId}
            level={current.current.level || 1}
          />
        </FoundationPanel>
      )}
    </>
  );
}
