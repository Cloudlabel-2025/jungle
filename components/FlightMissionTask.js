"use client";
import { useEffect, useState } from "react";
import { Check, ArrowRight, RotateCcw, Route, Target, Layers } from "lucide-react";
import { readTaskAnswer, taskAnswer, quizOptionOrder, displayTaskAnswer } from "@/lib/flight-mission-tasks.js";

export default function FlightMissionTask({ task, value, game, field, seed }) {
  let restored;
  try { restored = readTaskAnswer(task, value); } catch {}
  const pending = game.state?.taskDrafts?.[field];
  const [selected, setSelected] = useState(pending?.filter(i=>task.options[i]) || restored?.selected || []);
  useEffect(()=>{const moves=game.state?.taskDrafts?.[field];setSelected(moves?.filter(i=>task.options[i]) || restored?.selected || []);},[value,game.state?.taskDrafts?.[field]]);
  const ordering = task.type === "order", multi = task.type === "multi";
  const ready = ordering ? selected.length === task.options.length : selected.length === (multi ? task.correct.length : 1);
  const recorded = restored && JSON.stringify(restored.selected) === JSON.stringify(selected);
  const disabled = game.readOnly || game.busy;
  const remember = next => {setSelected(next);game.patch?.({taskDrafts:{...game.state?.taskDrafts,[field]:next}});};
  const choose = i => {
    if (disabled) return;
    remember(ordering ? selected.includes(i) ? selected : [...selected, i] : multi ? selected.includes(i) ? selected.filter(n=>n!==i) : selected.length < task.correct.length ? [...selected,i] : selected : [i]);
  };
  const order = quizOptionOrder({options:task.options}, field.length, `${seed}:${task.id}`);
  return <div className={`mission-task ${ordering ? "is-route" : "is-decision"}`}>
    <div className="mission-task-brief"><span>{ordering?<Route size={18}/>:multi?<Layers size={18}/>:<Target size={18}/>} {ordering?"BUILD A ROUTE":multi?`PACK ${task.correct.length} CARDS`:"MAKE YOUR CALL"}</span><p>{task.prompt}</p><small>{task.context}</small></div>
    {ordering && <ol className="mission-route" aria-label="Your ordered test route">{task.options.map((_,n)=><li key={n} className={selected[n]!==undefined?"is-placed":""}><span>{n+1}</span>{selected[n]!==undefined?<strong>{task.options[selected[n]]}</strong>:<small>Awaiting your move</small>}</li>)}</ol>}
    <div className="mission-card-tray" role="group" aria-label={ordering?"Available moves":task.title}>{order.map((i,n)=><button key={i} type="button" aria-pressed={selected.includes(i)} disabled={disabled || (ordering && selected.includes(i))} onClick={()=>choose(i)}><span className="mission-card-symbol">{selected.includes(i)?<Check size={20}/>:ordering?<Route size={20}/>:String.fromCharCode(65+n)}</span><span>{task.options[i]}</span>{ordering&&<ArrowRight size={17}/>}</button>)}</div>
    <div className="mission-task-controls">{(ordering||multi)&&<button type="button" className="finale-text-button" disabled={disabled||!selected.length} onClick={()=>remember(ordering?selected.slice(0,-1):[])}><RotateCcw size={14}/>{ordering?"Undo last move":"Clear kit"}</button>}<small role="status">{recorded?"Decision recorded · you can revise it":ordering?`${selected.length}/${task.options.length} moves placed`:multi?`${selected.length}/${task.correct.length} cards packed`:"Choose a card, then lock your decision"}</small><button type="button" className="finale-button" disabled={disabled||!ready||recorded} onClick={()=>game.update(field,taskAnswer(task,selected))}><Check size={16}/>{recorded?"Decision locked":ordering?"Launch this route":"Lock decision"}</button></div>
    {value&&!restored && <details className="mission-legacy"><summary>Your saved written response</summary><p>{displayTaskAnswer(value)}</p><small>Kept until you lock a new decision for this checkpoint.</small></details>}
  </div>;
}
