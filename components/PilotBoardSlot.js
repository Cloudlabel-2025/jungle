"use client";
import Link from "./WorkspaceLink";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { cloneElement } from "react";
import { Busy } from "./ui";
import { programmeFlow } from "@/lib/programme-flow.js";
const AcademyObjectives = dynamic(() => import("./PhaseTwoObjectives"));

const PilotWorkspace = dynamic(() => import("./PilotWorkspace"), {
  loading: () => <Busy label="Opening programme work…" />,
});
export default function PilotBoardSlot({ data, children, preferredBoard }) {
  const params = useSearchParams();
  const flow = programmeFlow(data);
  const player = data.user.role === "GAMER";
  const hasProjectHistory = !player || (data.projectAttempts || []).length > 0 || (data.projectLevels || []).some(level => level.mapMission);
  const hasSprints = !player || flow.hasSprints;
  const board = preferredBoard || params.get("board");
  const show = hasSprints && (board === "programme" || (player && flow.trail === "legacy" && board !== "project"));
  const boardLink = (programme) => {
    const next = new URLSearchParams(params.toString());
    if (programme) next.set("board", "programme");
    else next.set("board", "project");
    return `?${next.toString()}`;
  };
  if (player && flow.trail === "academy" && !flow.hasSprints && !(hasProjectHistory && board === "project"))
    return <AcademyObjectives data={data} />;
  return (
    <>
      {hasProjectHistory && <div className="board-selector"><nav className="button-row board-switcher" aria-label="Objective boards">
        <Link
          className={`btn ${!show ? "primary" : ""}`}
          href={boardLink(false)}
          scroll={false}
          aria-current={!show ? "page" : undefined}
        >
          Saved project objectives
        </Link>
        {hasSprints && <Link
          className={`btn ${show ? "primary" : ""}`}
          href={boardLink(true)}
          scroll={false}
          aria-current={show ? "page" : undefined}
        >
          Weekly sprint work
        </Link>}
      </nav><p>
          {show
            ? "Approved programme sprints: assigned work, evidence and independent reviews."
            : "Follow the five Alumni Connect levels and published map missions. Weekly sprint work contains sprint tasks, reviews and acceptance."}
        </p>
      </div>}
      {show || !hasProjectHistory ? (
        <PilotWorkspace
          key={params.get("sprint") || "current"}
          user={data.user}
          levels={data.alumniMap || []}
        />
      ) : (
        player ? cloneElement(children, { projectOnly: true }) : children
      )}
    </>
  );
}
