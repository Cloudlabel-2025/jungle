"use client";
import { useState } from "react";
import Link from "./WorkspaceLink";
import { Play, Lock, CheckCircle2, Target } from "lucide-react";
import { buildAcademyMap } from "@/lib/academy-map.js";
import AcademyStars from "./AcademyStars";

export default function PhaseTwoObjectives({
  data,
  initialLevel,
  onPlay,
  compact = false,
}) {
  const levels = data.academyMap || buildAcademyMap(data.user, null);
  const [number, setNumber] = useState(
    Number(initialLevel) ||
      levels.find((level) => level.state !== "CLEARED")?.number ||
      1,
  );
  const level = levels.find((item) => item.number === number) || levels[0];
  const tasks = (level.tasks || []).filter((task) => task.mine);
  const label = `${level.state === "AVAILABLE" ? "Play" : level.state === "CLEARED" ? "Review" : "Continue"} Level ${level.number}`;
  return (
    <section
      className={`academy phase-two-objectives${compact ? " is-compact" : ""}`}
    >
      <header className="academy-level-heading">
        <div>
          <span className="eyebrow">INTO THE WILD / MISSION OBJECTIVES</span>
          <h2>Your expedition orders</h2>
          <p>
            Choose a checkpoint to see its task and what your crew must
            demonstrate.
          </p>
        </div>
        <Target size={32} aria-hidden="true" />
      </header>
      <nav className="academy-objective-levels" aria-label="Phase 2 levels">
        {levels.map((item) => (
          <button
            key={item._id}
            className="btn"
            aria-pressed={item.number === number}
            onClick={() => setNumber(item.number)}
          >
            {item.state === "CLEARED" ? (
              <CheckCircle2 size={15} />
            ) : !item.canOpen ? (
              <Lock size={15} />
            ) : null}
            {item.number}
          </button>
        ))}
      </nav>
      <header className="academy-level-heading">
        <div>
          <span className="eyebrow">
            LEVEL {level.number} · {level.skills}
          </span>
          <h3>{level.name}</h3>
        </div>
        <AcademyStars
          stars={level.stars}
          pendingValidation={level.pendingValidation}
        />
      </header>
      <p className="academy-objective-goal">{level.goal}</p>
      {level.helicopterPart && (
        <p className="callout">
          {level.helicopterPart.earned
            ? "Recovered & fitted"
            : "Complete this level to recover"}
          : <strong>{level.helicopterPart.name}</strong>.{" "}
          {level.helicopterPart.description}
        </p>
      )}
      <h4>
        {tasks.length
          ? "Your assigned work"
          : "Your task when this level opens"}
      </h4>
      {tasks.length ? (
        tasks.map((task) => (
          <article className="academy-objective-task" key={task._id}>
            <strong>{task.title}</strong>
            <p>{task.objective || level.goal}</p>
            <small>{task.state}</small>
            <AcademyStars stars={task.stars} />
          </article>
        ))
      ) : (
        <p>
          {level.number <= 2
            ? `Investigate your own code variant and repair ${level.number === 1 ? "two separated missing lines" : "the missing code"}. Run the checks and explain a repair. Your crew shares five repair tasks across its active members.`
            : "Build your assigned feature in the shared project, run it, test its behaviour and submit your saved contribution with evidence. Your crew shares five feature tasks across its active members."}
        </p>
      )}
      <h4>How this checkpoint is validated</h4>
      <ul>
        {(level.acceptance || []).map((item) => (
          <li key={item.id}>{item.text}</li>
        ))}
      </ul>
      <p className="muted">
        {level.number <= 2
          ? "Passing all automatic repair checks earns 3 stars for the task."
          : "CC or MC checks the evidence and awards 1–3 stars for each accepted task."}{" "}
        The level clears when all five crew tasks are accepted. Its stars are
        the rounded-down average of the five task grades; 3 stars requires every
        task to earn 3.
      </p>
      {!level.canOpen ? (
        <p className="callout">
          <Lock size={16} /> {level.statusLabel}
        </p>
      ) : onPlay ? (
        <button className="btn primary" onClick={() => onPlay(level)}>
          <Play size={17} />
          {label}
        </button>
      ) : (
        <Link
          className="btn primary"
          href={`/gamer/dashboard?phase2=fullstack&level=${level.number}`}
        >
          <Play size={17} />
          {label}
        </Link>
      )}
      {!compact && (
        <Link className="btn" href="/gamer/dashboard">
          Return to expedition map
        </Link>
      )}
    </section>
  );
}
