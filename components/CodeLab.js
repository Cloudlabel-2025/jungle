"use client";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Link, { useWorkspaceRouter } from "./WorkspaceLink";
import { defaultPhaseTwoTrail } from "@/lib/academy-map.js";
const ProjectStudio = dynamic(() => import("./AcademyProjectStudio"));
const ExistingLab = dynamic(() => import("./TeamCodeLab"));
const RepairLab = dynamic(() => import("./PhaseTwoAcademy"));
export default function CodeLab(props) {
  const router = useWorkspaceRouter();
  const [tab, setTab] = useState(() =>
    defaultPhaseTwoTrail(props.data) === "legacy"
      ? "existing"
      : props.data.academyMap?.[0]?.state === "CLEARED"
        ? "academy"
        : "repair",
  );
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("level") === "1")
      setTab("repair");
  }, []);
  const map = props.data.academyMap || [],
    ready = map[1]?.state === "CLEARED";
  const level =
    map.find((l) => ["ACTIVE", "REVIEW", "AVAILABLE"].includes(l.state))
      ?.number || 10;
  return (
    <>
      <nav className="academy-switch" aria-label="Coding workspaces">
        <button
          className="btn"
          aria-pressed={tab === "repair"}
          onClick={() => setTab("repair")}
        >
          Level 1 investigation
        </button>
        <button
          className="btn"
          aria-pressed={tab === "academy"}
          onClick={() => setTab("academy")}
        >
          Full-stack project studio
        </button>
        <button
          className="btn"
          aria-pressed={tab === "existing"}
          onClick={() => setTab("existing")}
        >
          Existing team Code Lab
        </button>
      </nav>
      {tab === "repair" ? (
        <>
          <p className="callout">
            Investigate your Level 1 code file here. Find and restore the
            missing code without highlighted gaps.
          </p>
          <RepairLab
            user={props.data.user}
            teamId={props.data.user.teamId}
            initialLevel={1}
            embedded
            onNextLevel={(number) =>
              router.push(`/gamer/dashboard?phase2=fullstack&level=${number}`)
            }
            onProgress={() =>
              window.dispatchEvent(new CustomEvent("codewild:academy-progress"))
            }
          />
        </>
      ) : tab === "existing" ? (
        <ExistingLab {...props} />
      ) : (
        <>
          <p>
            Start and continue Phase 2 levels from the game map. This studio is
            the shared coding tool for those missions.
          </p>
          <Link
            className="btn"
            href={
              "/gamer/dashboard?phase2=fullstack&level=" + Math.max(1, level)
            }
          >
            Return to my map level
          </Link>
          {ready ? (
            <ProjectStudio
              teamId={props.data.user.teamId}
              userId={props.data.user._id}
              staff={false}
              level={level}
            />
          ) : (
            <p className="callout">
              Complete map levels 1 and 2 to unlock the shared project studio.
              Level 1 is available in the investigation tab above; Level 2 opens
              from the map.
            </p>
          )}
        </>
      )}
    </>
  );
}
