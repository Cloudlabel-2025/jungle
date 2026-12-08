"use client";
import { Award, CheckCircle2, Clock3, Sparkles } from "lucide-react";
import { academyPersonalResult } from "@/lib/academy-rewards.js";
import { avatarFor } from "@/lib/avatar.js";
import AvatarPortrait from "./AvatarPortrait";
import AcademyStars from "./AcademyStars";
import {
  ACADEMY_TEAM_STAR_BANDS,
  academyTeamScoreBreakdown,
} from "@/lib/academy-results.js";

export default function AcademyTeamResults({ data, level, userId }) {
  const verified =
    level.complete &&
    !level.pendingValidation &&
    Number.isInteger(level.stars) &&
    level.stars > 0;
  const works = data.works.filter(
    (w) => !w.archivedAt && w.level === level.number && !w.retryAttempt,
  );
  const completed = works.filter((w) => w.state === "ACCEPTED").length;
  const total =
    level.tasksPerTeam || works[0]?.expectedCoreTasks || works.length;
  const contributions = academyTeamScoreBreakdown(data.works, level.number).map(
    (row) => {
      const member = data.members.find((p) => p._id === row.userId);
      const former = data.formerContributors?.find(
        (p) => p.id === row.userId && p.level === level.number,
      );
      return {
        ...row,
        name: member?.name || former?.name || "Former teammate",
        former: !member,
      };
    },
  );
  return (
    <section
      className="crew-results"
      aria-label={`Level ${level.number} team results`}
    >
      <header
        className={`crew-results-banner${verified ? " is-verified" : ""}`}
      >
        <div className="crew-results-crest" aria-hidden="true">
          <Award size={42} />
        </div>
        <div className="crew-results-title">
          <span className="eyebrow">
            LEVEL {level.number} · {data.team?.name || "YOUR CREW"}
          </span>
          <h3>
            {verified
              ? "Look what you achieved together!"
              : "Every explorer counts"}
          </h3>
          <p>
            {verified
              ? "Different strengths. One shared achievement."
              : "Finish your tasks and let CC/MC review your learning."}
          </p>
          <span className="crew-results-progress">
            <CheckCircle2 size={15} /> {completed}/{total} team tasks completed
          </span>
        </div>
        <div className="crew-results-rating" aria-label="Overall team rating">
          <span>Overall team stars</span>
          {verified ? (
            <>
              <AcademyStars value={level.stars} />
              <strong>
                {level.stars} / 3 <small>TEAM STARS</small>
              </strong>
              {level.maxStarPoints === 75 && (
                <span className="crew-results-points">
                  {level.starPoints}/75 team points
                </span>
              )}
            </>
          ) : (
            <>
              <Clock3 size={25} />
              <strong>Not awarded yet</strong>
              <small>
                {level.tasksComplete
                  ? "Awaiting review & star validation"
                  : "Team is still building"}
              </small>
            </>
          )}
        </div>
      </header>
      {total === 25 && (
        <div className="crew-results-bands" aria-label="Team star score bands">
          {ACADEMY_TEAM_STAR_BANDS.map((band) => (
            <div
              key={band.stars}
              className={
                verified && level.stars === band.stars ? "is-current" : ""
              }
              aria-current={
                verified && level.stars === band.stars ? "true" : undefined
              }
            >
              <AcademyStars value={band.stars} />
              <strong>
                {band.min}–{band.max} points
              </strong>
              <small>
                {band.stars} team {band.stars === 1 ? "star" : "stars"}
              </small>
            </div>
          ))}
        </div>
      )}
      <div className="crew-results-roster-heading">
        <h4>Your crew's individual results</h4>
        <span>One grade per player · all assigned tasks</span>
      </div>
      <div className="crew-results-roster">
        {data.members.map((player) => {
          const rows = works.filter((w) => w.userId === player._id);
          const result = academyPersonalResult(rows, level.number, player._id);
          const graded = result.approved && result.stars > 0;
          const done = rows.filter((w) => w.state === "ACCEPTED").length;
          return (
            <article
              className={`crew-result-player${player._id === userId ? " is-you" : ""}${graded ? " is-graded" : ""}`}
              key={player._id}
            >
              <div className="crew-result-portrait">
                <AvatarPortrait
                  avatar={avatarFor(player)}
                  mood={graded ? "celebrate" : "ready"}
                  alt=""
                />
              </div>
              <div className="crew-result-player-name">
                <h5>{player.name}</h5>
                {player._id === userId && <span>You</span>}
              </div>
              {graded ? (
                <div className="crew-result-grade">
                  <AcademyStars value={result.stars} />
                  <strong>{result.stars}/3 overall stars</strong>
                  <small>CC/MC approved · first completion</small>
                </div>
              ) : (
                <div className="crew-result-grade is-pending">
                  <Clock3 size={18} />
                  <strong>
                    {result.complete
                      ? "Awaiting CC/MC stars"
                      : rows.length
                        ? "Adventure in progress"
                        : "Tasks not assigned yet"}
                  </strong>
                </div>
              )}
              <div className="crew-result-task-progress">
                <span>
                  {done}/{rows.length} tasks completed
                </span>
                <progress
                  value={done}
                  max={Math.max(1, rows.length)}
                  aria-label={`${player.name}: ${done} of ${rows.length} tasks completed`}
                />
              </div>
            </article>
          );
        })}
      </div>
      {total === 25 && (
        <section
          className="crew-score-explainer"
          aria-label="How your stars were calculated"
        >
          <header>
            <Sparkles size={20} />
            <h4>How your stars were earned</h4>
          </header>
          <h5>1. Your CC/MC assigns one overall grade</h5>
          <p>
            They review all your assigned code, task results and what you
            learnt. Your grade covers all your tasks together.
          </p>
          <div className="crew-score-rubric">
            <span>
              <strong>1 star</strong> Meets the essentials
            </span>
            <span>
              <strong>2 stars</strong> Clear, tested work
            </span>
            <span>
              <strong>3 stars</strong> Thorough work and understanding
            </span>
          </div>
          <h5>2. Your completed tasks contribute team points</h5>
          <p>
            Completed tasks × approved grade = your contribution. These points
            build the team score; they are not extra personal stars.
          </p>
          <ul className="crew-score-contributions">
            {contributions.map((row) => (
              <li key={row.userId}>
                <span>
                  <strong>
                    {row.name}
                    {row.userId === userId ? " · You" : ""}
                  </strong>
                  <small>
                    {row.former
                      ? "Retained completed contribution"
                      : `${row.taskCount} assigned tasks`}
                    {row.improved
                      ? " · Verified retry improvement included"
                      : ""}
                  </small>
                </span>
                <span className="crew-score-equation">
                  {row.pending
                    ? "Awaiting completion / verified grade"
                    : row.terms
                        .map(
                          (t) =>
                            `${t.count} ${t.count === 1 ? "task" : "tasks"} × ${t.stars}`,
                        )
                        .join(" + ")}
                </span>
                <strong className="crew-score-points">
                  {row.points === null ? "Pending" : `${row.points} points`}
                </strong>
              </li>
            ))}
          </ul>
          <h5>3. The total determines your team stars</h5>
          {verified && level.maxStarPoints === 75 ? (
            <p className="crew-score-total">
              {contributions.map((row) => row.points).join(" + ")} ={" "}
              <strong>
                {level.starPoints}/75 points → {level.stars} team{" "}
                {level.stars === 1 ? "star" : "stars"}
              </strong>
            </p>
          ) : (
            <p>
              The final total appears once all 25 tasks and required reviews are
              complete.
            </p>
          )}
          <p>
            1–25 points earns 1 team star, 26–50 earns 2, and 51–75 earns 3.
            Your own XP and trophies come from your individual approved grade.
          </p>
        </section>
      )}
      <p className="crew-results-rule">
        <Sparkles size={16} />{" "}
        {total === 25
          ? "25 tasks × 3 possible points = 75 team points. Each player's overall grade contributes to the tasks they completed; verified retry improvements count. The total selects one of the three bands above."
          : "Team stars use verified task grades."}{" "}
        Retained completed work keeps its recorded verified grade. Each player's
        XP and trophies use their own approved grade.
      </p>
      {data.formerContributors
        ?.filter((p) => p.level === level.number)
        .map((p) => (
          <p className="crew-results-retained" key={p.id}>
            <CheckCircle2 size={15} />
            <strong>{p.name}</strong> · {p.completed} completed{" "}
            {p.completed === 1 ? "task" : "tasks"} retained for your team ·
            Former teammate
          </p>
        ))}
    </section>
  );
}
