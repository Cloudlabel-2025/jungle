"use client";
import dynamic from "next/dynamic";
const Academy = dynamic(() => import("./PhaseTwoAcademy"), {
  loading: () => <p role="status">Opening your mission objectives…</p>,
});
export default function PhaseTwoObjectives({ data, initialLevel }) {
  return (
    <Academy
      user={data.user}
      teamId={data.user.teamId}
      initialLevel={Number(initialLevel) || undefined}
      objectiveMode
      playSession={data.playSession}
    />
  );
}
