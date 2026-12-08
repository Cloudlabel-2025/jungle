"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Users, UserRound, Files, RefreshCw } from "lucide-react";
import collegeFetch from "@/lib/college-fetch.js";
import { teamFoundationVersion } from "@/lib/academy-foundation.js";
import FoundationPanel from "./FoundationPanel";
const Runtime = dynamic(() => import("./FoundationRuntime"), { ssr: false });
const Editor = dynamic(() => import("./TeamCodeEditor"), { ssr: false });

export default function FoundationOutput({ files, work, teamId, onFile }) {
  const [mode, setMode] = useState("private"),
    [project, setProject] = useState(null),
    [error, setError] = useState(""),
    [refresh, setRefresh] = useState(0),
    [inspect, setInspect] = useState(false),
    [path, setPath] = useState("");
  const shared =
    work.assignmentVersion === teamFoundationVersion && Boolean(teamId);
  const loadedRevision = useRef(null);
  useEffect(() => {
    if (!shared || mode !== "team") return;
    let alive = true,
      pending = false,
      controller;
    async function load() {
      if (pending || document.hidden) return;
      pending = true;
      controller = new AbortController();
      try {
        const response = await collegeFetch(
          `/api/academy?view=foundation-project&teamId=${encodeURIComponent(teamId)}&level=${work.level}${loadedRevision.current === null ? "" : `&version=${loadedRevision.current}`}`,
          { signal: controller.signal },
        );
        const next = await response.json();
        if (!response.ok)
          throw Error(next.error || "Could not load the team build.");
        if (alive) {
          loadedRevision.current = next.version;
          setProject((previous) =>
            next.unchanged && previous ? { ...previous, ...next } : next,
          );
          setError("");
        }
      } catch (cause) {
        if (alive && cause.name !== "AbortError") setError(cause.message);
      } finally {
        pending = false;
      }
    }
    load();
    const interval = setInterval(load, 10000);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      controller?.abort();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", load);
    };
  }, [shared, mode, teamId, work.level, work.version, refresh]);
  const outputFiles = mode === "team" ? project?.files : files;
  const selected =
    path && project?.files?.[path] !== undefined
      ? path
      : Object.keys(project?.files || {})[0];
  return (
    <>
      {shared && (
        <div className="foundation-output-mode" aria-label="Output source">
          <div role="group" aria-label="Choose code to run">
            <button
              type="button"
              className="lab-tool"
              aria-pressed={mode === "private"}
              onClick={() => setMode("private")}
            >
              <UserRound size={15} />
              My draft
            </button>
            <button
              type="button"
              className="lab-tool"
              aria-pressed={mode === "team"}
              onClick={() => setMode("team")}
            >
              <Users size={15} />
              Team build
            </button>
          </div>
          {mode === "team" && (
            <>
              <p role="status">
                {project
                  ? `Team revision ${project.version} · ${Object.keys(project.contributions).length}/${project.taskCount} repairs published${project.updatedByName ? ` · ${project.updatedByName}` : ""}`
                  : "Loading team build…"}
              </p>
              <p>
                One shared project, run on this device. Unfinished team repairs
                may prevent it from starting. Your draft stays private.
              </p>
              <div role="group" aria-label="Team build tools">
                <button
                  className="lab-tool"
                  type="button"
                  onClick={() => setRefresh((n) => n + 1)}
                >
                  <RefreshCw size={14} />
                  Refresh build
                </button>
                <button
                  className="lab-tool"
                  type="button"
                  disabled={!project}
                  onClick={() => setInspect(true)}
                >
                  <Files size={14} />
                  Team code
                </button>
              </div>
              {error && (
                <p role="alert">
                  {error} Your last loaded build and private draft are retained.
                </p>
              )}
            </>
          )}
        </div>
      )}
      <Runtime
        workId={work._id}
        contract={mode === "team" ? project?.runtimeContract : work.puzzle?.runtimeContract}
        onFile={onFile}
        files={outputFiles || files}
        level={work.level}
        sourceLabel={
          mode === "team" && project
            ? `Team revision ${project.version}`
            : "Private device draft"
        }
      />
      {inspect && project && (
        <FoundationPanel
          title={`Team code · revision ${project.version}`}
          onClose={() => setInspect(false)}
        >
          <p>
            Published team code is read-only here. Make repairs in your private
            editor and use Submit task after the checks pass.
          </p>
          <div
            className="foundation-team-files"
            role="group"
            aria-label="Team files"
          >
            {Object.keys(project.files).map((file) => (
              <button
                type="button"
                className="lab-tool"
                key={file}
                aria-pressed={file === selected}
                onClick={() => setPath(file)}
              >
                {file}
              </button>
            ))}
          </div>
          <div className="foundation-team-source">
            <Editor
              value={project.files[selected] || ""}
              path={selected}
              disabled
              assessed
              onChange={() => {}}
            />
          </div>
        </FoundationPanel>
      )}
    </>
  );
}
