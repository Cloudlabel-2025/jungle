"use client";
import { useState, useEffect } from "react";
import Link, { WorkspaceAnchor } from "./WorkspaceLink";
import { ArrowRight, CheckCircle2, Lock, Target } from "lucide-react";
import AcademyLevelReviewPanel from "./AcademyLevelReviewPanel";
import AcademyRewardPanel from "./AcademyRewardPanel";
import RequiredResult from './RequiredResult';
import TeamRepositoryPanel from './TeamRepositoryPanel';
import { academyWorkHref } from "@/lib/academy-workspace.js";
import { academyTaskStatus } from "@/lib/academy-task-status.js";
import { academyAssignmentSummary } from "@/lib/academy-assignment-summary.js";
import { academyPersonalResult } from "@/lib/academy-rewards.js";
import AcademyStars from "./AcademyStars";
import AcademyTeamResults from "./AcademyTeamResults";

export default function AcademyObjectivesHub({
  data,
  user,
  level,
  selected,
  onLevel,
  activeWorkId,
  onWork,
  onHistory,
  busy,
  run,
  onAskRetry,
  error,
  reload,
}) {
  const [tab, setTab] = useState("tasks");
  useEffect(() => {
    setTab("tasks");
  }, [activeWorkId]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") === "team")
      setTab("team");
  }, []);
  const mine = data.works
    .filter((w) => w.level === selected && w.userId === user._id)
    .sort(
      (a, b) =>
        (b.retryAttempt || 0) - (a.retryAttempt || 0) ||
        (a.taskNumber ?? a.taskIndex ?? 0) - (b.taskNumber ?? b.taskIndex ?? 0),
    );
  const work =
    mine.find((w) => w._id === activeWorkId) ||
    mine.find((w) => w.state === "WORKING" && !w.locked) ||
    mine[0];
  const brief = work?.puzzle || work?.brief;
  const activeAttempt = work?.retryAttempt || 0;
  const activeRows = mine.filter(
    (w) => (w.retryAttempt || 0) === activeAttempt,
  );
  const assignmentSummary = academyAssignmentSummary(data, selected);
  const personalResult = academyPersonalResult(
    data.works,
    selected,
    user._id,
    activeAttempt,
  );
  return (
    <section
      className="academy-objectives-hub"
      aria-label="Phase 2 mission objectives"
    >
      <header className="objectives-hub-heading">
        <div>
          <span className="eyebrow">INTO THE WILD / OBJECTIVES</span>
          <h2>Your next mission</h2>
          <p>Choose your task here. Build and test it in Code Lab.</p>
        </div>
        <Target size={32} />
      </header>
      <nav className="objectives-level-strip" aria-label="Phase 2 levels">
        {data.levels.map((l) => (
          <button
            type="button"
            key={l.number}
            aria-pressed={selected === l.number}
            onClick={() => {
              setTab("tasks");
              onLevel(l.number);
            }}
          >
            {l.complete ? (
              <CheckCircle2 size={14} />
            ) : !l.unlocked ? (
              <Lock size={14} />
            ) : null}
            Level {l.number}
          </button>
        ))}
      </nav>
      {selected>=3&&<TeamRepositoryPanel repository={data.teamRepository} team={data.team} compact/>}
      <div className="objectives-level-summary">
        <span className="eyebrow">
          LEVEL {selected} · {level.skills}
        </span>
        <h3>{level.name}</h3>
        <p>{level.mission}</p>
        {assignmentSummary.text && (
          <p className="objectives-assignment-summary">
            {assignmentSummary.text}
          </p>
        )}
        {tab === "tasks" &&
          personalResult.approved &&
          personalResult.stars > 0 && (
            <section
              className="objectives-overall-grade"
              aria-label="Your overall level grade"
            >
              <span>
                Your Level {selected}
                {activeAttempt ? ` · Retry ${activeAttempt}` : ""} overall
                result
              </span>
              <AcademyStars value={personalResult.stars} />
              <strong>
                {personalResult.stars}/3 overall stars across all{" "}
                {activeRows.length} tasks
              </strong>
            </section>
          )}
        {level.complete &&
          !level.pendingValidation &&
          level.maxStarPoints === 75 && (
            <p className="objectives-team-grade">
              Team Level {selected} result:{" "}
              <strong>
                {level.stars}/3 team stars · {level.starPoints}/75 points
              </strong>
              . See Team results &amp; review for the calculation.
            </p>
          )}
        <p>
          {activeRows.filter((w) => w.state === "ACCEPTED").length}/
          {activeRows.length} of your{" "}
          {activeAttempt ? `retry ${activeAttempt}` : ""} tasks completed ·{" "}
          {level.complete
            ? "Level cleared"
            : level.released === false
              ? "Planned module · requirements will be published before it opens"
              : !level.unlocked
                ? "Previous level approval required"
                : "The whole team must finish and receive CC/MC approval before moving on."}
        </p>
      </div>
      {error && (
        <p role="alert" className="callout">
          {error}{" "}
          <button className="btn small" onClick={reload}>
            Refresh status
          </button>
        </p>
      )}
      <nav className="objectives-hub-tabs" aria-label="Mission information">
        {[
          ["tasks", "My tasks"],
          ["team", "Team results & review"],
          ["rewards", "Rewards & retries"],
        ].map(([id, label]) => (
          <button
            type="button"
            key={id}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "tasks" &&
        (mine.length ? (
          <div className="objectives-task-layout">
            <nav
              aria-label="Your assigned tasks"
              className="objectives-task-list"
            >
              {mine.map((w) => (
                <button
                  type="button"
                  key={w._id}
                  aria-current={work?._id === w._id ? "true" : undefined}
                  onClick={() => onWork?.(w._id)}
                >
                  <span>
                    {w.locked ? (
                      <Lock size={15} />
                    ) : w.state === "ACCEPTED" ? (
                      <CheckCircle2 size={15} />
                    ) : (
                      <Target size={15} />
                    )}
                    Task {w.taskNumber ?? (w.taskIndex ?? 0) + 1}
                    {w.retryAttempt ? ` · Retry ${w.retryAttempt}` : ""}
                  </span>
                  <strong>
                    {(w.puzzle || w.brief)?.title?.replace(
                      / · Task \d+$/,
                      "",
                    ) || w.feature}
                  </strong>
                  <small>
                    {w.locked
                      ? "Finish your previous task"
                      : academyTaskStatus(w)}
                  </small>
                </button>
              ))}
            </nav>
            <article className="objectives-task-brief" key={work._id}>
              <span className="eyebrow">
                TASK {work.taskNumber ?? (work.taskIndex ?? 0) + 1} /{" "}
                {work.missionRole || level.skills}
              </span>
              <h3>{brief?.title || work.feature}</h3>
              {work.state === "WORKING" &&
                work.review?.decision === "RETURN" && (
                  <p className="academy-correction-status">
                    CC/MC returned this task for corrections. Your previous
                    submission is saved. Review your code and resubmit when
                    ready.
                    {work.review.reason && (
                      <span>Staff feedback: {work.review.reason}</span>
                    )}
                  </p>
                )}
              {work.ownershipHistory?.length > 0 && (
                <p className="callout">
                  Transferred to you. The original code and completed work are
                  preserved.
                </p>
              )}
              <p>{brief?.goal || work.featureGoal || level.mission}</p>
              {brief?.artifacts && (
                <p>
                  Your editable files:{" "}
                  <code>{(brief.fileAccess?.files||brief.artifacts).join(", ")}</code>. Build the targets below.
                  Your CSS, layout and animations are your choice.
                </p>
              )}
              <h4>Your mission targets</h4>
              <ul>
                {(brief?.fileAccess ? brief.requirements.slice(0,-1) : brief?.requirements || level.criteria || []).map(
                  (text, i) => (
                    <li key={i}>{text}</li>
                  ),
                )}
              </ul>
              {brief?.fileAccess&&<p className="objectives-file-rules">Only your assigned files can be edited. Current-level teammate files are read-only; blurred files are locked. Optional helpers: <code>{brief.fileAccess.prefixes.join(', ')}</code>. Extra tests: <code>{brief.fileAccess.testPrefixes.map(path=>`${path}NAME.test.js`).join(', ')}</code>. Submitted files lock until CC/MC returns them for correction.</p>}
              {brief?.output && (
                <section className="objectives-example">
                  <h4>Example to verify</h4>
                  <RequiredResult output={brief.output}/>
                </section>
              )}
              {work.kind==='BUILD'&&<section className="objectives-example"><h4>How to submit</h4><p>In Code Lab, use What I learnt to add your learning notes (30–4000 characters) and a test result (20–8000 characters). Use Git link for your commit or pull request, then Submit task. Your code saves before sending to CC/MC.{selected>=9?' Add the live application URL too.':''}</p></section>}
              {work.locked ? (
                <p className="callout">
                  <Lock size={15} /> Complete your previous assigned task to
                  open this one.
                </p>
              ) : (
                <Link className="btn primary" href={academyWorkHref(work)}>
                  {work.state === "ACCEPTED" || work.state === "REVIEW"
                    ? "Review in Code Lab"
                    : "Open Code Lab"}
                  <ArrowRight size={16} />
                </Link>
              )}
            </article>
          </div>
        ) : (
          <section className="objectives-task-brief">
            <h3>
              {level.unlocked
                ? "Prepare your level assignments"
                : "A mission further along the trail"}
            </h3>
            <ul>
              {level.criteria.map((text, i) => (
                <li key={i}>{text}</li>
              ))}
            </ul>
            {(work?.evidence?.explanation || work?.evidence?.summary) && (
              <section>
                <h4>Your learning notes</h4>
                <p>{work.evidence.explanation || work.evidence.summary}</p>
              </section>
            )}
            {onHistory && work && (
              <button
                className="lab-tool"
                type="button"
                onClick={() => onHistory(work._id)}
              >
                Saved history
              </button>
            )}
            {selected <= 2 && (
              <p>
                {!data.enrolled ||
                data.curriculumVersion === "fullstack-team-v5"
                  ? "This level contains 25 team tasks, divided among active teammates."
                  : "Complete every task assigned to you. Your saved curriculum is preserved."}
              </p>
            )}
            {level.unlocked ? (
              <button
                className="btn primary"
                disabled={busy}
                onClick={() => run({ action: "ENTER_LEVEL", level: selected })}
              >
                {busy ? "Preparing…" : "Prepare tasks"}
              </button>
            ) : (
              <p>
                {level.released === false
                  ? "This module opens after its detailed requirements and tests are published."
                  : "Complete the previous level and wait for CC/MC approval."}
              </p>
            )}
          </section>
        ))}
      {tab === "team" && (
        <section className="objectives-task-brief">
          <AcademyTeamResults data={data} level={level} userId={user._id} />
          <AcademyLevelReviewPanel
            data={data}
            level={level}
            user={user}
            staff={false}
            busy={busy}
            run={run}
          />
          <p>
            Passing code checks completes the repair. CC or MC reviews your
            tasks and learning explanations, then awards overall stars, XP and
            trophies.
          </p>
          {selected === 10 &&
            data.certificates?.map((c) => (
              <p key={c._id}>
                {c.status === "ISSUED" ? (
                  <WorkspaceAnchor
                    className="btn"
                    href={`/api/academy?view=certificate&id=${encodeURIComponent(c._id)}`}
                  >
                    Download certificate
                  </WorkspaceAnchor>
                ) : (
                  "This certificate has been revoked. Contact CC for review."
                )}
              </p>
            ))}
        </section>
      )}
      {tab === "rewards" && (
        <AcademyRewardPanel
          data={data}
          level={level}
          user={user}
          busy={busy}
          onAskRetry={onAskRetry}
        />
      )}
    </section>
  );
}
