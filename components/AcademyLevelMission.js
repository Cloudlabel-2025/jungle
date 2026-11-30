"use client";
import dynamic from "next/dynamic";
import { Modal } from "./ui";
import Link from "./WorkspaceLink";
const Mission = dynamic(() => import("./PhaseTwoAcademy"), {
  loading: () => <p>Opening the level…</p>,
});
export default function AcademyLevelMission({
  level,
  user,
  teamId,
  close,
  onNextLevel,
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
        {level.number === 1 && user.role === "GAMER" ? (
          <section className="academy">
            <span className="eyebrow">LEVEL 1 / CODE LAB INVESTIGATION</span>
            <h3>Investigate the damaged camp screen</h3>
            <p>
              Open your assigned file in Code Lab. Two lines have been removed
              without markers. Inspect the code and preview, identify the
              missing pieces, repair the file and run checks before submitting.
            </p>
            <Link className="btn primary" href="/gamer/ide?level=1">
              Open Level 1 in Code Lab
            </Link>
            <Link className="btn" href="/gamer/before-you-board">
              Read the Field Guide
            </Link>
          </section>
        ) : (
          <Mission
            key={level._id}
            user={user}
            teamId={teamId || user.teamId}
            initialLevel={level.number}
            embedded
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
