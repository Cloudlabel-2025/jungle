"use client";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import fetch from "@/lib/college-fetch.js";
import { academyMapLevels } from "@/lib/academy-map.js";
import { Panel } from "./ui";
import WorkspaceSelect from "./WorkspaceSelect";
import AcademyStars from "./AcademyStars";
const Mission = dynamic(() => import("./AcademyLevelMission"));

export default function PhaseTwoLevelCatalogue({ data, selectedTeam }) {
  const staff = data.user.role !== "GAMER",
    [teams, setTeams] = useState(data.teams || []),
    [team, setTeam] = useState(
      selectedTeam || data.user.teamId || data.teams?.[0]?._id || "",
    ),
    [levels, setLevels] = useState(data.academyMap || academyMapLevels()),
    [selected, setSelected] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    if (selectedTeam) {
      setTeam(selectedTeam);
      setSelected(null);
    }
  }, [selectedTeam]);
  useEffect(() => {
    if (!staff) return;
    let live = true;
    if (data.teams?.length) {
      setTeams(data.teams);
      setTeam((old) =>
        data.teams.some((t) => (t.id || t._id) === old)
          ? old
          : data.teams[0]._id || data.teams[0].id,
      );
    } else
      fetch("/api/academy?view=teams")
        .then(async (r) => {
          const value = await r.json();
          if (!r.ok) throw Error(value.error);
          if (live) {
            setTeams(value.teams);
            setTeam((old) => old || value.teams[0]?.id || "");
          }
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    return () => {
      live = false;
    };
  }, [staff, data.teams]);
  useEffect(() => {
    if (!staff) {
      setLevels(data.academyMap || academyMapLevels());
      return;
    }
    if (!team) return;
    let live = true;
    setSelected(null);
    setError("");
    setLevels(academyMapLevels());
    async function load() {
      try {
        const r = await fetch(
            `/api/academy?view=map&teamId=${encodeURIComponent(team)}`,
            { cache: "no-store" },
          ),
          value = await r.json();
        if (!r.ok) throw Error(value.error);
        if (live) setLevels(value.levels);
      } catch (e) {
        if (live) setError(e.message);
      }
    }
    load();
    window.addEventListener("codewild:academy-progress", load);
    return () => {
      live = false;
      window.removeEventListener("codewild:academy-progress", load);
    };
  }, [staff, team, data.academyMap]);
  const active = levels.find((l) => l._id === selected);
  return (
    <Panel
      title="Phase 2 game levels"
      kicker="INTO THE WILD / FULL-STACK EXPEDITION"
    >
      {staff && !selectedTeam && (
        <WorkspaceSelect
          label="Team"
          value={team}
          options={teams.map((t) => ({ value: t.id || t._id, label: t.name }))}
          onChange={setTeam}
        />
      )}
      <p>
        The same ten levels appear on the player’s game map. Repair code, build
        a Bootstrap/React interface, connect an Express/MongoDB backend, then
        deliver and demonstrate the full-stack project.
      </p>
      {error && (
        <p role="alert" className="academy-error">
          {error}
        </p>
      )}
      <div className="player-level-catalogue">
        {levels.map((level) => (
          <button
            key={level._id}
            aria-pressed={selected === level._id}
            onClick={() => setSelected(level._id)}
          >
            <small>
              LEVEL {String(level.number).padStart(2, "0")} · {level.skills}
            </small>
            <strong>{level.name}</strong>
            <span>{level.statusLabel || "Open level details"}</span>
            <AcademyStars
              stars={level.stars}
              pendingValidation={level.pendingValidation}
            />
          </button>
        ))}
      </div>
      {active && (
        <Mission
          playSession={data.playSession}
          level={active}
          user={data.user}
          teamId={team}
          close={() => setSelected(null)}
          onNextLevel={(number) => setSelected(`academy-${number}`)}
        />
      )}
    </Panel>
  );
}
