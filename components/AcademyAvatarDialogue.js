"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import AvatarPortrait from "./AvatarPortrait";
import { avatarFor } from "@/lib/avatar.js";
import AcademyCompletionCelebration from "./AcademyCompletionCelebration";

export function AcademySpokenText({ text, revealVersion = 0 }) {
  const [revealed, setRevealed] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setRevealed(text.length);
      return;
    }
    setRevealed(0);
    let count = 0;
    const timer = setInterval(() => {
      count = Math.min(count + 3, text.length);
      setRevealed(count);
      if (count === text.length) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  }, [text]);
  useEffect(() => {
    if (revealVersion) setRevealed(text.length);
  }, [revealVersion]);
  return (
    <button
      type="button"
      className="academy-spoken-text"
      aria-label="Show full avatar message"
      onClick={() => setRevealed(text.length)}
    >
      <span className="academy-spoken-reserve" aria-hidden="true">
        {text}
      </span>
      <span aria-hidden="true">{text.slice(0, revealed)}</span>
    </button>
  );
}

export default function AcademyAvatarDialogue({
  actor,
  title,
  text,
  mood = "wave",
  actions,
  onClose,
  reply,
  children,
  celebration,
  milestoneKind,
  tools,
  label = "Your Phase 2 avatar",
  className = "",
}) {
  const [revealed, setRevealed] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setRevealed(text.length);
      return;
    }
    setRevealed(0);
    let count = 0;
    const timer = setInterval(() => {
      count = Math.min(count + 3, text.length);
      setRevealed(count);
      if (count === text.length) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  }, [text]);
  useEffect(() => {
    const escape = (e) => {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        onClose?.();
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [onClose]);
  if (typeof document === "undefined") return null;
  if (celebration)
    return (
      <AcademyCompletionCelebration
        actor={actor}
        title={title}
        text={text}
        kind={milestoneKind}
        actions={actions}
        onClose={onClose}
        label={label}
      >
        {children}
      </AcademyCompletionCelebration>
    );
  return createPortal(
    <>
      {celebration && (
        <div
          className={`academy-milestone-confetti ${celebration}`}
          aria-hidden="true"
        >
          {Array.from({ length: celebration === "grand" ? 54 : 28 }, (_, i) => (
            <i
              key={i}
              style={{
                "--paper-x": `${(i * 37) % 100}%`,
                "--paper-delay": `${(i % 7) * 65}ms`,
                "--paper-drift": `${i % 2 ? 90 : -90}px`,
                "--paper-color": ["#d9c17b", "#a9d78a", "#8ee9ed", "#ff8298"][
                  i % 4
                ],
              }}
            />
          ))}
        </div>
      )}
      <aside
        className={`team-handoff-companion academy-level-companion ${className}${revealed < text.length ? " is-speaking" : ""}`}
        aria-label={label}
        data-emotion={mood}
      >
        <button
          type="button"
          className="team-handoff-avatar"
          aria-label="Hear your avatar's message"
          onClick={() => setRevealed(text.length)}
        >
          <AvatarPortrait
            avatar={avatarFor(actor || {})}
            fullBody
            profile={false}
            alive
            animated
            mood={mood}
            talking={revealed < text.length}
            alt={`${actor?.name || "Your"} avatar`}
          />
          <span>
            {revealed < text.length ? "I'm talking to you…" : "Here with you"}
          </span>
        </button>
        <div className="team-handoff-chat">
          {reply && (
            <div className="team-handoff-player-reply">
              <small>You</small>
              {reply}
            </div>
          )}
          <section className="team-handoff-speech">
            <header className="team-handoff-speaker">
              <span>
                {actor?.name ? `${actor.name}'s avatar` : "Your companion"}
                <small>
                  {revealed < text.length
                    ? "Speaking to you"
                    : "Listening to you"}
                </small>
              </span>
              {tools}
              <button
                type="button"
                className="team-handoff-close"
                aria-label="Dismiss avatar conversation"
                onClick={onClose}
              >
                <X size={16} />
              </button>
            </header>
            <h3>{title}</h3>
            <p
              className="team-handoff-speech-accessible"
              aria-live="polite"
              aria-atomic="true"
            >
              {text}
            </p>
            <button
              type="button"
              className="team-handoff-line"
              aria-label="Show full avatar message"
              onClick={() => setRevealed(text.length)}
            >
              <span className="team-handoff-line-space" aria-hidden="true">
                {text}
              </span>
              <span aria-hidden="true">
                {text.slice(0, revealed)}
                {revealed < text.length && <i className="team-handoff-caret" />}
              </span>
            </button>
            {children}
          </section>
          <div
            className="team-handoff-actions"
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
