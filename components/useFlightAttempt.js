"use client";
import { useEffect, useState, useRef } from "react";
import useSavedWork from "./useSavedWork";
import { attemptComplete, firstUnanswered } from "@/lib/final-flight-games.js";
import { researchLinkStatus } from "@/lib/research-thread.js";
import { missionTask, readTaskAnswer } from "@/lib/flight-mission-tasks.js";
import {requireInvestigation,investigationAnswers} from "@/lib/research-investigation.js";

export default function useFlightAttempt({ record, ownerId, now, open, act }) {
  const d = record.data,
    quiz = d.activity.kind === "QUIZ";
  const [answers, setAnswers] = useState(d.draft || {}),
    [board, setBoard] = useState(d.gameState || {});
  const [saved, setSaved] = useState({
    answers: d.draft || {},
    board: d.gameState || {},
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [revising, setRevising] = useState(false);
  const submitting=useRef(false);
  const expired = new Date(now) > new Date(d.deadline),
    complete = attemptComplete(record),
    sealed = quiz && Boolean(d.submittedAt);
  const canWrite =
    open || d.extensions?.some((e) => new Date(now) <= new Date(e.deadline));
  const readOnly = expired || !canWrite || sealed || (complete && !revising);
  const work = useSavedWork({
    value: { answers, board },
    initialValue: { answers: d.draft || {}, board: d.gameState || {} },
    initialVersion: record.version,
    ownerId,
    enabled: !readOnly && !busy,
    endpoint: "/api/week1/program/attempt-save",
    onSaved: setSaved,
    onReconciled: value => { setAnswers(value.answers); setBoard(value.board); },
    attemptStartedAt:d.startedAt,
    submittedAt:d.submittedAt,
    buildBody: (value, version) => ({
      attemptId: record._id,
      attemptVersion: version,
      answers: value.answers,
      gameState: value.board,
    }),
  });
  useEffect(() => work.syncVersion(record.version), [record.version]);
  const visible = expired ? saved.answers : answers,
    state = expired ? saved.board : board;
  const [cursor, setCursor] = useState(() =>
    Math.min(
      d.gameState?.cursor ?? firstUnanswered(d.activity, d.draft),
      Math.max(
        0,
        (quiz ? d.activity.questions.length : d.activity.fields.length) - 1,
      ),
    ),
  );
  const update = (key, value) => {
    if (readOnly || busy) return;
    setAnswers((a) => ({ ...a, [key]: value }));
  };
  const patch = (value) => {
    if (readOnly || busy) return;
    setBoard((s) => ({ ...s, ...value }));
  };
  const move = (index) => {
    if (busy) return;
    setError("");
    // Cursor changes join the existing debounced draft save. Rapid navigation
    // must not enqueue one database transaction per card. Submit/leave flush it.
    setCursor(index);
    if (!readOnly) setBoard(previous => ({ ...previous, cursor: index }));
  };
  const submit = async () => {
    if (busy || submitting.current || !canWrite || sealed) return;
    setError("");
    if(d.activity.kind === "FITNESS" && !expired) {
      const link=researchLinkStatus(board.investigation?.url ?? answers.url,d.originalUrls || [d.originalUrl,d.variant?.sourceUrl]);
      if(!link.valid) { setCursor(d.activity.fields.indexOf("url")); setError(link.message); return; }
    }
    if(!expired && !quiz && !board.investigation) {
      for(const [field,moves] of Object.entries(board.taskDrafts || {})) {
        const task=missionTask(d.activity,d.variant,field);
        if(!task)continue;
        let locked;try{locked=readTaskAnswer(task,answers[field]);}catch{}
        if(JSON.stringify(moves)!==JSON.stringify(locked?.selected||[])) {
          setCursor(d.activity.fields.indexOf(field));
          setError("Your new moves are saved as a draft. Lock this decision before transmitting your flight.");return;
        }
      }
    }
    try {
      let transmission;
      if(board.investigation&&!expired) {
        const investigation=requireInvestigation(board.investigation,d.originalUrls||[d.originalUrl,d.variant?.sourceUrl]);
        const report=investigationAnswers(investigation,d.activity.fields);
        transmission={answers:report,board};setAnswers(report);
      }
      submitting.current=true;
      if(record.day===5) {
        const snapshot=expired?{answers:saved.answers,board:saved.board}:transmission||{answers,board};
        const pending=work.transmit(snapshot,({value,version,base,attemptStartedAt,baseSubmittedAt})=>act("week1/program/attempt-submit",{
          attemptId:record._id,attemptVersion:version,answers:value.answers,gameState:value.board,
          draftBase:{answers:base.answers,gameState:base.board||{}},attemptStartedAt,baseSubmittedAt,
          atomicSubmission:true,useSavedDraft:expired,
        },"Your mission result is saved.",{throwOnError:true,backgroundRefresh:true}));
        setBusy(true);await pending;setRevising(false);return;
      }
      const pending = work.flush(transmission,{force:true});
      setBusy(true);
      await pending;
      const ok = await act(
        "week1/program/attempt-submit",
        {
          attemptId: record._id,
          attemptVersion: work.getVersion(),
          answers: expired ? saved.answers : answers,
          useSavedDraft: true,
        },
        "Your mission result is saved.",
        { throwOnError: true },
      );
      if (!ok)
        throw Error(
          "Submission was not confirmed. Your work is kept here; try again.",
        );
      setRevising(false);
    } catch (e) {
      setError(e.message);
    } finally {
      submitting.current=false;
      setBusy(false);
    }
  };
  const total = quiz ? d.activity.questions.length : d.activity.fields.length;
  const count = quiz
    ? d.activity.questions.filter(
        (q) =>
          Number.isInteger(visible[q.id]) &&
          visible[q.id] >= 0 &&
          visible[q.id] < q.options.length,
      ).length
    : d.activity.fields.filter((k) => k==="url"&&d.activity.kind==="FITNESS" ? researchLinkStatus(visible[k],d.originalUrls||[d.originalUrl,d.variant?.sourceUrl]).valid : String(visible[k] || "").trim()).length;
  return {
    answers: visible,
    state,
    cursor,
    move,
    patch,
    update,
    submit,
    busy,
    error,
    readOnly,
    expired,
    complete,
    sealed,
    count,
    savedCount: quiz ? undefined : d.activity.fields.filter(k => String(saved.answers[k] || "").trim()).length,
    total,
    canWrite,
    revising,
    setRevising,
    status:
      work.status ||
      (d.savedAt ? "Saved mission restored" : "Auto-save active"),
  };
}
