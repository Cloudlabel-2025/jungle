"use client";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Compass, CornerDownLeft, X } from "lucide-react";
import AvatarPortrait from "./AvatarPortrait";
import { characterFor } from "@/lib/characters";
import { useWorkspace } from "./WorkspaceContext";
import { useWorkspaceRouter } from "./WorkspaceLink";
import { teamHandoffConversation } from "@/lib/team-handoff-conversation.js";
const Portrait = memo(AvatarPortrait);

export function TeamHandoffDetails({ notice, userId }) {
  const groups = new Map();
  for (const task of notice.tasks) {
    const key = task.assignedTo || "paused";
    if (!groups.has(key)) groups.set(key, {name: task.assignedName, tasks: []});
    groups.get(key).tasks.push(task);
  }
  return <div className="team-handoff-assignments" aria-label="Reassigned pending tasks">
    {[...groups].map(([id, group]) => <section key={id} className={id === userId ? "is-yours" : ""}>
      <header><strong>{group.name}{id === userId ? " · You" : ""}</strong><span>{group.tasks.length} {group.tasks.length === 1 ? "task" : "tasks"}</span></header>
      <ul>{group.tasks.map(task => <li key={`${task.kind}:${task.id}`}>{task.title}{task.shared && <small>Shared with the team</small>}</li>)}</ul>
    </section>)}
  </div>;
}

function HandoffBriefing({ item, dismiss, retain }) {
  const {data, act} = useWorkspace();
  const router = useWorkspaceRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [scene, setScene] = useState("hello");
  const [lastReply, setLastReply] = useState("");
  const [thinking, setThinking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [revealed, setRevealed] = useState(0);
  const [turn, setTurn] = useState(0);
  const pause = useRef(null);
  const typingTimer = useRef(null);
  const disposed = useRef(false);
  const notice = item.handoff;
  const character = useMemo(() => characterFor(data.user), [data.user]);
  const dialogue = teamHandoffConversation(notice, data.user.name, data.user._id);
  const line = dialogue[scene];
  const speech = leaving ? "I'm right here with you. Let's keep our team moving!" : line.text;
  const mood = error ? "reassuring" : thinking || saving ? "thinking" : leaving ? "determined" : line.mood;
  const talking = !thinking && !saving && revealed < speech.length;
  useEffect(() => { disposed.current = false; return () => { disposed.current = true; clearTimeout(pause.current); }; }, []);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setRevealed(speech.length); return; }
    setRevealed(0);
    let count = 0;
    const timer = setInterval(() => {
      count = Math.min(count + 2, speech.length);
      setRevealed(count);
      if (count === speech.length) clearInterval(timer);
    }, 30);
    typingTimer.current = timer;
    return () => clearInterval(timer);
  }, [speech, turn]);
  function readNow() { clearInterval(typingTimer.current); setRevealed(speech.length); }
  function reply(choice) {
    if (saving || thinking || leaving) return;
    clearInterval(typingTimer.current);
    if (choice.to === "open" || choice.to === "done") { setLastReply(choice.label); void acknowledge(choice.to === "open"); return; }
    setLastReply(choice.label);
    setThinking(true);
    pause.current = setTimeout(() => { setRevealed(0); setScene(choice.to); setTurn(value => value + 1); setThinking(false); }, 420);
  }
  async function acknowledge(openTasks = false) {
    if (saving) return;
    retain();
    setSaving(true); setError("");
    const result = await act("notifications/read", {ids: [item.id]}, null);
    if (disposed.current) return;
    setSaving(false);
    if (!result) { setError("Could not save your acknowledgement. Please try again."); return; }
    setLeaving(true);
    pause.current = setTimeout(() => { dismiss(item.id); if (openTasks) router.push(item.href); }, 900);
  }
  const popup = <aside className={`team-handoff-companion${talking ? " is-speaking" : ""}${thinking ? " is-listening" : ""}${leaving ? " is-leaving" : ""}`} aria-label="Your avatar's team update" data-emotion={mood}>
    <button className="team-handoff-avatar" aria-label="Talk to your avatar" disabled={saving || thinking || leaving} onClick={() => talking ? readNow() : reply({label:"",to:"checkin"})}>{character ? <Portrait avatar={character.avatar} fullBody profile={false} mood={mood} animated alive talking={talking} alt={`${data.user.name}'s avatar explaining the team update with a ${mood} expression`}/> : <Compass size={64} aria-hidden="true"/>}<span>{talking ? "I'm talking to you…" : "Tap me to talk"}</span></button>
    <div className="team-handoff-chat" onKeyDown={event => {if(event.key === "Escape" && !saving) {event.stopPropagation(); dismiss(item.id);}}}>
      {lastReply && <div className="team-handoff-player-reply" key={`${turn}:${lastReply}`}><small>You</small>{lastReply}</div>}
      <section className="team-handoff-speech">
        <header className="team-handoff-speaker"><span>{character ? `${data.user.name}'s avatar` : "Your crew guide"}<small>{thinking || saving ? "Thinking…" : talking ? "Speaking to you" : "Listening to you"}</small></span><button className="team-handoff-close" aria-label="Dismiss avatar conversation" disabled={saving} onClick={() => dismiss(item.id)}><X size={16}/></button></header>
        <p className="team-handoff-speech-accessible" aria-live="polite" aria-atomic="true">{thinking || saving ? "Your avatar is thinking." : speech}</p>
        {thinking || saving ? <div className="team-handoff-thinking" aria-hidden="true"><i/><i/><i/></div> : <button className="team-handoff-line" aria-label={talking ? "Show full avatar message" : "Avatar message"} onClick={readNow}><span className="team-handoff-line-space" aria-hidden="true">{speech}</span><span aria-hidden="true">{speech.slice(0, revealed)}{talking && <i className="team-handoff-caret"/>}</span></button>}
        {line.tasks?.length > 0 && !thinking && <details className="team-handoff-notebook"><summary>Peek at my {line.tasks.length} transferred tasks</summary><ul>{line.tasks.map(task => <li key={`${task.kind}:${task.id}`}>{task.title}{task.shared ? " · Shared with the team" : ""}</li>)}</ul></details>}
        {error && <p role="alert" className="team-handoff-error">I couldn't save that reply. Please try again—your tasks are safe.</p>}
      </section>
      {!leaving && <div className="team-handoff-actions" aria-label="Reply to your avatar">{line.replies.map(choice => <button className="team-handoff-reply" key={choice.label} disabled={saving || thinking} onClick={() => reply(choice)}><CornerDownLeft size={13}/>{choice.label}</button>)}</div>}
      <span className="team-handoff-keepsake">Team update · Kept in Notifications</span>
    </div>
  </aside>;
  return typeof document === "undefined" ? popup : createPortal(popup, document.body);
}

export default function TeamHandoffNotice({ ready }) {
  const {data} = useWorkspace();
  const [dismissed, setDismissed] = useState([]);
  const [retained, setRetained] = useState(null);
  useEffect(() => { if (!ready) setRetained(null); }, [ready]);
  if (!ready || data?.user.role !== "GAMER") return null;
  const item = retained || data.notifications?.items?.find(item => item.handoff && !item.read && !dismissed.includes(item.id));
  return item ? <HandoffBriefing key={item.id} item={item} retain={() => setRetained(item)} dismiss={id => {setRetained(null);setDismissed(previous => [...previous, id]);}}/> : null;
}
