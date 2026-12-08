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
        {user.role === "GAMER" ? (
          <PhaseTwoObjectives
            data={{ user, playSession }}
            initialLevel={level.number}
          />
        ) : (
          <Mission
            key={level._id}
            user={user}
            teamId={teamId || user.teamId}
            initialLevel={level.number}
            embedded
            initialPlayerId={initialPlayerId}
            playSession={playSession}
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
