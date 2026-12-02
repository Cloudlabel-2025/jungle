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
  const [repairLevel, setRepairLevel] = useState(1);
  const [tab, setTab] = useState(() =>
    defaultPhaseTwoTrail(props.data) === "legacy"
      ? "existing"
      : props.data.academyMap?.[0]?.state === "CLEARED"
        ? "academy"
        : "repair",
  );
  useEffect(() => {
    const level = Number(
      new URLSearchParams(window.location.search).get("level"),
    );
    if ([1, 2].includes(level)) {
      setTab("repair");
      setRepairLevel(level);
    }
  }, []);
  const map = props.data.academyMap || [],
    ready = map[1]?.state === "CLEARED";
  const level =
    map.find((l) => ["ACTIVE", "REVIEW", "AVAILABLE"].includes(l.state))
      ?.number || 10;
  return (
    <>
      {props.data.user.role === "GAMER" && props.data.playSession && !["ACTIVE", "EXTRA"].includes(props.data.playSession.state) && <p className="callout">Clock in using the header clock before playing Phase 2. Your saved code remains available; starting levels, running official checks and submitting work require an active shift.</p>}
      <nav className="academy-switch" aria-label="Coding workspaces">
        {[1, 2].map((number) => (
          <button
            key={number}
            className="btn"
            aria-pressed={tab === "repair" && repairLevel === number}
            onClick={() => {
              setRepairLevel(number);
              setTab("repair");
            }}
          >
            Level {number} investigation
          </button>
        ))}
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
          <RepairLab
            playSession={props.data.playSession}
            user={props.data.user}
            teamId={props.data.user.teamId}
            key={repairLevel}
            initialLevel={repairLevel}
            embedded
            codeLab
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
              Levels 1 and 2 are available in the task tabs above.
            </p>
          )}
        </>
      )}
    </>
  );
}
