"use client";
import dynamic from "next/dynamic";
import { Modal } from "./ui";
import Link from "./WorkspaceLink";
import { teamFoundationVersion } from "@/lib/academy-foundation.js";
const Mission = dynamic(() => import("./PhaseTwoAcademy"), {
  loading: () => <p>Opening the level…</p>,
});
export default function AcademyLevelMission({
  level,
  user,
  teamId,
  close,
  onNextLevel,
  initialPlayerId,
  playSession,
}) {
  return (
    <Modal
      portal
      wide
      title={`Level ${level.number} · ${level.name}`}
      kicker="INTO THE WILD / FULL-STACK MISSION"
      close={close}
    >
      <div className="academy-in-game">
        {level.number <= 2 && user.role === "GAMER" ? (
          <section className="academy">
            <span className="eyebrow">
              LEVEL {level.number} / CODE LAB INVESTIGATION
            </span>
            <h3>Investigate your assigned application</h3>
            <p>
              {level.version === teamFoundationVersion
                ? "Complete every task assigned to you. Each level keeps all 25 team tasks and shares them as evenly as possible among active players: three players receive 9, 8 and 8. Work in your private draft; validated repairs join the shared team build. Read this task's requirements, investigate the assigned file and ask your avatar for a gradual clue."
                : level.tasksPerPlayer === 5
                  ? "Complete five unique tasks in your own full-stack project. Your responsibility switches after every two tasks across Levels 1 and 2. Inspect the files, repair unmarked faults, run checks and explain each change."
                  : "Open your saved repair in Code Lab. Inspect the code, identify the missing pieces and run checks before submitting. Your existing work is preserved."}
            </p>
            <Link
              className="btn primary"
              href={`/gamer/ide?level=${level.number}`}
            >
              Open Level {level.number} in Code Lab
            </Link>
            <Link className="btn" href="/gamer/before-you-board">
              Read the Field Guide
            </Link>
          </section>
        ) : (
          <Mission
            playSession={playSession}
            key={level._id}
            user={user}
            teamId={teamId || user.teamId}
            initialLevel={level.number}
            embedded
            initialPlayerId={initialPlayerId}
            onNextLevel={onNextLevel}
            onProgress={() =>
              window.dispatchEvent(new CustomEvent("codewild:academy-progress"))
            }
          />
        )}
      </div>
    </Modal>
  );
}
