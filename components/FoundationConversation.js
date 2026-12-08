"use client";
import { memo, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  MessageCircle,
  Sparkles,
  Search,
  FolderCode,
  ClipboardCheck,
  ChevronRight,
  X,
  Radio,
  Send,
  Compass,
  Users,
} from "lucide-react";
import AvatarPortrait from "./AvatarPortrait";
import { WorkspaceContext } from "./WorkspaceContext";
import { avatarFor } from "@/lib/avatar.js";
import { foundationRoleLabels } from "@/lib/academy-foundation.js";
import { foundationWalkthrough } from "@/lib/foundation-guide.js";
import { AcademySpokenText } from "./AcademyAvatarDialogue";
import {
  foundationClue,
  conversationExpression,
  conversationPlayer,
} from "@/lib/foundation-conversation.js";
const Portrait = memo(AvatarPortrait);
const partyPaper = Array.from({ length: 48 }, (_, i) => ({
  left: `${(i * 37) % 101}%`,
  "--paper-drift": `${((i * 53) % 241) - 120}px`,
  "--paper-delay": `${(i % 9) * 55}ms`,
  "--paper-turn": `${360 + (i % 5) * 180}deg`,
  "--paper-color": [
    "#bddf86",
    "#e9cb76",
    "#ed9caa",
    "#86cbd0",
    "#c2acf0",
    "#f0a46e",
  ][i % 6],
}));

export default function FoundationConversation({
  player,
  work,
  conversation,
  result,
  stale = false,
  step,
  onNext,
  onSkip,
  onClose,
  onTalk,
  onChecks,
  onFile,
  onDebrief,
  onWalkthrough,
  onCrew,
  busy,
}) {
  const context = useContext(WorkspaceContext),
    actor = conversationPlayer(player, context?.data?.user);
  const avatar = useMemo(
    () => avatarFor(actor || {}),
    [actor?.avatar, actor?.characterVariant],
  );
  const [ready, setReady] = useState(false),
    [reply, setReply] = useState("start"),
    [tier, setTier] = useState(0),
    [issue, setIssue] = useState(0),
    [revealVersion, setRevealVersion] = useState(0);
  useEffect(() => {
    setReady(true);
  }, []);
  useEffect(() => {
    setReply("start");
    setTier(0);
    setIssue(0);
  }, [conversation]);
  useEffect(() => {
    if (!conversation) return;
    const escape = (event) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [conversation, onClose]);
  if (!ready) return null;
  if (!conversation)
    return createPortal(
      <button
        type="button"
        className="foundation-avatar-launcher"
        onClick={onTalk}
        aria-label="Talk to your avatar"
        title="Talk to your avatar"
      >
        {actor?.characterHidden ? (
          <Radio size={25} />
        ) : (
          <Portrait avatar={avatar} profile={false} mood="ready" alt="" />
        )}
        <span>
          <MessageCircle size={15} />
          Your companion
        </span>
      </button>,
      document
        .querySelector?.("dialog[open] .academy-in-game")
        ?.closest("dialog") || document.body,
    );
  const kind = conversation.kind,
    celebrating = kind === "celebrate",
    clue = foundationClue(work, result, tier, issue),
    tour = kind === "walkthrough";
  let title = "Let's investigate together",
    text =
      "There's a lot here, but we can tackle one behaviour at a time. What would help you most?";
  const taskGuide = work.puzzle?.guidance;
  if (taskGuide) {
    title = taskGuide.title;
    text = `Our mission: ${taskGuide.requirements[0]} ${taskGuide.observe}`;
  }
  if (tour) {
    title = foundationWalkthrough[step].title;
    text = foundationWalkthrough[step].text;
    if (taskGuide && step === 0)
      text = `We're investigating ${taskGuide.title}. Start with ${taskGuide.file}. Our goal: ${taskGuide.requirements[0]}`;
    if (taskGuide && step === 0 && work.puzzle?.investigation) {
      const context = work.puzzle.investigation.files
        .filter((file) => file.role === "context")
        .map((file) => file.path);
      text += ` Read ${context.join(" and ")} to understand how it connects. Locate the problem yourself; I won't mark a line for you.`;
    }
    if (taskGuide && step === 1) text = taskGuide.requirements.join(" ");
    if (taskGuide && step === 2) text = taskGuide.observe;
  } else if (kind === "failed") {
    title = "Close. Let's follow the clue.";
    text =
      result?.verification === "SOURCE_CONTRACT"
        ? "I couldn't verify every part of this repair automatically. Open Checks for the exact file and requirement, or Info for the detailed input and expected result. Want a small clue?"
        : "One or more requirements still need attention. Want a small clue before trying again?";
    if (taskGuide && result?.verification !== "SOURCE_CONTRACT")
      text = `We're investigating ${taskGuide.title}. ${clue.label ? `The check “${clue.label}” still needs attention. ` : ""}Want a small clue for the behaviour we're checking?`;
  } else if (kind === "passed") {
    title = "That repair holds!";
    text =
      "Your task checks passed. Tell me what you changed and why, then we can finish this task.";
  } else if (kind === "celebrate") {
    title = `${conversation.reaction?.taskName || "Our task"} cleared!`;
    text =
      conversation.reaction?.role !== work.missionRole
        ? `We're switching to ${work.puzzle?.roleLabel || foundationRoleLabels[work.missionRole]}. Let's get our bearings in the next investigation.`
        : "Your repair is accepted. Ready to investigate the next task together?";
  } else if (kind === "input-policy") {
    title = "Let's type this repair ourselves.";
    text =
      "Clipboard, dragging and external replacement suggestions are restricted in this task. You can still type, undo, use your keyboard and restore your starter code. Your work is safe. Sampled input activity can be reviewed by CC or MC; it never changes your energy, lives or result automatically.";
  } else if (kind === "request-error") {
    title = "Your work is still here.";
    text =
      "I couldn't confirm the request. That doesn't tell us whether the code is wrong. Keep your draft and try Check solution again when the connection is ready.";
  }
  if (!celebrating && (reply === "clue" || reply === "locate")) {
    title = tier === 0 ? "A small clue…" : "Let's look a little closer";
    text = clue.text;
  }
  if (!celebrating && reply === "finish") {
    title = "Here's our route to the finish";
    text =
      "Run the app to observe it, choose Check solution for official validation, then explain your repair and submit. Runtime tests and official checks follow the same task requirements.";
  }
  if (!celebrating && stale && kind !== "walkthrough") {
    title = "Let's test that new idea";
    text =
      "You've changed the code since this conversation's check. That clue belongs to the earlier version. Check solution again so we can follow fresh evidence.";
  }
  const button = (label, Icon, action, disabled = false) => (
    <button
      type="button"
      className="lab-tool"
      disabled={disabled || busy}
      onClick={action}
    >
      <Icon size={15} />
      {label}
    </button>
  );
  const { mood, label: expressionLabel } = conversationExpression({
    kind,
    reply: celebrating ? "start" : reply,
    tier,
    step,
    stale: celebrating ? false : stale,
  });
  return createPortal(
    <aside
      className={`team-handoff-companion academy-level-companion foundation-avatar-conversation mood-${mood}${celebrating ? " is-celebrating" : ""}`}
      aria-label="Conversation with your avatar"
    >
      {celebrating && (
        <div className="foundation-party-paper" aria-hidden="true">
          {partyPaper.map((style, index) => (
            <i key={index} style={style} />
          ))}
        </div>
      )}
      <button
        type="button"
        key={mood}
        className="team-handoff-avatar foundation-conversation-character"
        aria-label="Hear your avatar's message"
        onClick={() => setRevealVersion((v) => v + 1)}
      >
        {celebrating && (
          <span className="foundation-party-pop" aria-hidden="true">
            🎉
          </span>
        )}
        {actor?.characterHidden ? (
          <Radio size={70} />
        ) : (
          <Portrait
            avatar={avatar}
            fullBody
            profile={false}
            mood={mood}
            animated
            alive
            talking
            alt={`${actor?.name || "Your"} avatar`}
          />
        )}
      </button>
      <div className="team-handoff-chat">
        <section className="team-handoff-speech foundation-conversation-bubble">
          <header>
            <span>
              <i />
              {actor?.name ? `${actor.name}'s avatar` : "YOUR AVATAR"} ·{" "}
              {tour
                ? `${step + 1} / ${foundationWalkthrough.length}`
                : "CREW COMMS"}
            </span>
            <button
              type="button"
              aria-label="Return to coding"
              onClick={onClose}
            >
              <X size={17} />
            </button>
          </header>
          <span className="foundation-expression-label">{expressionLabel}</span>
          <div
            className="foundation-conversation-message"
            key={`${kind}:${reply}:${tier}:${issue}:${step}:${stale}`}
            aria-live="polite"
            aria-atomic="true"
          >
            <h4>{title}</h4>
            <p>
              <span className="foundation-speech-accessible">{text}</span>
              <AcademySpokenText text={text} revealVersion={revealVersion} />
            </p>
          </div>
          <footer>
            {celebrating
              ? "Repair accepted. On to the next mission!"
              : "Small clues. Your investigation. Your solution."}
          </footer>
        </section>
        <div
          className="team-handoff-actions foundation-conversation-replies"
          aria-label="Choose your reply"
        >
          {tour ? (
            <>
              {button(
                step === foundationWalkthrough.length - 1
                  ? "Let's play"
                  : "Show me next",
                ChevronRight,
                onNext,
              )}
              {button("I'll explore myself", Compass, onSkip)}
            </>
          ) : celebrating ? (
            <>{button("Continue investigation", ChevronRight, onClose)}</>
          ) : kind === "input-policy" ? (
            <>{button("Got it. Back to my code", ChevronRight, onClose)}</>
          ) : stale ? (
            <>
              {button("Open checks", ClipboardCheck, onChecks)}
              {button("Back to my code", ChevronRight, onClose)}
            </>
          ) : (
            <>
              {reply === "clue" || reply === "locate" ? (
                <>
                  {button(
                    "Another small clue",
                    Sparkles,
                    () => setTier((value) => Math.min(2, value + 1)),
                    tier >= 2,
                  )}
                  {reply !== "locate" &&
                    button("Where should I look?", Search, () =>
                      setReply("locate"),
                    )}
                  {reply === "locate" &&
                    clue.file &&
                    button(`Open ${clue.file}`, FolderCode, () =>
                      onFile(clue.file),
                    )}
                  {clue.total > 1 &&
                    button("A different requirement", Compass, () => {
                      setIssue((value) => (value + 1) % clue.total);
                      setTier(0);
                      setReply("clue");
                    })}
                  {button("View check details", ClipboardCheck, onChecks)}
                </>
              ) : (
                <>
                  {kind !== "passed" &&
                    kind !== "request-error" &&
                    button(
                      kind === "failed" ? "Give me a small clue" : "I'm stuck",
                      Sparkles,
                      () => setReply("clue"),
                    )}
                  {kind !== "failed" &&
                    button(
                      "Help me understand the level",
                      Compass,
                      onWalkthrough,
                    )}
                  {kind === "passed"
                    ? button("Let's finish this task", Send, onDebrief)
                    : button("How do I finish?", MessageCircle, () =>
                        setReply("finish"),
                      )}
                  {(kind === "failed" || kind === "request-error") &&
                    button("View checks", ClipboardCheck, onChecks)}
                </>
              )}
              {onCrew && button("Team progress", Users, onCrew)}
              {button("I'll try it", ChevronRight, onClose)}
            </>
          )}
        </div>
      </div>
    </aside>,
    document
      .querySelector?.("dialog[open] .academy-in-game")
      ?.closest("dialog") || document.body,
  );
}
