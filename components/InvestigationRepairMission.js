"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Play, Save, Send, Check, RotateCcw } from "lucide-react";
import { collegeStorageKey } from "@/lib/college-fetch.js";
import { repairSubmissionStatus } from "@/lib/academy-submit-status.js";
import CodeFieldErrors, { codeCheckErrors } from "./CodeFieldErrors";
import MissionDialogue from "./MissionDialogue";
import useAcademyInputSignals from "./useAcademyInputSignals";
const Editor = dynamic(() => import("./TeamCodeEditor"), {
  ssr: false,
  loading: () => <p>Opening the Code Lab editor…</p>,
});

export default function InvestigationRepairMission({
  work,
  run,
  busy,
  staff,
  player,
  cue,
}) {
  const debriefRef = useRef(null);
  const [source, setSource] = useState(work.puzzle.source || ""),
    [explanation, setExplanation] = useState(work.evidence?.explanation || ""),
    [result, setResult] = useState(work.result),
    [dirty, setDirty] = useState(false),
    [notice, setNotice] = useState("");
  const sealed = staff || !work.canWork || work.state !== "WORKING";
  const reportInput = useAcademyInputSignals(work, !sealed);
  const submission = repairSubmissionStatus(result, explanation, busy);
  const draftKey = collegeStorageKey(`academy-investigation:${work._id}`);
  useEffect(() => {
    if (sealed) return;
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) || "null");
      if (draft?.version === work.version && typeof draft.source === "string") {
        setSource(draft.source);
        setExplanation(draft.explanation || "");
        setDirty(true);
        setResult(null);
        return;
      }
      const oldKey = collegeStorageKey(`academy-repair:${work._id}`),
        old = JSON.parse(sessionStorage.getItem(oldKey) || "null");
      if (old?.version === work.version && old.answers) {
        setNotice("Restoring your saved repair draft into Code Lab…");
        run({
          action: "SAVE_REPAIR",
          workId: work._id,
          version: work.version,
          answers: old.answers,
          evidence: { explanation: old.explanation || "" },
        }).then((response) => {
          if (response) sessionStorage.removeItem(oldKey);
          else
            setNotice(
              "Your earlier local draft is retained. Refresh the level before restoring it.",
            );
        });
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (!dirty || sealed) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ version: work.version, source, explanation }),
      );
    } catch {}
  }, [source, explanation, dirty, sealed, draftKey, work.version]);
  async function send(action) {
    const response = await run({
      action,
      workId: work._id,
      version: work.version,
      source,
      evidence: { explanation },
    });
    if (response) {
      try {
        sessionStorage.removeItem(draftKey);
      } catch {}
      setDirty(false);
      setResult(response.result || response.work?.result);
    }
  }
  const block = (event) => {
    if (!event.target.closest?.(".team-code-editor")) event.preventDefault();
  };
  const key = (event) => {
    if (event.target.closest?.(".team-code-editor")) return;
    if (
      ((event.ctrlKey || event.metaKey) &&
        ["c", "v", "x", "insert"].includes(event.key.toLowerCase())) ||
      (event.shiftKey && event.key === "Insert")
    )
      event.preventDefault();
  };
  const preview = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><style>body{font:16px system-ui;color:#d7e4bc;background:#10271d;padding:20px}input,button{font:inherit;padding:8px;margin:8px}label,output{display:block}</style></head><body>${source}</body></html>`;
  return (
    <section
      className="academy-investigation-lab"
      aria-label="Level 1 Code Lab investigation"
    >
      {!staff && (
        <MissionDialogue
          work={work}
          player={player}
          result={result}
          busy={busy}
          explanation={explanation}
          cue={cue}
          onDebrief={() => debriefRef.current?.focus()}
        />
      )}
      {staff && (
        <header>
          <span className="eyebrow">CODE LAB / FIND AND REPAIR</span>
          <h3>{work.puzzle.title}</h3>
          <p>{work.puzzle.goal}</p>
          <p>
            Inspect the whole file and its preview. Two lines were removed, and
            their positions are not marked. Find what is broken and type your
            repairs into the editor.
          </p>
        </header>
      )}
      <ol className="academy-repair-steps">
        <li>1. Investigate the file</li>
        <li>2. Repair and run checks</li>
        <li>3. Explain your change</li>
        <li>4. Submit repair</li>
      </ol>
      {work.puzzle.requirements?.length > 0 && (
        <details className="field-guide-basics">
          <summary>Expected screen specification</summary>
          <ul>
            {work.puzzle.requirements.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </details>
      )}
      {notice && <p role="status">{notice}</p>}
      <div className="academy-investigation-panels">
        <section aria-label="Investigation source file">
          <h4>camp.html</h4>
          <CodeFieldErrors
            checks={result?.checks}
            file="camp.html"
            id="investigation-code-errors"
          />
          <div
            className="academy-investigation-editor"
            draggable={false}
            onCopyCapture={block}
            onCutCapture={block}
            onPasteCapture={block}
            onDropCapture={block}
            onDragStartCapture={block}
            onDragOverCapture={block}
            onKeyDownCapture={key}
          >
            <Editor
              assessed
              onAssessmentSignal={reportInput}
              invalid={codeCheckErrors(result?.checks).length > 0}
              describedBy={
                codeCheckErrors(result?.checks).length > 0
                  ? "investigation-code-errors"
                  : undefined
              }
              path="camp.html"
              value={source}
              disabled={sealed || busy}
              onSave={() => send("SAVE_REPAIR")}
              onChange={(value) => {
                setSource(value);
                setDirty(true);
                setResult(null);
              }}
            />
          </div>
          <small>
            Type your own changes. Copy, paste and dragging are disabled for
            this assessed task.
          </small>
        </section>
        <section>
          <h4>Screen preview</h4>
          <iframe
            title="Investigation screen preview"
            sandbox=""
            srcDoc={preview}
            className="academy-repair-preview"
          />
        </section>
      </div>
      {result?.passed && (
        <ul className="academy-checks">
          {result.checks.map((check, index) => (
            <li key={index} className={check.passed ? "passed" : "failed"}>
              {check.passed ? <Check size={16} /> : <RotateCcw size={16} />}{" "}
              <span>
                {check.label}
                {!check.passed && check.message && (
                  <small style={{ display: "block" }}>{check.message}</small>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!sealed && (
        <>
          <label>
            Explain one repair
            <textarea
              ref={debriefRef}
              disabled={busy}
              aria-invalid={Boolean(
                result?.passed && explanation.trim().length < 30,
              )}
              aria-describedby="investigation-explanation-error"
              rows={3}
              value={explanation}
              maxLength={2000}
              onChange={(event) => {
                setExplanation(event.target.value);
                setDirty(true);
              }}
              placeholder="What was missing, how did you find it, and what does your repair change?"
            />
          </label>
          <small
            id="investigation-explanation-error"
            className={
              result?.passed && explanation.trim().length < 30
                ? "field-validation-error"
                : "muted"
            }
          >
            {explanation.trim().length < 30
              ? `Explain what you repaired and why. ${30 - explanation.trim().length} more characters needed (30 minimum).`
              : "Explanation requirement met."}
          </small>
          <div className="button-row">
            <button
              className="btn"
              disabled={busy}
              onClick={() => send("SAVE_REPAIR")}
            >
              <Save size={16} />
              {dirty ? "Save my progress" : "Save progress"}
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => send("RUN_REPAIR")}
            >
              <Play size={16} />
              Run checks
            </button>
            <button
              className="btn primary"
              disabled={!submission.ready}
              aria-describedby="investigation-submit-status"
              onClick={() => send("SUBMIT")}
            >
              <Send size={16} />
              Complete repair
            </button>
          </div>
          <p
            id="investigation-submit-status"
            className="academy-repair-hint"
            role="status"
          >
            {submission.message}
          </p>
        </>
      )}
    </section>
  );
}
