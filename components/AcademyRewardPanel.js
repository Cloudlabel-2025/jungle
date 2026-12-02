"use client";
import { useState } from "react";
import { RotateCcw, Trophy, Zap } from "lucide-react";
import { academyPersonalResult, academyReward } from "@/lib/academy-rewards.js";

export default function AcademyRewardPanel({ data, level, user, busy, run }) {
  const [confirming, setConfirming] = useState(false);
  const initial = academyPersonalResult(data.works, level.number, user._id);
  const account = data.rewards?.find(
    (row) => row.userId === user._id && row.level === level.number,
  );
  const pending = data.works.some(
    (row) =>
      row.userId === user._id &&
      row.level === level.number &&
      row.retryAttempt &&
      row.state !== "ACCEPTED",
  );
  return (
    <section className="academy-reward-panel" aria-label="Level rewards">
      <header>
        <Trophy size={20} aria-hidden="true" />
        <strong>Level {level.number} rewards</strong>
      </header>
      <div className="academy-reward-options">
        {[1, 2, 3].map((stars) => {
          const reward = academyReward(stars, level.number);
          return (
            <span key={stars}>
              <b>{"★".repeat(stars)}</b>
              <span>
                {reward.trophies} trophies · {reward.xp} XP
              </span>
            </span>
          );
        })}
      </div>
      <p>
        Rewards are per player, once all your assigned tasks are accepted. A
        completed retry earns 25% XP and +3 trophies only when you beat your
        best star result. Retrying costs 1 energy. Every three energy spent costs one life; energy refills to 3 while lives remain.
      </p>
      {account && (
        <p className="academy-reward-earned">
          <Zap size={16} />
          {account.creditedXp} XP · {account.creditedTrophies} trophies credited
          {account.bestStars ? ` · Best: ${account.bestStars}/3 stars` : ""}
        </p>
      )}
      {(account?.historical || (!account && initial.complete)) && (
        <small>
          Your previous completion is preserved. New retry rewards are
          available; historical work is not automatically paid again.
        </small>
      )}
      {initial.complete && (
        <button
          type="button"
          className="btn"
          disabled={busy || pending}
          onClick={() => setConfirming(true)}
        >
          <RotateCcw size={16} />
          {pending
            ? "Retry already in progress — continue its tasks below"
            : "Retry level · 1 energy"}
        </button>
      )}
      {confirming && !pending && (
        <div
          className="academy-retry-confirm"
          role="group"
          aria-label="Confirm level retry"
        >
          <p>
            Spend 1 energy to start a separate retry? Your accepted work stays
            saved.
          </p>
          <div className="button-row">
            <button
              className="btn primary"
              disabled={busy}
              onClick={async () => {
                const result = await run({
                  action: "RETRY_LEVEL",
                  level: level.number,
                  version: data.enrollmentVersion,
                });
                if (result) setConfirming(false);
              }}
            >
              <RotateCcw size={16} />
              Start retry · 1 energy
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Keep current result
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
