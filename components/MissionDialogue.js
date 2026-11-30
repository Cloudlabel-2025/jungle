"use client";
import { memo, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Radio,
  BookOpen,
  Search,
  ClipboardCheck,
  MessageCircle,
  Volume2,
  VolumeX,
  Check,
} from "lucide-react";
import { WorkspaceContext } from "./WorkspaceContext";
import AvatarPortrait from "./AvatarPortrait";
import { avatarFor } from "@/lib/avatar.js";
import { missionDialogue } from "@/lib/mission-dialogue.js";
const Portrait = memo(AvatarPortrait);

function MissionDialogue({
  work,
  player,
  level,
  result,
  busy,
  explanation = "",
  cue,
  onDebrief,
}) {
  const workspace = useContext(WorkspaceContext),
    actor = player || workspace?.data?.user;
  const [topic, setTopic] = useState(result ? "status" : "brief"),
    [step, setStep] = useState(0),
    [voiceReady, setVoiceReady] = useState(false),
    [speaking, setSpeaking] = useState(false);
  const utterance = useRef(null);
  const avatar = useMemo(
    () => avatarFor(actor || {}),
    [actor?.avatar, actor?.characterVariant],
  );
  const dialogue = missionDialogue(work, {
    topic,
    step,
    level,
    result,
    busy,
    explanation,
    cue,
  });
  const resultKey = JSON.stringify(
    result?.checks?.map((check) => [check.label, check.passed]),
  );
  useEffect(() => {
    if (result) {
      setTopic("status");
      setStep(0);
    }
  }, [resultKey]);
  useEffect(() => {
    setVoiceReady(
      typeof window.speechSynthesis !== "undefined" &&
        typeof window.SpeechSynthesisUtterance !== "undefined",
    );
    return () => {
      if (utterance.current) {
        window.speechSynthesis?.cancel();
        utterance.current = null;
      }
    };
  }, []);
  useEffect(() => {
    if (utterance.current) {
      window.speechSynthesis?.cancel();
      utterance.current = null;
      setSpeaking(false);
    }
  }, [dialogue.text]);
  function choose(next) {
    setTopic(next);
    setStep(0);
  }
  function listen() {
    if (!voiceReady) return;
    if (utterance.current) {
      window.speechSynthesis.cancel();
      utterance.current = null;
      setSpeaking(false);
      return;
    }
    const speech = new window.SpeechSynthesisUtterance(dialogue.text);
    speech.rate = 0.96;
    // Prefer an installed voice so instructions can be spoken locally.
    const local = window.speechSynthesis
      .getVoices()
      .find((voice) => voice.localService && voice.lang?.startsWith("en"));
    if (local) speech.voice = local;
    speech.onend = speech.onerror = () => {
      if (utterance.current === speech) {
        utterance.current = null;
        setSpeaking(false);
      }
    };
    utterance.current = speech;
    setSpeaking(true);
    window.speechSynthesis.speak(speech);
  }
  const choices = [
    ["brief", "Brief me", Radio],
    ["investigate", "How do we start?", Search],
    ["checklist", "Mission checklist", ClipboardCheck],
    ["status", "What next?", MessageCircle],
    ["reflect", "Our debrief", BookOpen],
  ];
  return (
    <section
      className={`mission-comms mood-${dialogue.mood}`}
      aria-label="Conversation with your avatar"
    >
      <div className="mission-comms-scene" aria-hidden="true">
        <div className="mission-signal">
          <i />
          <span>CREW COMMS</span>
          <Radio size={14} />
        </div>
        {actor?.characterHidden ? (
          <Radio className="mission-neutral-avatar" size={70} />
        ) : (
          <Portrait
            avatar={avatar}
            fullBody
            profile={false}
            mood={dialogue.mood}
            className="mission-player-avatar"
            alt=""
          />
        )}
        <span className="mission-avatar-name">
          {actor?.name || "Explorer"}'s avatar
        </span>
      </div>
      <div className="mission-comms-dialogue">
        <header>
          <div>
            <span className="eyebrow">
              {`INTO THE WILD / LEVEL ${String(work.level).padStart(2, "0")}${work.kind === "FOUNDATION" ? ` / TASK ${work.taskIndex + 1} OF 5` : ""}`}
            </span>
            <h3>{dialogue.title}</h3>
          </div>
          <span className="mission-duty">{dialogue.role}</span>
        </header>
        {work.kind === "FOUNDATION" && (
          <ol
            className="mission-task-track"
            aria-label={`Task ${work.taskIndex + 1} of 5`}
          >
            {Array.from({ length: 5 }, (_, index) => (
              <li
                key={index}
                aria-current={index === work.taskIndex ? "step" : undefined}
                className={index < work.taskIndex ? "is-past" : ""}
              >
                {index < work.taskIndex ? <Check size={12} /> : index + 1}
                <span>Task {index + 1}</span>
              </li>
            ))}
          </ol>
        )}
        <div
          className="mission-speech"
          key={`${dialogue.topic}:${dialogue.page}`}
        >
          <p aria-live="polite" aria-atomic="true">
            {dialogue.text}
          </p>
        </div>
        <div className="mission-dialogue-controls">
          <span>
            {dialogue.page} / {dialogue.total}
          </span>
          <div>
            <button
              type="button"
              disabled={dialogue.page === 1 || busy}
              onClick={() => setStep((previous) => Math.max(0, previous - 1))}
              aria-label="Previous dialogue"
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              disabled={dialogue.page === dialogue.total || busy}
              onClick={() => setStep((previous) => previous + 1)}
            >
              Continue <ChevronRight size={16} />
            </button>
            <button
              type="button"
              onClick={listen}
              disabled={!voiceReady}
              aria-pressed={speaking}
              title={
                voiceReady
                  ? "Read this message aloud"
                  : "Voice is unavailable in this browser"
              }
            >
              {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}{" "}
              {speaking ? "Stop" : "Listen"}
            </button>
          </div>
        </div>
        <nav
          className="mission-conversation-choices"
          aria-label="Ask your avatar"
        >
          {choices.map(([key, label, Icon]) => (
            <button
              type="button"
              key={key}
              disabled={busy}
              aria-pressed={topic === key}
              onClick={() => choose(key)}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </nav>
        {topic === "reflect" && onDebrief && (
          <button
            type="button"
            className="mission-open-debrief"
            onClick={onDebrief}
          >
            Write our debrief <ChevronRight size={15} />
          </button>
        )}
      </div>
    </section>
  );
}
export default memo(MissionDialogue);
