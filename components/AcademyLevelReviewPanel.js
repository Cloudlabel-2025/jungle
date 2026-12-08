"use client";
import { useState } from "react";
import {
  academyPersonalResult,
  academyReward,
  academyPayoutVersion,
  LEGACY_ACADEMY_REWARD_VERSION,
} from "@/lib/academy-rewards.js";
import AcademyStars from "./AcademyStars";

export default function AcademyLevelReviewPanel({
  data,
  level,
  user,
  staff,
  busy,
  run,
  renderSource,
}) {
  const [reviewing, setReviewing] = useState(data.members[0]?._id);
  const rows = data.works.filter((w) => w.level === level.number);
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
        <p>
          Inspect every task and learning explanation. Award one overall grade
          per player and attempt. Either CC or the assigned MC can approve.
        </p>
      </header>
      <div
        className="academy-review-players"
        role="group"
        aria-label="Choose a player to review"
      >
        {data.members.map((player) => {
          const own = rows.filter(
            (w) => w.userId === player._id && !w.retryAttempt,
          );
          const status =
            own.length &&
            own.every(
              (w) =>
                !w.staffApprovalRequired ||
                w.levelReview?.decision === "ACCEPT",
            )
              ? "Approved"
              : own.length && own.every((w) => w.state === "ACCEPTED")
                ? "Ready for review"
                : "In progress";
          return (
            <button
              type="button"
              className="lab-tool"
              key={player._id}
              aria-pressed={
                player._id ===
                (data.members.some((p) => p._id === reviewing)
                  ? reviewing
                  : data.members[0]?._id)
              }
              onClick={() => setReviewing(player._id)}
            >
              {player.name}
              <small>{status}</small>
            </button>
          );
        })}
      </div>
      {data.members
        .filter(
          (p) =>
            p._id ===
            (data.members.some((member) => member._id === reviewing)
              ? reviewing
              : data.members[0]?._id),
        )
        .flatMap((player) => {
          const own = rows.filter(
            (w) => w.userId === player._id && w.staffApprovalRequired,
          );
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
  works,
  attempt,
  level,
  account,
  version,
  busy,
  run,
  renderSource,
}) {
  const [selected, setSelected] = useState(works[0]?._id),
    [checked, setChecked] = useState([]),
    [inspected, setInspected] = useState([]),
    [stars, setStars] = useState(0),
    [reason, setReason] = useState("");
  const work = works.find((w) => w._id === selected) || works[0];
  const complete = works.every((w) => w.state === "ACCEPTED");
  const approved =
    complete && works.every((w) => w.levelReview?.decision === "ACCEPT");
  const payoutVersion = academyPayoutVersion(account);
  const paid = Boolean(account?.paidAttempts?.includes(attempt));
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
          {approved
            ? `${works[0].levelReview.stars}/3 stars · Approved`
            : complete
              ? "Ready for overall review"
              : `${works.filter((w) => w.state === "ACCEPTED").length}/${works.length} tasks accepted`}
        </span>
      </header>
      {approved ? (
        <p>Feedback: {works[0].levelReview.reason}</p>
      ) : (
        <>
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
                onClick={() => setSelected(w._id)}
              >
                Task {w.taskNumber ?? w.taskIndex + 1} ·{" "}
                {checked.includes(w._id)
                  ? "Reviewed"
                  : w.state.replaceAll("_", " ")}
              </button>
            ))}
          </div>
          <section className="academy-review-evidence" key={work._id}>
            <h5>
              What {player.name} learnt · Task{" "}
              {work.taskNumber ?? work.taskIndex + 1}
            </h5>
            <p className="academy-learning-explanation">
              {work.evidence?.explanation ||
                work.evidence?.summary ||
                "No learning explanation submitted yet."}
            </p>
            {work.evidence?.testEvidence && (
              <p>Test evidence: {work.evidence.testEvidence}</p>
            )}
            <p>
              Code checks:{" "}
              {work.result?.passed
                ? "Passed"
                : work.state === "ACCEPTED"
                  ? "Accepted task evidence"
                  : "Not yet passed / not submitted"}
            </p>
            {renderSource(work, () =>
              setInspected((old) =>
                old.includes(work._id) ? old : [...old, work._id],
              ),
            )}
            <label className="academy-review-confirm">
              <input
                type="checkbox"
                checked={checked.includes(work._id)}
                disabled={
                  busy ||
                  work.state !== "ACCEPTED" ||
                  !inspected.includes(work._id)
                }
                onChange={(e) =>
                  setChecked((old) =>
                    e.target.checked
                      ? [...old, work._id]
                      : old.filter((id) => id !== work._id),
                  )
                }
              />
              I reviewed this task’s saved code and learning explanation.
            </label>
          </section>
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
            (paid ? (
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
                : " Previously issued rewards are preserved."}
            </p>
          )}
          <label>
            Feedback for {player.name}
            <textarea
              minLength={10}
              maxLength={4000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain the grade or the corrections needed…"
            />
          </label>
          <div className="button-row">
            <button
              className="btn primary"
              type="button"
              disabled={
                busy ||
                !complete ||
                checked.length !== works.length ||
                !stars ||
                reason.trim().length < 10
              }
              onClick={() => submit("ACCEPT")}
            >
              Approve level & award stars
            </button>
            <button
              className="btn"
              type="button"
              disabled={
                busy || reason.trim().length < 10 || work.state === "WORKING"
              }
              onClick={() => submit("RETURN")}
            >
              Return selected task
            </button>
          </div>
        </>
      )}
    </article>
  );
}
