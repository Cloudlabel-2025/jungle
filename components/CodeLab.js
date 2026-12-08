"use client";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "./WorkspaceLink";
import { defaultPhaseTwoTrail } from "@/lib/academy-map.js";
const ExistingLab = dynamic(() => import("./TeamCodeLab"));
const MissionWorkspace = dynamic(() => import("./PhaseTwoAcademy"));
export default function CodeLab(props) {
  const [selection, setSelection] = useState(null),
    [ready, setReady] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search),
      level = Number(query.get("level"));
    if (Number.isInteger(level) && level >= 1 && level <= 10)
      setSelection({ level, workId: query.get("workId") || undefined });
    setReady(true);
  }, []);
  if (!ready) return <p role="status">Opening Code Lab…</p>;
  if (
    props.data.user.role !== "GAMER" ||
    (!selection && defaultPhaseTwoTrail(props.data) === "legacy")
  )
    return <ExistingLab {...props} />;
  return (
    <>
      {props.data.playSession &&
        !["ACTIVE", "EXTRA"].includes(props.data.playSession.state) && (
          <p className="callout">
            Clock in before running official checks or submitting. Your saved
            drafts remain available.
          </p>
        )}
      {selection ? (
        <MissionWorkspace
          key={`${selection.level}:${selection.workId || "current"}`}
          user={props.data.user}
          teamId={props.data.user.teamId}
          initialLevel={selection.level}
          initialWorkId={selection.workId}
          codeLab
          embedded
          playSession={props.data.playSession}
          onProgress={() =>
            window.dispatchEvent(new CustomEvent("codewild:academy-progress"))
          }
        />
      ) : (
        <section className="objectives-task-brief">
          <span className="eyebrow">CODE LAB</span>
          <h2>Choose your mission</h2>
          <p>
            Your objectives contain the task brief, requirements and team
            progress.
          </p>
          <Link className="btn primary" href="/gamer/objectives">
            View objectives
          </Link>
        </section>
      )}
    </>
  );
}
