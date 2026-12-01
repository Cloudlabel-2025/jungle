"use client";
import { useEffect, useState } from "react";
import { ShieldCheck, RefreshCw } from "lucide-react";
import collegeFetch from "@/lib/college-fetch.js";
import { inputSignalLabels } from "@/lib/assessed-input-policy.js";

export default function AcademyInputSignals({ teamId, workId }) {
  const [rows, setRows] = useState(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    collegeFetch(
      `/api/academy?view=input-signals&teamId=${encodeURIComponent(teamId)}&workId=${encodeURIComponent(workId)}`,
      { signal: controller.signal },
    )
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw Error(result.error || "Input review is unavailable.");
        return result;
      })
      .then((result) => {
        if (!controller.signal.aborted) {
          setRows(result.signals);
          setError("");
        }
      })
      .catch((cause) => {
        if (cause.name !== "AbortError") setError(cause.message);
      });
    return () => controller.abort();
  }, [teamId, workId, revision]);
  return (
    <section
      className="academy-input-review"
      aria-label="Editor input review signals"
    >
      <header>
        <h4>
          <ShieldCheck size={16} />
          Editor input review
        </h4>
        <button
          className="lab-tool"
          type="button"
          onClick={() => setRevision((n) => n + 1)}
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </header>
      <p>
        Sampled, client-reported activity, capped at one record per minute.
        Large edits may be legitimate. These signals do not prove copying,
        identify an extension or apply penalties. No clipboard content is
        recorded.
      </p>
      {error && <p role="alert">{error}</p>}
      {!rows && !error && <p role="status">Loading input activity…</p>}
      {rows?.length === 0 && (
        <p>
          No sampled input signals for this task. This does not verify an
          extension-free device.
        </p>
      )}
      {rows?.length > 0 && (
        <div className="academy-input-table">
          <table>
            <thead>
              <tr>
                <th>Recorded</th>
                <th>Player</th>
                <th>Observed activity</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    {new Date(row.at).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </td>
                  <td>{row.actor}</td>
                  <td>
                    {Object.entries(row.counts).map(([kind, count]) => (
                      <span key={kind}>
                        {inputSignalLabels[kind] || "Input event"}: {count}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
