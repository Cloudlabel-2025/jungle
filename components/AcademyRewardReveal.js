"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Trophy, Sparkles, Zap } from "lucide-react";
import { collegeStorageKey } from "@/lib/college-fetch.js";
import { gameAudio } from "@/lib/game-audio.js";

export default function AcademyRewardReveal({ receipt, playerId }) {
  const [stage, setStage] = useState("offer"),
    [count, setCount] = useState({
      xp: receipt.xp,
      trophies: receipt.trophies,
    }),
    [flight, setFlight] = useState(null);
  const surface = useRef(null),
    frame = useRef(0),
    started = useRef(false);
  const storageKey = collegeStorageKey(
    `academy-reward-reveal:v1:${playerId}:${receipt.id}`,
  );
  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey) === "shown") {
        setStage("complete");
        setCount({ xp: receipt.xp, trophies: receipt.trophies });
        started.current = true;
      }
    } catch {}
    return () => cancelAnimationFrame(frame.current);
  }, [storageKey, receipt.xp, receipt.trophies]);
  function reveal() {
    if (started.current) return;
    started.current = true;
    try {
      localStorage.setItem(storageKey, "shown");
    } catch {}
    window.dispatchEvent(
      new CustomEvent("codewild:avatar-reward", {
        detail: { userId: playerId, receiptId: receipt.id },
      }),
    );
    void gameAudio.unlock().then((ok) => {
      if (ok) gameAudio.cue("reward");
    });
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setCount({ xp: receipt.xp, trophies: receipt.trophies });
      setStage("complete");
      return;
    }
    const origin = surface.current.getBoundingClientRect();
    const target = (selector) => {
      const element = [...document.querySelectorAll(selector)].find((node) => {
        const r = node.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.bottom > 0 &&
          r.top < window.innerHeight &&
          r.right > 0 &&
          r.left < window.innerWidth
        );
      });
      return element?.getBoundingClientRect();
    };
    const xp = target(".player-xp-bar,.stat-xp-track"),
      trophies = target(".stat-trophies,.player-honours");
    setFlight({
      x: origin.left + origin.width / 2,
      y: origin.top + 40,
      xp: {
        x: xp ? xp.left + xp.width / 2 : window.innerWidth - 110,
        y: xp ? xp.top + xp.height / 2 : 85,
      },
      trophies: {
        x: trophies
          ? trophies.left + trophies.width / 2
          : window.innerWidth - 60,
        y: trophies ? trophies.top + trophies.height / 2 : 85,
      },
    });
    setStage("counting");
    setCount({ xp: 0, trophies: 0 });
    let began;
    const tick = (time) => {
      began ??= time;
      const progress = Math.min(1, (time - began) / 1800),
        eased = 1 - Math.pow(1 - progress, 3);
      setCount({
        xp: Math.round(receipt.xp * eased),
        trophies: Math.round(receipt.trophies * eased),
      });
      if (progress < 1) frame.current = requestAnimationFrame(tick);
      else {
        setStage("complete");
        setFlight(null);
      }
    };
    frame.current = requestAnimationFrame(tick);
  }
  const legacy = receipt.rewardVersion === "academy-rewards-v1";
  return (
    <section
      ref={surface}
      className={`academy-reward-reveal is-${stage}`}
      aria-label={`Level ${receipt.level} reward receipt`}
    >
      <header>
        <Sparkles size={17} />
        <strong>
          {receipt.attempt
            ? `Retry ${receipt.attempt}`
            : `Level ${receipt.level}`}{" "}
          {receipt.adjustment ? "reward upgrade" : "rewards"}
        </strong>
        <span>Credited</span>
      </header>
      <div className="academy-reward-totals">
        <div
          className="academy-reward-xp"
          aria-label={`${receipt.xp} XP earned`}
        >
          <Zap aria-hidden="true" />
          <strong aria-hidden="true">+{count.xp.toLocaleString()}</strong>
          <span>XP</span>
        </div>
        <div
          className="academy-reward-trophies"
          aria-label={`${receipt.trophies} trophies earned`}
        >
          <Trophy aria-hidden="true" />
          <strong aria-hidden="true">+{count.trophies.toLocaleString()}</strong>
          <span>Trophies</span>
        </div>
      </div>
      <p role="status">
        {stage === "offer"
          ? "Your avatar has your earned rewards ready!"
          : stage === "counting"
            ? "Here come your rewards!"
            : "Your rewards are safely in your account."}
      </p>
      {stage === "offer" && (
        <button
          type="button"
          className="academy-reveal-rewards"
          onClick={reveal}
        >
          <Sparkles size={16} />
          Reveal my rewards
        </button>
      )}
      <small>
        {receipt.adjustment
          ? "Additional rewards from the increased schedule · already credited"
          : legacy
            ? "Earlier reward schedule · already credited"
            : "Earned through CC/MC approval · already credited"}
      </small>
      {flight &&
        createPortal(
          <div className="academy-reward-flight" aria-hidden="true">
            {Array.from({ length: 16 }, (_, i) => {
              const type =
                  receipt.xp === 0
                    ? "trophies"
                    : receipt.trophies === 0
                      ? "xp"
                      : i % 2
                        ? "xp"
                        : "trophies",
                dest = flight[type];
              return (
                <i
                  key={i}
                  className={type}
                  style={{
                    left: flight.x,
                    top: flight.y,
                    "--reward-dx": `${dest.x - flight.x}px`,
                    "--reward-dy": `${dest.y - flight.y}px`,
                    "--reward-delay": `${i * 45}ms`,
                  }}
                >
                  {type === "xp" ? "XP" : <Trophy size={18} />}
                </i>
              );
            })}
          </div>,
          document.body,
        )}
    </section>
  );
}
