"use client";
import { useState } from "react";
import { setActiveCollege } from "@/lib/college-fetch.js";
import TeamCodeLab from "./TeamCodeLab.js";
import StaffTeamLab from "./StaffTeamLab.js";
import AcademyProjectStudio from "./AcademyProjectStudio.js";
import { prefix } from "@/lib/catalog.js";
export default function TeamCodeStudio({
  user,
  academy = false,
  academyLevel = 5,
  studioTeamId,
}) {
  setActiveCollege(user.collegeId);
  const [notice, setNotice] = useState(null);
  return (
    <div className="team-studio-page">
      <div className="team-studio-top">
        <a
          href={
            academy
              ? `/${prefix(user.role)}/dashboard?phase2=fullstack&level=${academyLevel}`
              : `/${prefix(user.role)}/ide`
          }
        >
          ← Return to your expedition
        </a>
        <span>{user.name} · Coding studio</span>
      </div>
      {notice && (
        <div
          className="team-studio-notice"
          role={notice.type === "error" ? "alert" : "status"}
        >
          {notice.message}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            ×
          </button>
        </div>
      )}
      {academy ? (
        <AcademyProjectStudio
          teamId={studioTeamId || user.teamId}
          userId={user._id}
          staff={user.role !== "GAMER"}
          level={academyLevel}
        />
      ) : user.role === "GAMER" ? (
        <TeamCodeLab
          data={{ user }}
          studio
          notify={(message, type) => setNotice({ message, type })}
        />
      ) : (
        <StaffTeamLab
          notify={(message, type) => setNotice({ message, type })}
        />
      )}
    </div>
  );
}
