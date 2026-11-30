"use client";
import { useEffect, useState } from "react";
import fetch from "@/lib/college-fetch.js";
import { Clock3, ShieldCheck, Save, RefreshCw } from "lucide-react";

const initialShift = {
  name: "College shift",
  startTime: "09:00",
  endTime: "17:00",
  earlyMinutes: 30,
  graceMinutes: 15,
  autoOutMinutes: 15,
  weekdays: [1, 2, 3, 4, 5],
  energy: { enabled: false, base: 1, doubleConsecutive: true, cap: 3 },
};
const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const wall = (time, offset) => {
  const minutes =
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + offset;
  return `${String(Math.floor((((minutes % 1440) + 1440) % 1440) / 60)).padStart(2, "0")}:${String(((minutes % 60) + 60) % 60).padStart(2, "0")}${minutes >= 1440 ? " (+1 day)" : minutes < 0 ? " (previous day)" : ""}`;
};
export default function AttendanceSetupPanel({ historyOnly = false, onSaved }) {
  const [data, setData] = useState(null),
    [shift, setShift] = useState(initialShift),
    [target, setTarget] = useState(""),
    [effectiveDay, setEffectiveDay] = useState(""),
    [reason, setReason] = useState(""),
    [extendActive, setExtendActive] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/attendance/setup", {
            cache: "no-store",
            signal: controller.signal,
          }),
          value = await res.json();
        if (!res.ok) throw Error(value.error || "Could not open shift setup.");
        setData(value);
        setTarget(
          value.canCohort
            ? "COHORT"
            : value.teams[0]
              ? `TEAM:${value.teams[0].id}`
              : value.players[0]
                ? `PLAYER:${value.players[0].id}`
                : "",
        );
        setEffectiveDay(value.nextDay);
      } catch (e) {
        if (!controller.signal.aborted) setError(e.message);
      }
    })();
    return () => controller.abort();
  }, [refresh]);
  const set = (key, value) => setShift((s) => ({ ...s, [key]: value }));
  const energy = (key, value) =>
    setShift((s) => ({ ...s, energy: { ...s.energy, [key]: value } }));
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const type = target === "COHORT" ? "COHORT" : target.split(":")[0],
        id = type === "COHORT" ? data.cohortId : target.slice(type.length + 1);
      const res = await fetch("/api/attendance/setup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            shift,
            targetType: type,
            targetId: id,
            effectiveDay,
            reason,
            version: data.version,
            extendActive,
          }),
        }),
        value = await res.json();
      if (!res.ok) throw Error(value.error || "Could not publish shift.");
      setReason("");
      setExtendActive(false);
      setRefresh((n) => n + 1);
      onSaved(
        `Shift published from ${value.effectiveDay}. ${value.extended} active attendance windows extended.`,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const targetName = (e) =>
    e.targetType === "COHORT"
      ? "Whole cohort"
      : (e.targetType === "TEAM" ? data.teams : data.players).find(
          (t) => t.id === e.targetId,
        )?.name || "Former assignment";
  if (!data)
    return (
      <div className="calendar-feedback" role={error ? "alert" : "status"}>
        {error || "Opening shift setup…"}
        {error && (
          <button
            className="btn"
            onClick={() => {
              setError("");
              setRefresh((n) => n + 1);
            }}
          >
            Try again
          </button>
        )}
      </div>
    );
  return (
    <div className="attendance-setup">
      <div className="attendance-setup-heading">
        <div>
          <h2>
            <Clock3 size={20} />{" "}
            {historyOnly ? "Rules & history" : "Shifts & assignments"}
          </h2>
          <p>{data.timeZone} · Player assignment → team → cohort default</p>
        </div>
        <button
          className="btn"
          onClick={() => setRefresh((n) => n + 1)}
          disabled={busy}
        >
          <RefreshCw size={15} /> Refresh setup
        </button>
      </div>
      {error && (
        <p className="calendar-feedback is-error" role="alert">
          {error}
        </p>
      )}
      {!historyOnly && data.canEdit && (
        <form onSubmit={save} className="attendance-setup-form">
          <fieldset disabled={busy}>
            <legend>Shift schedule</legend>
            <div className="attendance-setup-grid">
              <label>
                Shift name
                <input
                  required
                  maxLength={100}
                  value={shift.name}
                  onChange={(e) => set("name", e.target.value)}
                />
              </label>
              <label>
                Assign to
                <select
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  {data.canCohort && (
                    <option value="COHORT">Whole cohort</option>
                  )}
                  <optgroup label="Teams">
                    {data.teams.map((t) => (
                      <option key={t.id} value={`TEAM:${t.id}`}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Individual players">
                    {data.players.map((t) => (
                      <option key={t.id} value={`PLAYER:${t.id}`}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <label>
                Check-in time
                <input
                  required
                  type="time"
                  value={shift.startTime}
                  onChange={(e) => set("startTime", e.target.value)}
                />
              </label>
              <label>
                Check-out time
                <input
                  required
                  type="time"
                  value={shift.endTime}
                  onChange={(e) => set("endTime", e.target.value)}
                />
              </label>
              {[
                ["earlyMinutes", "Early check-in window"],
                ["graceMinutes", "Late grace period"],
                ["autoOutMinutes", "Auto clock-out after shift"],
              ].map(([key, label]) => (
                <label key={key}>
                  {label}
                  <span className="attendance-input-unit">
                    <input
                      required
                      type="number"
                      min={0}
                      max={720}
                      value={shift[key]}
                      onChange={(e) => set(key, Number(e.target.value))}
                    />{" "}
                    minutes
                  </span>
                </label>
              ))}
              <label>
                Effective from
                <input
                  required
                  type="date"
                  min={data.today}
                  value={effectiveDay}
                  onChange={(e) => setEffectiveDay(e.target.value)}
                />
              </label>
            </div>
            <p className="attendance-field-caption">Working days</p>
            <div className="attendance-weekdays" role="group" aria-label="Working weekdays">
              {dayNames.map((name, i) => (
                <label key={name}>
                  <input
                    type="checkbox"
                    checked={shift.weekdays.includes(i)}
                    onChange={(e) =>
                      set(
                        "weekdays",
                        e.target.checked
                          ? [...shift.weekdays, i]
                          : shift.weekdays.filter((d) => d !== i),
                      )
                    }
                  />
                  {name}
                </label>
              ))}
            </div>
            <p className="attendance-policy-note">
              Opens {wall(shift.startTime, -shift.earlyMinutes)} · Late after{" "}
              {wall(shift.startTime, shift.graceMinutes)} · Auto clock-out{" "}
              {wall(shift.endTime, shift.autoOutMinutes)}
              {shift.endTime <= shift.startTime
                ? " following day (overnight shift)"
                : ""}
              . Holidays and calendar overrides still apply.
            </p>
          </fieldset>
          <fieldset disabled={busy}>
            <legend>
              <ShieldCheck size={17} /> Attendance energy rules
            </legend>
            <label className="attendance-time-toggle">
              <input
                type="checkbox"
                checked={shift.energy.enabled}
                onChange={(e) => energy("enabled", e.target.checked)}
              />{" "}
              Deduct energy for late check-in
            </label>
            <div className="attendance-setup-grid attendance-energy-grid">
              <label>
                First late day
                <input
                  type="number"
                  min={1}
                  max={3}
                  required
                  value={shift.energy.base}
                  onChange={(e) => energy("base", Number(e.target.value))}
                />
              </label>
              <label>
                Daily energy cap
                <input
                  type="number"
                  min={shift.energy.base}
                  max={3}
                  required
                  value={shift.energy.cap}
                  onChange={(e) => energy("cap", Number(e.target.value))}
                />
              </label>
            </div>
            <label className="attendance-time-toggle">
              <input
                type="checkbox"
                checked={shift.energy.doubleConsecutive}
                onChange={(e) => energy("doubleConsecutive", e.target.checked)}
              />{" "}
              Double the loss on consecutive late days
            </label>
            <p className="attendance-policy-note">
              {shift.energy.enabled
                ? `Late sequence: ${[0, 1, 2].map((i) => Math.min(shift.energy.cap, shift.energy.base * (shift.energy.doubleConsecutive ? 2 ** i : 1))).join(" → ")} energy.`
                : "Late attendance does not cost energy."}{" "}
              On-time check-in resets the sequence; excused days and days off
              are skipped. Loss stops at available energy and never removes a
              life.
            </p>
          </fieldset>
          <fieldset disabled={busy}>
            <legend>Publish safely</legend>
            <label>
              Reason
              <textarea
                required
                minLength={5}
                maxLength={1000}
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {effectiveDay === data.today && (
              <label className="attendance-time-toggle">
                <input
                  type="checkbox"
                  checked={extendActive}
                  onChange={(e) => setExtendActive(e.target.checked)}
                />{" "}
                Extend active attendance windows when this shift ends later
              </label>
            )}
            <p className="attendance-policy-note">
              Existing punches keep their original schedule and energy rules.
              Today’s changes apply to new check-ins. Active windows can only be
              extended. Games and saved progress continue normally.
            </p>
            <button
              className="calendar-save"
              disabled={busy || !target || !shift.weekdays.length}
            >
              <Save size={16} />
              {busy ? "Publishing…" : "Publish shift"}
            </button>
          </fieldset>
        </form>
      )}
      {historyOnly && (
        <>
          <p className="attendance-policy-note">
            Rules are stored with each check-in. Corrections preview refunds and
            later streak changes before applying them. No attendance penalty is
            applied to old records without a configured shift.
          </p>
          <div className="attendance-history-table">
            <table>
              <thead>
                <tr>
                  <th>Effective date</th>
                  <th>Assignment / schedule</th>
                  <th>Energy rule</th>
                  <th>Published by / reason</th>
                  <th>Reuse</th>
                </tr>
              </thead>
              <tbody>
                {[...data.entries].reverse().map((e) => (
                  <tr key={e.id}>
                    <td>{e.effectiveDay}</td>
                    <td>
                      <strong>
                        {targetName(e)} · {e.shift.name}
                      </strong>
                      <small>
                        {e.shift.startTime}–{e.shift.endTime} · early{" "}
                        {e.shift.earlyMinutes}m · grace {e.shift.graceMinutes}m
                        · auto-out +{e.shift.autoOutMinutes}m
                      </small>
                      <small>
                        {e.shift.weekdays.map((d) => dayNames[d]).join(", ")}
                      </small>
                    </td>
                    <td>
                      {e.shift.energy.enabled
                        ? `${e.shift.energy.base} energy${e.shift.energy.doubleConsecutive ? ", doubles" : ""}; cap ${e.shift.energy.cap}`
                        : "Disabled"}
                    </td>
                    <td>
                      {e.actorName}
                      <small>
                        {new Date(e.createdAt).toLocaleString("en-IN", {
                          timeZone: data.timeZone,
                        })}
                      </small>
                      <small>{e.reason}</small>
                    </td>
                    <td>
                      <button
                        className="btn"
                        onClick={() => {
                          setShift(structuredClone(e.shift));
                          onSaved(
                            "Schedule copied. Open Shifts & assignments to publish it with a new effective date.",
                          );
                        }}
                      >
                        Copy settings
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.entries.length && (
              <p className="attendance-empty">
                No new shifts published. Existing attendance hours remain in
                use.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
