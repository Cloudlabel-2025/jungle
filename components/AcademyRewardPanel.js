"use client";
import { RotateCcw, Trophy, Zap } from "lucide-react";
import {
  academyPersonalResult,
  academyReward,
  academyPayoutVersion,
  LEGACY_ACADEMY_REWARD_VERSION,
  ACADEMY_REWARD_VERSION,
} from "@/lib/academy-rewards.js";
import AcademyStars from "./AcademyStars";

export default function AcademyRewardPanel({
  data,
  level,
  user,
  busy,
  onAskRetry,
}) {
  const initial = academyPersonalResult(data.works, level.number, user._id);
  const account = data.rewards?.find(
    (row) => row.userId === user._id && row.level === level.number,
  );
  const pendingWorks = data.works.filter(
    (row) =>
      row.userId === user._id &&
      row.level === level.number &&
      row.retryAttempt &&
      (row.state !== "ACCEPTED" ||
        (row.staffApprovalRequired && row.levelReview?.decision !== "ACCEPT")),
  );
  const version = academyPayoutVersion(account, initial.approved);
  const upgrading =
    version === LEGACY_ACADEMY_REWARD_VERSION && account && !account.historical;
  const pending = pendingWorks.length > 0;
  const activeAttempt = Math.max(0, ...pendingWorks.map((w) => w.retryAttempt));
  return (
    <section className="academy-reward-panel" aria-label="Level rewards">
      <header>
        <Trophy size={20} aria-hidden="true" />
        <strong>Level {level.number} rewards</strong>
      </header>
      <div className="academy-reward-options">
        {[1, 2, 3].map((stars) => {
          const reward = academyReward(
            stars,
            level.number,
            false,
            0,
            upgrading ? ACADEMY_REWARD_VERSION : version,
          );
          const retry = academyReward(
            stars,
            level.number,
            true,
            account?.bestStars ?? initial.stars,
            version,
          );
          return (
            <div
              key={stars}
              className={`academy-star-reward tier-${stars}${account?.bestStars === stars ? " is-personal-best" : ""}`}
            >
              <AcademyStars value={stars} />
              <strong>
                {["", "Essentials", "Solid work", "Outstanding"][stars]}
              </strong>
              <span className="academy-star-payout">
                <small>First completion</small>
                <b>{reward.xp} XP</b>
                <span>
                  <Trophy size={13} aria-hidden="true" /> {reward.trophies}{" "}
                  trophies
                </span>
              </span>
              <span className="academy-star-retry">
                <RotateCcw size={13} aria-hidden="true" />
                <span>
                  Retry: {retry.xp} XP · {retry.trophies ? "+3" : "0"} trophies
                </span>
              </span>
              {account?.bestStars === stars && (
                <small className="academy-star-best">Your best grade</small>
              )}
            </div>
          );
        })}
      </div>
      {version === LEGACY_ACADEMY_REWARD_VERSION ? (
        <p>
          {upgrading
            ? "Rewards from the earlier schedule are already credited. Staff approval settles the remaining increase to the new schedule. Retry previews use the earlier baseline until that upgrade is settled."
            : "This level was already rewarded under the earlier schedule. Its retry payouts keep that original schedule."}
        </p>
      ) : (
        <p>
          Phase 2 rewards reflect longer level work. Payouts increase with the
          level and your approved star grade.
        </p>
      )}
      <p>
        Rewards are per player, after CC/MC reviews your tasks and learning
        explanations and awards overall stars. An approved retry earns 25% of
        normal XP (rounded down). It earns +3 trophies only when you beat your
        previous best star result; otherwise it earns 0 trophies. Retrying costs
        1 energy. Every three energy spent costs one life; energy refills to 3
        while lives remain.
      </p>
      {account && (
        <p className="academy-reward-earned">
          <Zap size={16} />
          {account.creditedXp} XP · {account.creditedTrophies} trophies credited
          {!!account.bestStars && <AcademyStars value={account.bestStars} />}
        </p>
      )}
      {(account?.historical ||
        (!account &&
          initial.approved &&
          !data.works.some(
            (w) => w.level === level.number && w.staffApprovalRequired,
          ))) && (
        <small>
          Your previous completion is preserved. New retry rewards are
          available; historical work is not automatically paid again.
        </small>
      )}
      {initial.approved && !pending && (
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => onAskRetry?.({ mode: "start", level: level.number })}
        >
          <RotateCcw size={16} />
          Retry level · 1 energy
        </button>
      )}
      {pending && (
        <div
          className="academy-active-retry"
          role="group"
          aria-label="Active retry"
        >
          <p>
            Retry {activeAttempt} is in progress or awaiting staff approval.
            Continue its tasks, or ask your avatar to quit this retry.
          </p>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() =>
              onAskRetry?.({
                mode: "quit",
                level: level.number,
                attempt: activeAttempt,
              })
            }
          >
            Quit current retry
          </button>
        </div>
      )}
      {!!account?.cancelledAttempts?.length && (
        <small>
          You quit {account.cancelledAttempts.length}{" "}
          {account.cancelledAttempts.length === 1 ? "retry" : "retries"}. Your
          accepted result is preserved. Starting another retry costs 1 energy.
        </small>
      )}
    </section>
  );
}
