"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BadgeCheck, Trophy, Flag, X, Sparkles } from "lucide-react";
import AvatarPortrait from "./AvatarPortrait";
import { avatarFor } from "@/lib/avatar.js";

export default function AcademyCompletionCelebration({
  actor,
  title,
  text,
  kind = "task",
  actions,
  children,
  onClose,
  label,
}) {
  const [pose, setPose] = useState("determined"),
    [jump, setJump] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setPose("celebrate");
      return;
    }
    const timer = setTimeout(() => setPose("celebrate"), 180);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const celebrate = (event) => {
      if (event.detail?.userId === actor?._id) {
        setPose("celebrate");
        setJump((n) => n + 1);
      }
    };
    window.addEventListener("codewild:avatar-reward", celebrate);
    return () =>
      window.removeEventListener("codewild:avatar-reward", celebrate);
  }, [actor?._id]);
  if (typeof document === "undefined") return null;
  const Medal =
    kind === "cleared"
      ? Trophy
      : ["team", "transition"].includes(kind)
        ? Flag
        : BadgeCheck;
  const subtitle =
    kind === "task"
      ? "Repair accepted. Another step forward!"
      : kind === "personal"
        ? "Your part of the adventure is complete"
        : kind === "team"
          ? "Every teammate. Every required task."
          : kind === "transition"
            ? "A new adventure, together"
            : kind === "cleared"
              ? "Together, you made it through"
              : "Your hard work has been recognised";
  return createPortal(
    <>
      <div className={`academy-victory-particles ${kind}`} aria-hidden="true">
        {Array.from(
          { length: ["cleared", "transition"].includes(kind) ? 76 : 58 },
          (_, i) => (
            <i
              key={i}
              style={{
                "--piece-left": `${(i * 37) % 100}%`,
                "--piece-delay": `${(i % 9) * 55}ms`,
                "--piece-drift": `${(i % 2 ? 1 : -1) * (40 + ((i * 23) % 190))}px`,
                "--piece-color": ["#f1d27e", "#bbdf8e", "#8ee9ed", "#ff9cb1"][
                  i % 4
                ],
              }}
            />
          ),
        )}
      </div>
      <aside
        className={`academy-celebration-scene academy-milestone-companion is-${kind}`}
        aria-label={label}
      >
        <div className="academy-victory-halo" aria-hidden="true" />
        <button
          type="button"
          className="academy-victory-close"
          aria-label="Dismiss avatar conversation"
          onClick={onClose}
        >
          <X size={18} />
        </button>
        <button
          type="button"
          className="academy-victory-avatar"
          aria-label="Celebrate with your avatar"
          onClick={() => setJump((n) => n + 1)}
        >
          <span key={jump} className="academy-victory-character">
            <AvatarPortrait
              avatar={avatarFor(actor || {})}
              fullBody
              profile={false}
              alive
              animated
              mood={pose}
              alt={`${actor?.name || "Your"} avatar celebrating`}
            />
          </span>
          <span className="academy-victory-cheer">
            {kind === "cleared" ? "We did it!" : "YES! You did it!"}
          </span>
          <span className="academy-victory-floor" aria-hidden="true" />
        </button>
        <div className="academy-victory-content">
          <div className="academy-victory-medal" aria-hidden="true">
            <span />
            <Medal />
            <Sparkles className="academy-victory-sparkle" />
          </div>
          <p className="academy-victory-kicker">{subtitle}</p>
          <h2>{title}</h2>
          <p className="academy-victory-message" role="status">
            {kind === "task"
              ? `Nice work${actor?.name ? `, ${actor.name}` : ""}! Your solution is accepted. Let's keep the adventure moving.`
              : text}
          </p>
          <div className="academy-victory-details">{children}</div>
          {kind === "task" && (
            <small className="academy-victory-review">
              Stars and rewards arrive after CC/MC review.
            </small>
          )}
          <div
            className="academy-victory-actions"
            aria-label="Reply to your avatar"
          >
            {actions}
          </div>
        </div>
      </aside>
    </>,
    document
      .querySelector("dialog[open] .academy-in-game")
      ?.closest("dialog") || document.body,
  );
}
