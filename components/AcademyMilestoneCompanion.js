"use client";
import { useContext, useEffect, useRef, useState } from "react";
import { MessageCircle, ArrowRight, Users, BookOpen } from "lucide-react";
import { WorkspaceContext } from "./WorkspaceContext";
import AcademyAvatarDialogue from "./AcademyAvatarDialogue";
import AcademyStars from "./AcademyStars";
import AcademyRewardReveal from "./AcademyRewardReveal";
import {
  academyMilestoneState,
  academyMilestoneEvent,
  academyMilestoneDialogue,
  academyMilestoneValid,
} from "@/lib/academy-milestones.js";
import { collegeStorageKey } from "@/lib/college-fetch.js";
import { gameAudio } from "@/lib/game-audio.js";

const priority = {
  task: 1,
  personal: 2,
  approved: 3,
  team: 4,
  cleared: 5,
  reward: 6,
  transition: 7,
};
export default function AcademyMilestoneCompanion({
  data,
  user,
  level,
  attempt = 0,
  blocked = false,
  onNextTask,
  onNextLevel,
  onReview,
  onOpen,
  showLauncher = true,
  openRequest = 0,
  nextTaskLabel = "Next task",
}) {
  const context = useContext(WorkspaceContext),
    actor = context?.data?.user || user;
  const [event, setEvent] = useState(null),
    [view, setView] = useState("message"),
    [reply, setReply] = useState(""),
    [obstructed, setObstructed] = useState(false);
  const tracker = useRef({}),
    seen = useRef(new Set()),
    played = useRef(new Set()),
    scope = useRef("");
  const key = collegeStorageKey(
    `academy-companion:v1:${user._id}:${data.team?.id || user.teamId}:${data.curriculumVersion || "current"}`,
  );
  const isBlocked = blocked || obstructed;
  const lastOpenRequest = useRef(openRequest);
  useEffect(() => {
    if (lastOpenRequest.current === openRequest) return;
    lastOpenRequest.current = openRequest;
    talk();
  }, [openRequest]);
  useEffect(() => {
    setEvent(null);
    setView("message");
    setReply("");
  }, [level, attempt]);
  useEffect(() => {
    const check = () =>
      setObstructed(
        Boolean(
          document.querySelector(
            ".team-handoff-companion:not(.academy-level-companion):not(.academy-retry-companion),.academy-retry-companion",
          ),
        ) ||
          [...document.querySelectorAll("dialog[open]")].some(
            (dialog) => !dialog.querySelector(".academy-in-game"),
          ),
      );
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (scope.current !== key) {
      scope.current = key;
      tracker.current = {};
      seen.current = new Set();
      setEvent(null);
      try {
        const saved = JSON.parse(localStorage.getItem(key) || "null");
        tracker.current = saved?.states || {};
        seen.current = new Set(saved?.seen || []);
        if (
          saved?.pending &&
          !seen.current.has(saved.pending.id) &&
          saved.pending.state?.level === level &&
          saved.pending.state?.attempt === attempt
        )
          setEvent(saved.pending);
      } catch {}
    }
    const slot = `${level}:${attempt}`,
      next = academyMilestoneState(data, user._id, level, attempt),
      previous = tracker.current[slot];
    const found = academyMilestoneEvent(previous, next);
    tracker.current[slot] = next;
    if (found && !seen.current.has(found.id)) {
      setEvent((current) =>
        !academyMilestoneValid(current, next) ||
        seen.current.has(current?.id) ||
        current.state.level !== level ||
        current.state.attempt !== attempt ||
        priority[found.kind] >= priority[current.kind]
          ? found
          : current,
      );
      setView("message");
      setReply("");
    }
    // Refresh an open waiting conversation when assignments or crew progress changes.
    setEvent((current) =>
      current?.state.level === level && current.state.attempt === attempt
        ? academyMilestoneValid(current, next)
          ? { ...current, state: next }
          : null
        : current,
    );
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          states: tracker.current,
          seen: [...seen.current].slice(-256),
        }),
      );
    } catch {}
  }, [data, user._id, level, attempt, key]);
  useEffect(() => {
    if (!event || !isBlocked) return;
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          states: tracker.current,
          seen: [...seen.current].slice(-256),
          pending: event,
        }),
      );
    } catch {}
  }, [event, isBlocked, key]);
  useEffect(() => {
    if (!event || isBlocked) return;
    seen.current.add(event.id);
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          states: tracker.current,
          seen: [...seen.current].slice(-256),
        }),
      );
    } catch {}
    onOpen?.();
    if (!event.manual && !played.current.has(event.id)) {
      played.current.add(event.id);
      void gameAudio.unlock().then((ok) => {
        if (ok)
          gameAudio.cue(
            ["cleared", "transition"].includes(event.kind)
              ? "party"
              : ["approved", "reward"].includes(event.kind)
                ? "reward"
                : `mission-${event.kind}`,
          );
      });
    }
  }, [event?.id, isBlocked, key]);
  function close() {
    setEvent(null);
    setView("message");
    setReply("");
  }
  function talk() {
    const state = academyMilestoneState(data, user._id, level, attempt);
    setEvent({
      id: `talk:${Date.now()}`,
      kind: state.transitionReady
        ? "transition"
        : state.rewardReceiptToReveal
          ? "reward"
          : state.cleared
            ? "cleared"
            : state.team && !attempt
              ? "team"
              : state.personal
                ? "personal"
                : "task",
      state,
      manual: true,
      completed: [],
    });
    setView("crew");
    setReply("How are we doing?");
  }
  if (isBlocked) return null;
  if (!event)
    return showLauncher ? (
      <div className="academy-crew-launcher">
        <button type="button" onClick={talk}>
          <MessageCircle size={16} />
          Your companion
        </button>
      </div>
    ) : null;
  const current = academyMilestoneState(data, user._id, level, attempt);
  if (
    current.total === 0 ||
    (event.kind === "reward" && !current.rewardReceiptToReveal) ||
    (event.kind === "transition" && !current.transitionReady) ||
    (event.kind === "personal" && !current.personal) ||
    (event.kind === "team" && !current.team) ||
    (event.kind === "cleared" && !current.cleared) ||
    (event.kind === "approved" && !current.approved)
  )
    return showLauncher ? (
      <div className="academy-crew-launcher">
        <button type="button" onClick={talk}>
          View updated crew progress
        </button>
      </div>
    ) : null;
  const dialogue = academyMilestoneDialogue({ ...event, state: current });
  const rewardReceipt =
    event.kind === "reward"
      ? current.rewardReceiptToReveal
      : event.kind === "transition"
        ? current.previousRewardReceipt
        : (event.kind === "approved" || current.cleared) && current.approved
          ? current.rewardReceipt
          : null;
  const text =
    view === "crew"
      ? `You've completed ${current.done} of ${current.total} tasks. ${current.crew.map((p) => `${p.id === user._id ? "You" : p.name}: ${p.done}/${p.total}`).join(". ")}. Everyone's required tasks and approvals must be finished before moving on.`
      : view === "learn"
        ? "While we wait, think about your repairs: what caused the problem, how did you fix it, and which test proved it? You can revisit your saved work and learning notes. No extra tasks or energy cost are needed while waiting."
        : dialogue.text;
  const choose = (label, next) => {
    setReply(label);
    setView(next);
  };
  return (
    <AcademyAvatarDialogue
      key={event.id}
      actor={actor}
      title={
        view === "crew"
          ? "Let's check on our crew"
          : view === "learn"
            ? "Keep your explorer mind sharp"
            : dialogue.title
      }
      text={text}
      mood={
        view === "crew"
          ? "thinking"
          : view === "learn"
            ? "curious"
            : dialogue.mood
      }
      reply={reply}
      onClose={close}
      celebration={
        !event.manual && view === "message" ? dialogue.celebration : null
      }
      milestoneKind={event.kind}
      label="Your Phase 2 milestone celebration"
      className="academy-milestone-companion"
      actions={
        <>
          {event.kind === "transition" ||
          (event.kind === "reward" && rewardReceipt?.level < level) ? (
            <button
              type="button"
              onClick={() => {
                close();
                onNextTask?.();
              }}
            >
              <ArrowRight size={15} /> Explore Level {level}
            </button>
          ) : current.cleared && level < 10 ? (
            <button
              type="button"
              onClick={() => {
                close();
                onNextLevel?.();
              }}
            >
              <ArrowRight size={15} />
              Enter next level
            </button>
          ) : !current.personal ? (
            <button
              type="button"
              onClick={() => {
                close();
                onNextTask?.();
              }}
            >
              <ArrowRight size={15} />
              {nextTaskLabel}
            </button>
          ) : (
            <button type="button" onClick={close}>
              I'll hold here
            </button>
          )}
          {view !== "crew" && (
            <button
              type="button"
              onClick={() => choose("How is our team doing?", "crew")}
            >
              <Users size={15} />
              View team progress
            </button>
          )}
          {view !== "learn" && (
            <button
              type="button"
              onClick={() =>
                choose("What can I revisit while waiting?", "learn")
              }
            >
              <BookOpen size={15} />
              Review what I learnt
            </button>
          )}
          {view === "learn" && (
            <button
              type="button"
              onClick={() => {
                close();
                onReview?.();
              }}
            >
              Open my learning notes
            </button>
          )}
          {view !== "message" && (
            <button
              type="button"
              onClick={() => choose("Back to our update", "message")}
            >
              Back to our update
            </button>
          )}
        </>
      }
    >
      <p className="academy-milestone-progress">
        {current.done}/{current.total} {attempt ? "retry " : ""}tasks completed
      </p>
      {rewardReceipt && (
        <AcademyRewardReveal
          key={rewardReceipt.id}
          receipt={rewardReceipt}
          playerId={user._id}
        />
      )}
      {view === "learn" && (
        <div className="academy-milestone-notes">
          {data.works
            .filter(
              (w) =>
                !w.archivedAt &&
                w.userId === user._id &&
                w.level === level &&
                (w.retryAttempt || 0) === attempt &&
                (w.evidence?.explanation || w.evidence?.summary),
            )
            .map((w) => (
              <section key={w._id}>
                <strong>
                  Task {w.taskNumber ?? (w.taskIndex || 0) + 1}: what you learnt
                </strong>
                <p>{w.evidence.explanation || w.evidence.summary}</p>
              </section>
            ))}
        </div>
      )}
      {(event.kind === "approved" || current.cleared) && current.approved && (
        <div className="academy-milestone-award">
          <AcademyStars value={current.stars} />
          {!rewardReceipt && (
            <span>
              Your approved result is saved. View Rewards & retries for your
              reward history.
            </span>
          )}
          {current.feedback && <p>CC/MC: {current.feedback}</p>}
        </div>
      )}
    </AcademyAvatarDialogue>
  );
}
