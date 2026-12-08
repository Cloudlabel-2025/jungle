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
import AcademyAvatarDialogue from "./AcademyAvatarDialogue";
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
  const [open, setOpen] = useState(false);
  const [lastReply, setLastReply] = useState("");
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
    if (work.state === "ACCEPTED") setOpen(false);
    else if (result) {
      setOpen(true);
      setTopic("status");
      setStep(0);
    }
  }, [resultKey, work.state]);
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
    setLastReply(choices.find((c) => c[0] === next)?.[1] || "Tell me more");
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
  if (!open)
    return (
      <button
        type="button"
        className="mission-avatar-launcher"
        onClick={() => setOpen(true)}
      >
        <MessageCircle size={16} />
        Talk to your avatar
      </button>
    );
  return (
    <AcademyAvatarDialogue
      actor={actor}
      title={dialogue.title}
      text={dialogue.text}
      mood={dialogue.mood}
      reply={lastReply}
      onClose={() => setOpen(false)}
      className="mission-level-dialogue"
      label="Conversation with your avatar"
      actions={
        <>
          {choices
            .filter(([key]) => key !== topic)
            .map(([key, label, Icon]) => (
              <button
                type="button"
                key={key}
                disabled={busy}
                onClick={() => choose(key)}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          <button
            type="button"
            disabled={busy || dialogue.page <= 1}
            onClick={() => setStep((n) => Math.max(0, n - 1))}
          >
            <ChevronLeft size={15} />
            Previous clue
          </button>
          <button
            type="button"
            disabled={busy || dialogue.page >= dialogue.total}
            onClick={() => setStep((n) => n + 1)}
          >
            Tell me more
            <ChevronRight size={15} />
          </button>
          {voiceReady && (
            <button type="button" onClick={listen} aria-pressed={speaking}>
              {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}{" "}
              {speaking ? "Stop" : "Listen"}
            </button>
          )}
          {topic === "reflect" && onDebrief && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onDebrief();
              }}
            >
              Write our debrief
            </button>
          )}
          <button type="button" onClick={() => setOpen(false)}>
            I'll try it
          </button>
        </>
      }
    >
      <p className="academy-milestone-progress">
        Level {work.level} · {dialogue.role}
      </p>
    </AcademyAvatarDialogue>
  );
}
export default memo(MissionDialogue);
