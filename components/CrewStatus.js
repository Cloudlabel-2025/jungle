"use client";
import { useEffect, useState } from "react";
import { RefreshCw, MonitorPlay } from "lucide-react";
import { monitorApi } from "./monitor-api.js";
import AvatarPortrait from "./AvatarPortrait";
export default function CrewStatus({ onHelp, onBuild }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [help, setHelp] = useState("NONE");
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
  }, []);
  function updateHelp(value) {
    setHelp(value);
    onHelp?.(value);
    window.dispatchEvent(
      new CustomEvent("vow-monitor-help", { detail: value }),
    );
  }
  return (
    <section className="monitor-crew" aria-label="Crew status">
      <p className="monitor-muted">
        Your crew’s current checkpoint. Updates every 10 seconds; an idle tab
        isn’t active work.
      </p>
      <div className="monitor-help" role="group" aria-label="Your help status">
        {[
          ["NONE", "Working independently"],
          ["NEED_HELP", "Need help"],
          ["AVAILABLE", "Available to help"],
        ].map(([value, label]) => (
          <button
            type="button"
            className="lab-tool"
            key={value}
            aria-pressed={help === value}
            onClick={() => updateHelp(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p role="status">Status updates paused: {error}</p>}
      {!data && !error && (
        <p>
          <RefreshCw size={16} /> Checking the crew…
        </p>
      )}
      {data?.players.map((p) => (
        <article className="monitor-crew-member" key={p.id}>
          <AvatarPortrait className="monitor-avatar" avatar={p.avatar} alt="" />
          <div>
            <strong>{p.name}</strong>
            <small className={`monitor-presence ${p.status.toLowerCase()}`}>
              {p.status.toLowerCase()} ·{" "}
              {p.help === "NEED_HELP"
                ? "Needs help"
                : p.help === "AVAILABLE"
                  ? "Available to help"
                  : "Focused on their task"}
            </small>
            <p>
              Level {p.level} · {p.task ? `Task ${p.task} · ` : ""}
              {p.role || "Preparing"}
            </p>
            <progress
              aria-label={`${p.name} completed tasks`}
              value={p.completed}
              max={p.total}
            />
            <small>
              {p.completed}/{p.total} tasks · {p.stars} earned stars ·{" "}
              {p.published} published
            </small>
          </div>
        </article>
      ))}
      {!!data?.formerContributors?.length && (
        <section className="monitor-former-contributions" aria-label="Former teammate contributions">
          <h4>Completed contributions</h4>
          {data.formerContributors.map(p => (
            <p key={`${p.id}:${p.level}:${p.teamId}`}>
              <strong>{p.name}</strong> · {p.discontinued ? "Discontinued" : "Former teammate"}
              <span>Level {p.level} · {p.completed} completed {p.completed === 1 ? "task" : "tasks"}</span>
            </p>
          ))}
          <small>These accepted tasks still count toward the team’s level completion.</small>
        </section>
      )}
      {onBuild && (
        <button className="btn" type="button" onClick={onBuild}>
          <MonitorPlay size={17} /> View team build
        </button>
      )}
    </section>
  );
}
