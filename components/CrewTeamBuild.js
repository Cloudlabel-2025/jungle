"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import fetch from "@/lib/college-fetch.js";
const Runtime = dynamic(() => import("./FoundationRuntime"), { ssr: false });
export default function CrewTeamBuild({ teamId, level = 1 }) {
  const [project, setProject] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    let gone = false;
    async function load() {
      try {
        const query =
          level <= 2
            ? `view=foundation-project&level=${level}`
            : "view=project";
        const response = await fetch(
          `/api/academy?${query}&teamId=${encodeURIComponent(teamId)}`,
          { cache: "no-store" },
        );
        const value = await response.json();
        if (!response.ok) throw Error(value.error);
        if (!gone) setProject(value);
      } catch (e) {
        if (!gone) setError(e.message);
      }
    }
    load();
    return () => {
      gone = true;
    };
  }, [teamId, level]);
  if (error) return <p role="status">{error}</p>;
  if (!project?.files) return <p>Opening published team build…</p>;
  return (
    <>
      <p className="monitor-muted">
        Published team build · version {project.version}. Running it here uses
        your browser sandbox and does not change code or teammates’ drafts.
      </p>
      <Runtime
        files={project.files}
        level={level}
        sourceLabel="Published team build"
      />
    </>
  );
}
