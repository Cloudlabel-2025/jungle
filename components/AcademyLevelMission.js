"use client";
import dynamic from "next/dynamic";
import { Modal } from "./ui";
import PhaseTwoObjectives from "./PhaseTwoObjectives";
const Mission = dynamic(() => import("./PhaseTwoAcademy"), {
  loading: () => <p>Opening the level…</p>,
});
export default function AcademyLevelMission({
  level,
  user,
  teamId,
  close,
  initialPlayerId,
  playSession,
}) {
  if (user.role !== "GAMER")
    return (
      <section className="academy-review-page" aria-label="Player work review">
        <header className="academy-review-page-heading">
          <div>
            <small>PHASE 2 / PLAYER REVIEW</small>
            <h1>Review player work</h1>
          </div>
          <button type="button" className="lab-tool" onClick={close}>
            Back to player monitor
          </button>
        </header>
        <Mission
          key={`${teamId}:${initialPlayerId}`}
          user={user}
          teamId={teamId || user.teamId}
          initialLevel={level.number}
          embedded
          initialPlayerId={initialPlayerId}
          playSession={playSession}
          onProgress={() =>
            window.dispatchEvent(new CustomEvent("codewild:academy-progress"))
          }
        />
      </section>
    );
  return (
    <Modal
      portal
      wide
      title={`Level ${level.number} · ${level.name}`}
      kicker="INTO THE WILD / FULL-STACK MISSION"
      close={close}
    >
      <div className="academy-in-game">
        <PhaseTwoObjectives data={{ user, playSession }} initialLevel={level.number} />
      </div>
    </Modal>
  );
}
