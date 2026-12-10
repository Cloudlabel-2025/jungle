"use client";
import { useRef, useState } from "react";
import {
  academyPersonalResult,
  academyReward,
  academyPayoutVersion,
  LEGACY_ACADEMY_REWARD_VERSION,
  academyRewardUpgrade,
} from "@/lib/academy-rewards.js";
import AcademyStars from "./AcademyStars";
import { academyLearningNote as learningNote } from "@/lib/academy-learning-note.js";
import { academyTaskStatus } from "@/lib/academy-task-status.js";

export default function AcademyLevelReviewPanel({
  data,
  level,
  user,
  staff,
  busy,
  run,
  renderSource,
  initialPlayerId,
}) {
  const [reviewing, setReviewing] = useState(
    initialPlayerId || data.members[0]?._id,
  );
  const rows = data.works.filter((w) => w.level === level.number);
  const reviewPlayers = [
    ...data.members,
    ...(staff
      ? (data.formerContributors || [])
          .filter(
            (p) =>
              p.level === level.number &&
              !data.members.some((member) => member._id === p.id),
          )
          .map((p) => ({ _id: p.id, name: p.name, former: true }))
      : []),
  ];
  if (!staff) {
    const personal = rows.filter((w) => w.userId === user._id);
    const basePending = personal.some(
      (w) =>
        !w.retryAttempt &&
        w.staffApprovalRequired &&
        w.levelReview?.decision !== "ACCEPT",
    );
    const attempt = basePending
      ? 0
      : Math.max(
          0,
          ...personal
            .filter((w) => w.retryAttempt && w.staffApprovalRequired)
            .map((w) => w.retryAttempt),
        );
    const own = personal.filter((w) => (w.retryAttempt || 0) === attempt);
    if (!own.some((w) => w.staffApprovalRequired)) return null;
    const result = academyPersonalResult(own, level.number, user._id, attempt);
    const review = own.find((w) => w.levelReview)?.levelReview;
    const pending = data.members.filter((p) => {
      const tasks = rows.filter((w) => w.userId === p._id && !w.retryAttempt);
      return tasks.some(
        (w) => w.staffApprovalRequired && w.levelReview?.decision !== "ACCEPT",
      );
    });
    return (
      <section className="academy-level-approval" role="status">
        {result.approved && <AcademyStars value={result.stars} />}
        <strong>
          {attempt ? `Retry ${attempt} · ` : ""}
          {result.approved
            ? `${result.stars}/3 stars · CC/MC approved`
            : result.complete
              ? "Awaiting CC/MC approval"
              : "Complete your tasks, then wait for CC/MC review"}
        </strong>
        <p>
          {result.approved
            ? "Your individual stars determine your XP and trophies. The next level opens once the entire team is approved."
            : "Your tasks and what you learnt will be reviewed together. Automated checks do not award overall stars or release level rewards."}
        </p>
        {review?.reason && <p>Staff feedback: {review.reason}</p>}
        {!!pending.length && (
          <small>
            Approval pending: {pending.map((p) => p.name).join(", ")}
          </small>
        )}
      </section>
    );
  }
  return (
    <section
      className="academy-level-reviews"
      aria-label={`Level ${level.number} staff approvals`}
    >
      <header>
        <h3>Review individual performance</h3>
        <p>Read what they learnt, verify their work, then award stars.</p>
      </header>
      <div
        className="academy-review-players"
        role="group"
        aria-label="Choose a player to review"
      >
        {reviewPlayers.map((player) => {
          const own = rows.filter(
            (w) => w.userId === player._id && !w.retryAttempt,
          );
          const status = player.former
            ? "Retained completed contribution"
            : own.length &&
                own.every(
                  (w) =>
                    !w.staffApprovalRequired ||
                    w.levelReview?.decision === "ACCEPT",
                )
              ? "Approved"
              : own.length && own.every((w) => w.state === "ACCEPTED")
                ? "Ready for review"
                : "In progress";
          const accepted = own.filter((w) => w.state === "ACCEPTED").length;
          return (
            <button
              type="button"
              className="lab-tool"
              key={player._id}
              aria-pressed={
                player._id ===
                (reviewPlayers.some((p) => p._id === reviewing)
                  ? reviewing
                  : reviewPlayers[0]?._id)
              }
              onClick={() => setReviewing(player._id)}
            >
              {player.name}
              {player.former ? " · Former teammate" : ""}
              <small>
                {accepted}/{own.length} tasks · {status}
              </small>
            </button>
          );
        })}
      </div>
      {reviewPlayers
        .filter(
          (p) =>
            p._id ===
            (reviewPlayers.some((member) => member._id === reviewing)
              ? reviewing
              : reviewPlayers[0]?._id),
        )
        .flatMap((player) => {
          const own = rows.filter((w) => w.userId === player._id);
          return [...new Set(own.map((w) => w.retryAttempt || 0))].map(
            (attempt) => (
              <PlayerReview
                key={`${player._id}:${attempt}:${own
                  .filter((w) => (w.retryAttempt || 0) === attempt)
                  .map((w) => `${w._id}:${w.version || 0}`)
                  .join(",")}`}
                player={player}
                attempt={attempt}
                works={own.filter((w) => (w.retryAttempt || 0) === attempt)}
                level={level}
                account={data.rewards?.find(
                  (row) =>
                    row.userId === player._id && row.level === level.number,
                )}
                version={data.enrollmentVersion}
                busy={busy}
                run={run}
                renderSource={renderSource}
              />
            ),
          );
        })}
      {!rows.some((w) => w.staffApprovalRequired) && (
        <p>
          Previously completed levels are preserved. No new approval is required
          here.
        </p>
      )}
    </section>
  );
}

function PlayerReview({
  player,
  works: assignedWorks,
  attempt,
  level,
  account,
  version,
  busy,
  run,
  renderSource,
}) {
  // Transferred tasks retain their curriculum slot. Review the player's visible
  // task sequence rather than the server's original slot ordering.
  const works = [...assignedWorks].sort((a, b) =>
    (a.taskNumber ?? (a.taskIndex ?? 0) + 1) -
      (b.taskNumber ?? (b.taskIndex ?? 0) + 1) ||
    (a.slot ?? 0) - (b.slot ?? 0) || a._id.localeCompare(b._id),
  );
  const [selected, setSelected] = useState(works[0]?._id),
    [checked, setChecked] = useState([]),
    [inspected, setInspected] = useState([]),
    [stars, setStars] = useState(0),
    [reason, setReason] = useState(""),
    [returning, setReturning] = useState(false),
    [reviewNotice, setReviewNotice] = useState(""),
    [submitting, setSubmitting] = useState(false);
  const work = works.find((w) => w._id === selected) || works[0];
  const understandingRef = useRef(null);
  function readUnderstanding() {
    understandingRef.current?.scrollIntoView({
      block: "start",
      behavior: "smooth",
    });
    understandingRef.current?.focus({ preventScroll: true });
  }
  function selectTask(id) {
    setReturning(false);
    setSelected(id);
    requestAnimationFrame(readUnderstanding);
  }
  const complete = works.every((w) => w.state === "ACCEPTED");
  const notesReady = works.every((w) => learningNote(w).trim().length >= 30);
  const needsApproval = works.some((w) => w.staffApprovalRequired);
  const readOnly = player.former || !needsApproval;
  const approved =
    complete && works.every((w) => w.levelReview?.decision === "ACCEPT");
  const approvalIssue = !complete
    ? "Every assigned task must be completed before level approval. Review the task statuses above."
    : !notesReady
      ? "Every task needs the player's submitted learning explanation before approval."
      : checked.length !== works.length
        ? `Mark all ${works.length} tasks reviewed (${works.length - checked.length} remaining).`
        : !stars
          ? "Choose 1, 2 or 3 overall stars before approving."
          : "";
  function markReviewed() {
    if (work.state !== "ACCEPTED") {
      setReviewNotice(
        `Task ${work.taskNumber ?? work.taskIndex + 1} is ${academyTaskStatus(work).toLowerCase()}. It must be completed before you can mark it reviewed.`,
      );
      return;
    }
    setReviewNotice("");
    setChecked((old) =>
      old.includes(work._id)
        ? old.filter((id) => id !== work._id)
        : [...old, work._id],
    );
  }
  async function approveLevel() {
    if (submitting) return;
    if (busy || approvalIssue) {
      setReviewNotice(
        busy
          ? "Learning progress is refreshing. Please try again when the refresh finishes."
          : approvalIssue,
      );
      return;
    }
    setReviewNotice("");
    setSubmitting(true);
    try {
      return await submit("ACCEPT");
    } finally {
      setSubmitting(false);
    }
  }
  const payoutVersion = academyPayoutVersion(account);
  const paid = Boolean(account?.paidAttempts?.includes(attempt));
  const upgrading =
    paid &&
    !attempt &&
    !account?.historical &&
    payoutVersion === LEGACY_ACADEMY_REWARD_VERSION;
  const upgrade = upgrading
    ? academyRewardUpgrade(
        account,
        stars,
        account.paidAttempts.length === 1
          ? { xp: account.creditedXp, trophies: account.creditedTrophies }
          : null,
      )
    : null;
  const reward = academyReward(
    stars,
    level.number,
    attempt > 0,
    account?.bestStars || 0,
    payoutVersion,
  );
  async function submit(decision) {
    await run({
      action: "REVIEW_LEVEL",
      level: level.number,
      userId: player._id,
      attempt,
      version,
      decision,
      stars,
      reason,
      checks: checked,
      workVersions: Object.fromEntries(
        works.map((w) => [w._id, w.version || 0]),
      ),
      ...(decision === "RETURN" ? { workIds: [work._id] } : {}),
    });
  }
  return (
    <article className="academy-player-review">
      <header>
        <h4>
          {player.name} {attempt ? `· Retry ${attempt}` : ""}
        </h4>
        <span>
          {readOnly
            ? complete
              ? "Completed · saved work"
              : "Saved work"
            : approved
              ? `${works[0].levelReview.stars}/3 stars · Approved`
              : complete
                ? "Ready for overall review"
                : `${works.filter((w) => w.state === "ACCEPTED").length}/${works.length} tasks accepted`}
        </span>
      </header>
      {player.former && (
        <p className="academy-review-help">
          This completed contribution is retained and counts toward the team's
          level. The former teammate does not need another approval or a new
          assignment.
        </p>
      )}
      <div className="academy-review-workspace">
        <div
          className="academy-review-task-buttons"
          role="group"
          aria-label={`${player.name}'s tasks`}
        >
          {works.map((w) => (
            <button
              type="button"
              key={w._id}
              className="lab-tool"
              aria-pressed={w._id === work._id}
              onClick={() => selectTask(w._id)}
            >
              <strong>Task {w.taskNumber ?? w.taskIndex + 1}</strong>
              <span>
                {checked.includes(w._id) ? "Reviewed" : academyTaskStatus(w)}
              </span>
            </button>
          ))}
        </div>
        <section
          className="academy-review-evidence"
          key={work._id}
          ref={understandingRef}
          tabIndex={-1}
          aria-label="Player's submitted understanding"
        >
          <span className="academy-learning-label">CODE UNDERSTANDING</span>
          <h5>
            What {player.name} learnt · Task{" "}
            {work.taskNumber ?? work.taskIndex + 1}
          </h5>
          {(work.puzzle?.title || work.feature) && (
            <p className="academy-review-task-title">
              {work.puzzle?.title || work.feature}
            </p>
          )}
          <p
            className="academy-learning-explanation"
            aria-label="Submitted explanation"
          >
            {learningNote(work) ||
              "No saved code explanation for this task. Inspect the saved source below to review the work."}
          </p>
          <p className="academy-review-check-status">
            Code checks:{" "}
            {work.result?.passed
              ? "Passed"
              : work.state === "ACCEPTED"
                ? "Accepted task evidence"
                : "Not yet passed / not submitted"}
          </p>
          {work.kind==='BUILD'&&work.evidence?.repositoryUrl&&<div className="academy-git-evidence"><a href={work.evidence.repositoryUrl} target="_blank" rel="noopener noreferrer">Submitted team repository</a>{work.evidence.contributionUrl?<a href={work.evidence.contributionUrl} target="_blank" rel="noopener noreferrer">Player's commit / pull request</a>:<span>Earlier submission · no separate Git contribution link recorded</span>}</div>}
          {work.state === "WORKING" && work.review?.decision === "RETURN" && (
            <p className="academy-correction-status">
              Returned for corrections by CC/MC. The earlier submission is
              retained; the player must resubmit after making corrections.
              {work.review.reason && (
                <span> Staff feedback: {work.review.reason}</span>
              )}
            </p>
          )}
          {renderSource(work, () =>
            setInspected((old) =>
              old.includes(work._id) ? old : [...old, work._id],
            ),
          )}
          {!readOnly && work.state === "REVIEW" && (
            <SubmittedTaskReview
              key={`${work._id}:${work.version}`}
              work={work}
              level={level}
              inspected={inspected.includes(work._id)}
              busy={busy}
              run={run}
            />
          )}
          {!approved && !readOnly && (
            <div className="academy-review-verification">
              <button
                type="button"
                className="lab-tool academy-mark-reviewed"
                aria-pressed={checked.includes(work._id)}
                onClick={markReviewed}
              >
                {checked.includes(work._id)
                  ? "✓ Task reviewed"
                  : "Mark task reviewed"}
              </button>
              <small>
                {work.state === "ACCEPTED"
                  ? "Confirm you reviewed the saved code and submitted explanation."
                  : "This task must be completed before you can mark it reviewed."}
              </small>
            </div>
          )}
        </section>
      </div>
      {readOnly ? (
        <p className="academy-review-help">
          Saved code and learning notes remain available. No new approval is
          needed.
        </p>
      ) : approved ? (
        <div className="academy-review-approved">
          <p>
            {works[0].levelReview.reason
              ? `Feedback: ${works[0].levelReview.reason}`
              : "Level approved. No written feedback added."}
          </p>
          {upgrading && (
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() =>
                run({
                  action: "SETTLE_REWARD_INCREASE",
                  userId: player._id,
                  level: level.number,
                  workVersions: Object.fromEntries(
                    works.map((w) => [w._id, w.version || 0]),
                  ),
                })
              }
            >
              Apply reward increase
            </button>
          )}
        </div>
      ) : (
        <div className="academy-review-grading">
          <div className="academy-review-understanding-link">
            <button
              type="button"
              className="lab-tool"
              onClick={readUnderstanding}
            >
              Read {player.name}'s understanding
            </button>
            <span>
              {checked.length}/{works.length} tasks reviewed
            </span>
          </div>
          <fieldset className="academy-star-grade">
            <legend>Overall individual stars</legend>
            <div className="button-row">
              {[1, 2, 3].map((n) => (
                <button
                  type="button"
                  key={n}
                  className="btn"
                  aria-pressed={stars === n}
                  disabled={busy}
                  onClick={() => setStars(n)}
                >
                  <AcademyStars value={n} />
                  <span>
                    {n} {n === 1 ? "star" : "stars"}
                  </span>
                </button>
              ))}
            </div>
            <small>
              1: meets essentials · 2: clear, tested work · 3: thorough work and
              understanding
            </small>
          </fieldset>
          {stars > 0 &&
            (upgrading ? (
              <p>
                {upgrade
                  ? `Additional credit after approval: ${upgrade.xp} XP · ${upgrade.trophies} trophies. This brings the original level reward to ${upgrade.target.xp} XP · ${upgrade.target.trophies} trophies.`
                  : "Approval credits any remaining increase after checking the original payment. Previously earned rewards are preserved."}
              </p>
            ) : paid ? (
              <p>
                Rewards for this attempt were already credited. Approval updates
                the review without issuing a second payout.
              </p>
            ) : (
              <p>
                {reward.xp} XP · {reward.trophies} trophies
                {attempt ? " (retry improvement bonus)" : ""} after approval.
                Previously issued rewards are not paid twice.
              </p>
            ))}
          {payoutVersion === LEGACY_ACADEMY_REWARD_VERSION && (
            <p>
              This player’s first completion used the earlier reward schedule.
              {attempt
                ? " This retry uses the same baseline."
                : " The increased schedule is settled once on staff approval, keeping the earlier payment."}
            </p>
          )}
          <label>
            Feedback for {player.name} (optional)
            <textarea
              maxLength={4000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Add feedback if helpful…"
            />
          </label>
          <div className="button-row">
            <button
              className="btn primary"
              type="button"
              disabled={submitting}
              onClick={approveLevel}
            >
              {submitting ? "Saving review…" : "Approve level & award stars"}
            </button>
            <button
              className="lab-tool academy-request-corrections"
              type="button"
              disabled={busy || work.state === "WORKING"}
              onClick={() => setReturning(true)}
            >
              Request corrections
            </button>
          </div>
          {reviewNotice && (
            <p className="academy-review-notice" role="alert">
              {reviewNotice}
            </p>
          )}
          {returning && (
            <ReturnConfirmation
              task={work.taskNumber ?? work.taskIndex + 1}
              player={player.name}
              busy={busy}
              onCancel={() => setReturning(false)}
              onConfirm={() => submit("RETURN")}
            />
          )}
          <p className="academy-review-help">
            {!complete
              ? `${works.filter((w) => w.state === "ACCEPTED").length}/${works.length} tasks completed. The remaining tasks must be completed before level approval.`
              : !notesReady
                ? "Each task needs a saved learning explanation of at least 30 characters before approval."
                : checked.length !== works.length
                  ? `Mark all ${works.length} tasks reviewed (${works.length - checked.length} remaining).`
                  : !stars
                    ? "Choose 1, 2 or 3 stars to approve. Feedback is optional."
                    : "Ready to approve. Feedback is optional."}
            {work.state === "WORKING" &&
              " The selected task is already with the player, so it cannot be returned again."}
          </p>
        </div>
      )}
    </article>
  );
}

function SubmittedTaskReview({ work, level, inspected, busy, run }) {
  const [verified, setVerified] = useState([]),
    [feedback, setFeedback] = useState(""),
    [returning, setReturning] = useState(false);
  const requirements = work.brief?.requirements || level.criteria || [];
  const review = (decision) =>
    run({
      action: "REVIEW",
      workId: work._id,
      version: work.version,
      decision,
      checks: requirements.map((_, i) => verified.includes(i)),
      reason: feedback,
    });
  return (
    <section
      className="academy-submitted-task-review"
      aria-label="Verify submitted task"
    >
      <h5>Verify this task</h5>
      {requirements.map((requirement, i) => (
        <label className="academy-review-confirm" key={i}>
          <input
            type="checkbox"
            disabled={busy || !inspected}
            checked={verified.includes(i)}
            onChange={(e) =>
              setVerified((old) =>
                e.target.checked ? [...old, i] : old.filter((n) => n !== i),
              )
            }
          />
          {requirement}
        </label>
      ))}
      <label>
        Task feedback (optional)
        <textarea
          maxLength={4000}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="What is correct or needs improving?"
        />
      </label>
      <div className="button-row">
        <button
          type="button"
          className="btn primary"
          disabled={
            busy || !inspected || verified.length !== requirements.length
          }
          onClick={() => review("ACCEPT")}
        >
          Accept task
        </button>
        <button
          type="button"
          className="lab-tool academy-request-corrections"
          disabled={busy}
          onClick={() => setReturning(true)}
        >
          Request corrections
        </button>
      </div>
      {returning && (
        <ReturnConfirmation
          task={work.taskNumber ?? work.taskIndex + 1}
          busy={busy}
          onCancel={() => setReturning(false)}
          onConfirm={() => review("RETURN")}
        />
      )}
    </section>
  );
}

function ReturnConfirmation({ task, player, busy, onConfirm, onCancel }) {
  return (
    <section
      className="academy-return-confirmation"
      role="group"
      aria-label="Confirm correction request"
    >
      <strong>Send Task {task} back for corrections?</strong>
      <p>
        This reopens the task for {player || "the player"}. Level approval will
        wait until they resubmit. It does not approve their work.
      </p>
      <div className="button-row">
        <button
          type="button"
          className="lab-tool"
          disabled={busy}
          onClick={onCancel}
        >
          Keep submission
        </button>
        <button
          type="button"
          className="lab-tool academy-request-corrections"
          disabled={busy}
          onClick={onConfirm}
        >
          Confirm return task
        </button>
      </div>
    </section>
  );
}
