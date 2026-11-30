"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
const Academy = dynamic(() => import("./PhaseTwoLevelCatalogue"));
const Existing = dynamic(() => import("./StaffTeamLab"));
export default function StaffCodeWorkspace({ user, notify }) {
  const [tab, setTab] = useState("academy");
  return (
    <>
      <nav className="academy-switch" aria-label="Staff coding workspaces">
        <button
          className="btn"
          aria-pressed={tab === "academy"}
          onClick={() => setTab("academy")}
        >
          Phase 2 mission reviews & certification
        </button>
        <button
          className="btn"
          aria-pressed={tab === "existing"}
          onClick={() => setTab("existing")}
        >
          Existing team lab reviews
        </button>
      </nav>
      {tab === "academy" ? (
        <Academy data={{ user }} />
      ) : (
        <Existing notify={notify} />
      )}
    </>
  );
}
