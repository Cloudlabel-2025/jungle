"use client";
import { memo, useContext, useEffect, useMemo, useState } from "react";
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
} from "lucide-react";
import AvatarPortrait from "./AvatarPortrait";
import { WorkspaceContext } from "./WorkspaceContext";
import { avatarFor } from "@/lib/avatar.js";
import { foundationRoleLabels } from "@/lib/academy-foundation.js";
import { foundationWalkthrough } from "@/lib/foundation-guide.js";
import {
  foundationClue,
  conversationExpression,
  conversationPlayer,
} from "@/lib/foundation-conversation.js";
const Portrait = memo(AvatarPortrait);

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
    [issue, setIssue] = useState(0);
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
          Need a hand?
        </span>
      </button>,
      document.body,
    );
  const kind = conversation.kind,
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
      "Your structural checks passed. Tell me what you changed and why, then we can finish this task.";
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
  if (reply === "clue" || reply === "locate") {
    title = tier === 0 ? "A small clue…" : "Let's look a little closer";
    text = clue.text;
  }
  if (reply === "finish") {
    title = "Here's our route to the finish";
    text =
      "Run the app to observe it, choose Check solution for official validation, then explain your repair and submit. Runtime tests and official checks have different jobs.";
  }
  if (stale && kind !== "walkthrough") {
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
    reply,
    tier,
    step,
    stale,
  });
  return createPortal(
    <aside
      className={`foundation-avatar-conversation mood-${mood}`}
      aria-label="Conversation with your avatar"
    >
      <div
        key={mood}
        className="foundation-conversation-character"
        aria-hidden="true"
      >
        {actor?.characterHidden ? (
          <Radio size={70} />
        ) : (
          <Portrait
            avatar={avatar}
            fullBody
            profile={false}
            mood={mood}
            animated
            alt=""
          />
        )}
      </div>
      <section className="foundation-conversation-bubble">
        <header>
          <span>
            <i />
            {actor?.name ? `${actor.name}'s avatar` : "YOUR AVATAR"} ·{" "}
            {tour
              ? `${step + 1} / ${foundationWalkthrough.length}`
              : "CREW COMMS"}
          </span>
          <button type="button" aria-label="Return to coding" onClick={onClose}>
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
            <span aria-hidden="true">
              {text.split(" ").map((word, index) => (
                <span
                  key={index}
                  className="foundation-spoken-word"
                  style={{ "--speech-delay": `${Math.min(index * 20, 600)}ms` }}
                >
                  {word}{" "}
                </span>
              ))}
            </span>
          </p>
        </div>
        <div
          className="foundation-conversation-replies"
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
              {button("I'll try it", ChevronRight, onClose)}
            </>
          )}
        </div>
        <footer>Small clues. Your investigation. Your solution.</footer>
      </section>
    </aside>,
    document.body,
  );
}
