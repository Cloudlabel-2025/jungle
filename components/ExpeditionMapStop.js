"use client";
import { Check, LockKeyhole } from "lucide-react";
import LevelEmblem from "./LevelEmblem";
import AcademyStars from "./AcademyStars";

export default function ExpeditionMapStop({
  level,
  point,
  clear,
  active,
  onSelect,
}) {
  const locked = level.state === "LOCKED";
  return (
    <button
      type="button"
      className={`game-stop ${clear ? "cleared" : ""} ${active ? "current" : ""} ${locked ? "project-locked" : ""}`}
      style={{ left: `${point.x}px`, top: `${point.y}px` }}
      data-label-placement={point.labelPlacement}
      disabled={locked}
      title={`Level ${level.number} · ${level.name}${locked ? ` · ${level.statusLabel}` : ""}`}
      onClick={() => {
        if (!locked) onSelect(level);
      }}
      aria-label={`Level ${level.number}: ${level.name}, ${locked ? "Locked. " : ""}${level.statusLabel}`}
    >
      <span className="game-stop-marker hazard-marker">
        {locked ? (
          <LockKeyhole
            className="hazard-lock-icon"
            size={30}
            aria-hidden="true"
          />
        ) : (
          <LevelEmblem level={level} />
        )}
        <span className="hazard-level-number">
          {String(level.number).padStart(2, "0")}
        </span>
        {clear && !locked && (
          <span className="hazard-clear-seal">
            <Check size={13} />
          </span>
        )}
      </span>
      <span className="game-stop-label">
        <span className="hazard-level-caption">
          {level.kind === "PROJECT" ? "BONUS MISSION" : "LEVEL"}{" "}
          {String(level.number).padStart(2, "0")}
        </span>
        <span className="hazard-title">{level.name}</span>
        <small>{level.statusLabel}</small>
        {level.kind === "ACADEMY" && clear && !locked && level.stars > 0 && (
          <AcademyStars stars={level.stars} />
        )}
      </span>
    </button>
  );
}
