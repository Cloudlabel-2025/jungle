"use client";
import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CornerDownLeft,
  X,
  Zap,
  Heart,
  ShieldCheck,
  Flag,
  Sparkles,
} from "lucide-react";
import AvatarPortrait from "./AvatarPortrait";
import { WorkspaceAnchor } from "./WorkspaceLink";
import { academyWorkHref } from "@/lib/academy-workspace.js";
import { WorkspaceContext } from "./WorkspaceContext";
import {
  pauseRetryWorks,
  discardRetryDrafts,
} from "@/lib/academy-retry-client.js";

export default function AcademyRetryCompanion({
  request,
  data,
  user,
  busy,
  run,
  onClose,
  onRefresh,
}) {
  const workspace = useContext(WorkspaceContext);
  const actor = workspace?.data?.user || workspace?.user || user;
  const [scene, setScene] = useState(request.mode),
    [reply, setReply] = useState(""),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [revealed, setRevealed] = useState(0),
    [charge, setCharge] = useState(null);
  const lock = useRef(false),
    disposed = useRef(false);
  const quit = request.mode === "quit";
  const tasks = data.works.filter(
    (w) =>
      w.userId === user._id &&
      w.level === request.level &&
      w.retryAttempt === request.attempt,
  );
  const speech = error
    ? `${error} Your accepted result is safe.`
    : saving
      ? quit
        ? "I'm safely closing this retry and keeping your accepted result…"
        : "I'm preparing your retry and checking your energy…"
      : scene === "info"
        ? "Your accepted code, stars, XP and trophies stay safe. This is a separate retry. It costs 1 energy, and every three energy spent costs one life. CC or MC must review your retry before new rewards are awarded."
        : scene === "quit"
          ? "If you quit, this retry's current saved progress and device drafts will be discarded. Your previously accepted work, rewards and shared team build will stay safe. The energy you already spent won't be refunded."
          : scene === "started"
            ? `Your Level ${request.level} retry is ready! We used 1 energy.${charge?.lifeChange < 0 ? ` That used the third energy, so you also lost 1 life.${charge.balance.hp > 0 ? " Energy has refilled to 3." : " Open recovery to restore your lives before playing."}` : ""} Your original result is safe. Let's take this one task at a time.`
            : scene === "quit-done"
              ? `That retry is closed. Your accepted work and rewards are still safe.${charge?.resumeTaskNumber ? ` Continue Task ${charge.resumeTaskNumber}; your completed tasks do not need to be replayed.` : ""} No extra energy was charged and the original cost wasn't refunded.`
              : `Ready to try Level ${request.level} again? Starting this retry will use 1 energy. Your accepted work, stars and rewards will stay safe. Shall we give it another go?`;
  const mood = error
    ? "reassuring"
    : saving || scene === "info"
      ? "thinking"
      : scene === "quit"
        ? "reassuring"
        : scene === "started"
          ? "determined"
          : "wave";
  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
    };
  }, []);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setRevealed(speech.length);
      return;
    }
    setRevealed(0);
    let count = 0;
    const timer = setInterval(() => {
      count = Math.min(count + 3, speech.length);
      setRevealed(count);
      if (count === speech.length) clearInterval(timer);
    }, 22);
    return () => clearInterval(timer);
  }, [speech]);
  useEffect(() => {
    const escape = (event) => {
      if (event.key === "Escape" && !lock.current) onClose();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onClose]);
  async function confirm() {
    if (lock.current || busy) return;
    lock.current = true;
    setSaving(true);
    setError("");
    setReply(quit ? "Quit this retry" : "Let's retry · 1 energy");
    const ids = tasks.map((w) => w._id);
    if (quit) pauseRetryWorks(ids);
    let committed = false;
    try {
      const result = await run({
        action: quit ? "CANCEL_RETRY" : "RETRY_LEVEL",
        level: request.level,
        version: data.enrollmentVersion,
        ...(quit ? { attempt: request.attempt } : {}),
      });
      if (quit ? !result?.cancelled : !result?.retried)
        throw Error("Unconfirmed retry change");
      committed = true;
      if (quit) {
        await discardRetryDrafts(result.discardedWorks, user._id);
        if (!disposed.current) {setCharge(result);setScene("quit-done");}
      } else {
        window.dispatchEvent(
          new CustomEvent("codewild:balance-changed", {
            detail: {
              source: "academy-retry",
              playerId: user._id,
              balance: result.balance,
            },
          }),
        );
        if (!disposed.current) {
          setCharge(result);
          setScene("started");
        }
      }
    } catch (failure) {
      if (quit && !committed) pauseRetryWorks(ids, false);
      if (!disposed.current) {
        if (committed && quit) setScene("quit-done");
        else
          setError(
            failure?.status >= 400 && failure.status < 500
              ? failure.message
              : "I couldn't confirm that change. Refresh saved status before trying again.",
          );
      }
    } finally {
      lock.current = false;
      if (!disposed.current) setSaving(false);
    }
  }
  const finished = scene === "started" || scene === "quit-done";
  const popup = (
    <>
      <aside
        className={`team-handoff-companion academy-retry-companion${revealed < speech.length && !saving ? " is-speaking" : ""}`}
        aria-label="Your avatar's retry conversation"
        data-emotion={mood}
        data-scene={error ? "error" : saving ? "saving" : scene}
      >
        <button
          className="team-handoff-avatar"
          type="button"
          aria-label="Hear your avatar's message"
          onClick={() => setRevealed(speech.length)}
        >
          <AvatarPortrait
            avatar={actor.avatar}
            fullBody
            profile={false}
            alive
            animated
            talking={revealed < speech.length && !saving}
            mood={mood}
            alt="Your avatar"
          />
          <span className="retry-avatar-emote" aria-hidden="true">
            {saving
              ? "…"
              : error
                ? "!"
                : scene === "quit"
                  ? "?"
                  : finished
                    ? "✓"
                    : "↻"}
          </span>
          <span>{actor.name || "Your avatar"}</span>
        </button>
        <div className="team-handoff-chat">
          {reply && (
            <div className="team-handoff-player-reply">
              <small>You</small>
              {reply}
            </div>
          )}
          <section className="team-handoff-speech">
            <div className="retry-quest-banner">
              <Flag size={13} aria-hidden="true" />
              <span>
                LEVEL {request.level} ·{" "}
                {quit ? "RETRY CHECKPOINT" : "ANOTHER ADVENTURE"}
              </span>
            </div>
            <header className="team-handoff-speaker">
              <span>
                {actor.name ? `${actor.name}'s avatar` : "Your avatar"}
                <small>
                  {saving
                    ? "Taking care of it…"
                    : revealed < speech.length
                      ? "Speaking to you"
                      : "Listening to you"}
                </small>
              </span>
              <button
                type="button"
                className="team-handoff-close"
                aria-label="Close retry conversation"
                disabled={saving}
                onClick={onClose}
              >
                <X size={16} />
              </button>
            </header>
            <h2 className="retry-dialogue-title">
              {error
                ? "Let's check your status"
                : saving
                  ? "Getting things ready…"
                  : scene === "started"
                    ? "Back into the wild!"
                    : scene === "quit-done"
                      ? "Your result is safe"
                      : scene === "quit"
                        ? "Leave this adventure?"
                        : scene === "info"
                          ? "Your progress is protected"
                          : "Ready for another round?"}
            </h2>
            <p
              className="team-handoff-speech-accessible"
              aria-live="polite"
              aria-atomic="true"
            >
              {speech}
            </p>
            <button
              type="button"
              className="team-handoff-line"
              aria-label="Show full avatar message"
              onClick={() => setRevealed(speech.length)}
            >
              <span className="team-handoff-line-space" aria-hidden="true">
                {speech}
              </span>
              <span aria-hidden="true">{speech.slice(0, revealed)}</span>
            </button>
            <div className="retry-game-status">
              <span className="retry-safe-status">
                <ShieldCheck size={15} aria-hidden="true" /> Accepted result
                protected
              </span>
              {!quit && !finished && !error && (
                <span className="retry-energy-ticket">
                  <Zap size={15} aria-hidden="true" /> 1 energy to enter
                </span>
              )}
              {quit && !finished && (
                <span className="retry-energy-ticket">No energy refund</span>
              )}
              {scene === "started" && (
                <span className="retry-energy-ticket">
                  <Sparkles size={15} aria-hidden="true" /> Retry unlocked
                </span>
              )}
            </div>
            {error && (
              <p role="alert" className="team-handoff-error">
                {error}
              </p>
            )}
          </section>
          <div
            className="team-handoff-actions"
            aria-label="Reply to your avatar"
          >
            {finished ? (
              scene === "quit-done" && charge?.resumeTaskNumber ? <WorkspaceAnchor className="team-handoff-reply" href={academyWorkHref({_id:charge.workId,level:request.level})} onClick={onClose}><CornerDownLeft size={13}/>Continue Task {charge.resumeTaskNumber}</WorkspaceAnchor> :
              <button
                type="button"
                className="team-handoff-reply"
                onClick={onClose}
              >
                <CornerDownLeft size={13} />
                {scene === "started"
                  ? "Let's continue"
                  : "Back to my accepted result"}
              </button>
            ) : (
              <>
                {!error && (
                  <button
                    type="button"
                    className="team-handoff-reply retry-confirm-action"
                    disabled={saving || busy}
                    onClick={confirm}
                  >
                    <CornerDownLeft size={13} />
                    {saving
                      ? "Working…"
                      : quit
                        ? "Quit this retry"
                        : "Start retry · 1 energy"}
                  </button>
                )}
                {error && (
                  <button
                    type="button"
                    className="team-handoff-reply"
                    disabled={saving || busy}
                    onClick={async () => {
                      await onRefresh?.();
                      onClose();
                    }}
                  >
                    Refresh saved status
                  </button>
                )}
                <button
                  type="button"
                  className="team-handoff-reply"
                  disabled={saving}
                  onClick={onClose}
                >
                  {quit ? "Continue this retry" : "Keep my result"}
                </button>
                {!quit && !error && scene !== "info" && (
                  <button
                    type="button"
                    className="team-handoff-reply"
                    disabled={saving}
                    onClick={() => {
                      setReply("What stays safe?");
                      setScene("info");
                    }}
                  >
                    What stays safe?
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </aside>
      {charge && <EnergyLossEffect key={charge.eventId} charge={charge} />}
    </>
  );
  return typeof document === "undefined"
    ? popup
    : createPortal(popup, document.body);
}

export function EnergyLossEffect({ charge }) {
  const [visible, setVisible] = useState(true),
    [origin, setOrigin] = useState({ x: 0, y: -200 }),
    [lifeOrigin, setLifeOrigin] = useState({ x: 0, y: -200 });
  const lostLife = charge.lifeChange < 0;
  useEffect(() => {
    const rect = document
      .querySelector(".player-vitals .energy-counter")
      ?.getBoundingClientRect();
    if (rect?.width && rect.top >= 0 && rect.bottom <= innerHeight)
      setOrigin({
        x: rect.left + rect.width / 2 - innerWidth / 2,
        y: rect.top + rect.height / 2 - innerHeight * 0.4,
      });
    const lifeRect = document
      .querySelector(".player-vitals .life-counter")
      ?.getBoundingClientRect();
    if (lifeRect?.width && lifeRect.top >= 0 && lifeRect.bottom <= innerHeight)
      setLifeOrigin({
        x: lifeRect.left + lifeRect.width / 2 - innerWidth / 2,
        y: lifeRect.top + lifeRect.height / 2 - innerHeight * 0.4,
      });
    const timer = setTimeout(() => setVisible(false), lostLife ? 3400 : 1800);
    return () => clearTimeout(timer);
  }, [lostLife]);
  if (!visible) return null;
  return (
    <>
      <div
        className="academy-energy-loss"
        role="status"
        aria-live="polite"
        style={{ "--energy-x": `${origin.x}px`, "--energy-y": `${origin.y}px` }}
      >
        <div className="academy-energy-orbit" aria-hidden="true" />
        <div className="academy-energy-sparks" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} style={{ "--spark-angle": `${i * 45}deg` }} />
          ))}
        </div>
        <Zap className="academy-energy-bolt" aria-hidden="true" />
        <strong>−{charge.energySpent ?? 1} energy</strong>
        <span>{charge.balance.energy}/3 energy remaining</span>
      </div>
      {lostLife && (
        <div
          className="academy-life-loss"
          role="status"
          aria-live="polite"
          style={{
            "--energy-x": `${lifeOrigin.x}px`,
            "--energy-y": `${lifeOrigin.y}px`,
          }}
        >
          <div className="academy-life-ring" aria-hidden="true" />
          <Heart className="academy-life-heart" aria-hidden="true" />
          <strong>−{Math.abs(charge.lifeChange)} {charge.lifeChange===-1?"life":"lives"}</strong>
          <span>{charge.balance.hp}/5 lives remaining</span>
          <small>
            {charge.balance.hp > 0
              ? "Energy refilled to 3"
              : "Open recovery to restore your lives"}
          </small>
        </div>
      )}
    </>
  );
}
