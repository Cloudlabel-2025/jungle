"use client";
import { useState } from "react";
import { BookOpen, LockKeyhole, ArrowRight, Cog } from "lucide-react";
import { academyLevels } from "@/lib/academy-curriculum.js";
import { playerLevelGuide } from "@/lib/academy-player-guide.js";
import { foundationLevels } from "@/lib/academy-foundation.js";
import { alumniLevels, alumniVersion } from "@/lib/alumni-curriculum.js";

export default function PhaseTwoFieldGuide({
  levels = foundationLevels(academyLevels),
  initialLevel = 1,
  trail = "academy",
  onOpenLevel,
  busy = false,
}) {
  const [number, setNumber] = useState(Number(initialLevel));
  const supplied = levels.find((level) => level.number === number) || levels[0];
  if (!supplied) return null;
  const level =
    trail === "legacy"
      ? supplied
      : {
          ...(supplied.curriculumVersion === alumniVersion || supplied.version === alumniVersion ? alumniLevels(academyLevels) : academyLevels).find((item) => item.number === supplied.number),
          ...supplied,
        };
  const guide = playerLevelGuide(level.number, trail, level.curriculumVersion || level.version);
  if (!guide)
    return (
      <p>
        This level's instructions are not available yet. Ask your Guide for the
        mission brief.
      </p>
    );
  const locked =
    level.released === false ||
    level.unlocked === false ||
    level.state === "LOCKED" ||
    level.canOpen === false;
  const criteria =
    level.criteria || level.acceptance?.map((item) => item.text) || [];
  return (
    <section className="phase-two-field-guide" aria-label="Phase 2 field guide">
      <header>
        <span className="eyebrow">
          <BookOpen size={16} /> FIELD GUIDE / HOW TO PLAY
        </span>
        <h3>Every level, explained</h3>
        <p>
          Choose any level to read its instructions. Reading ahead keeps your
          current task and saved work in place.
        </p>
      </header>
      <div className="field-guide-layout">
        <nav
          className="field-guide-levels"
          aria-label="Read each level's guide"
        >
          {levels.map((item) => (
            <button
              type="button"
              key={item.id || item._id || item.number}
              aria-pressed={item.number === level.number}
              onClick={() => setNumber(item.number)}
            >
              <span>{String(item.number).padStart(2, "0")}</span>
              <strong>{item.name}</strong>
              {(item.unlocked === false ||
                item.state === "LOCKED" ||
                item.canOpen === false) && (
                <LockKeyhole
                  size={15}
                  aria-label="Play locked; guide available"
                />
              )}
            </button>
          ))}
        </nav>
        <article
          className="field-guide-content"
          aria-label={`How to play Level ${level.number}`}
        >
          <span className="eyebrow">
            LEVEL {level.number} · {level.skills || level.subtitle}
          </span>
          <h4>{level.name}</h4>
          <p className="field-guide-goal">{level.mission || level.goal}</p>
          <section>
            <h4>Where to play</h4>
            <p>{guide.where}</p>
          </section>
          <section>
            <h4>How to play</h4>
            <ol className="field-guide-steps">
              {guide.steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </section>
          <section>
            <h4>What to submit</h4>
            <ul>
              {guide.submit.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          {criteria.length > 0 && (
            <section>
              <h4>Completion checks</h4>
              <ul>
                {criteria.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          )}
          <section className="field-guide-help">
            <h4>If you get stuck</h4>
            <ul>
              {guide.stuck.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          {level.helicopterPart && (
            <p className="academy-part-reward">
              <Cog size={18} />
              <span>
                Team recovery reward:{" "}
                <strong>{level.helicopterPart.name}</strong>. Recovered after
                this level is accepted.
              </span>
            </p>
          )}
          {level.lesson?.length > 0 && (
            <section className="field-guide-basics">
              <h4>Learn the basics and see an example</h4>
              {level.lesson.map((item) => (
                <p key={item}>{item}</p>
              ))}
              {level.example && <pre>{level.example}</pre>}
              {level.reference && (
                <a href={level.reference} target="_blank" rel="noreferrer">
                  Read the official learning guide ↗
                </a>
              )}
            </section>
          )}
          <p className="muted">
            {level.tasksPerTeam === 25
              ? "Your crew clears this level after all 25 core tasks and the required individual CC/MC reviews are accepted. Finish your tasks, then help your crew prepare for review."
              : trail === "academy"
              ? "The crew clears each level when all five core tasks are accepted. Your own tasks may finish first; check your personal progress while the crew catches up."
              : "Complete the released sprint and its acceptance review with your crew before continuing."}
          </p>
          {locked ? (
            <p className="callout">
              <LockKeyhole size={16} /> You can read this guide now. Complete
              the previous level and wait for any required release to play.
            </p>
          ) : (
            onOpenLevel && (
              <button
                type="button"
                className="btn primary"
                disabled={busy}
                onClick={() => onOpenLevel(level.number)}
              >
                Open Level {level.number}
                <ArrowRight size={16} />
              </button>
            )
          )}
        </article>
      </div>
    </section>
  );
}
