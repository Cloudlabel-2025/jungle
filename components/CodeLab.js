"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "./WorkspaceLink";
import { defaultPhaseTwoTrail } from "@/lib/academy-map.js";
import { programmeFlow } from "@/lib/programme-flow.js";
const ExistingLab = dynamic(() => import("./TeamCodeLab"));
const MissionWorkspace = dynamic(() => import("./PhaseTwoAcademy"));
export default function CodeLab(props) {
  return <Suspense fallback={<p role="status">Opening Code Lab…</p>}><SelectedCodeLab {...props}/></Suspense>;
}
function SelectedCodeLab(props) {
  const query = useSearchParams(), level = Number(query?.get("level"));
  const selection = Number.isInteger(level) && level >= 1 && level <= 10
    ? {level, workId:query.get("workId") || undefined} : null;
  if (
    props.data.user.role !== "GAMER" ||
    !programmeFlow(props.data).trails.includes("academy") ||
    (!selection && defaultPhaseTwoTrail(props.data) === "legacy")
  )
    return <section className="code-lab-shell" aria-label="Code Lab workspace"><ExistingLab {...props} /></section>;
  return (
    <section className="code-lab-shell" aria-label="Code Lab workspace">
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
    </section>
  );
}
