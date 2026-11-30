"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Play, Save, Send, Check, RotateCcw, FolderCode } from "lucide-react";
import { collegeStorageKey } from "@/lib/college-fetch.js";
import { foundationRoleLabels } from "@/lib/academy-foundation.js";
import { mergeTeamFiles } from "@/lib/team-lab-merge.js";
import { repairSubmissionStatus } from "@/lib/academy-submit-status.js";
import CodeFieldErrors, { codeCheckErrors } from "./CodeFieldErrors";
const Editor = dynamic(() => import("./TeamCodeEditor"), { ssr: false });
const Runtime = dynamic(() => import("./FoundationRuntime"), { ssr: false });

export default function FoundationMission({ work, run, busy, staff }) {
  const puzzle = work.puzzle;
  const [files, setFiles] = useState(puzzle?.files || {}),
    [path, setPath] = useState("public/index.html"),
    [explanation, setExplanation] = useState(work.evidence?.explanation || ""),
    [result, setResult] = useState(work.result),
    [dirty, setDirty] = useState(false),
    [notice, setNotice] = useState(""),
    [runtime, setRuntime] = useState(false),
    [conflicts, setConflicts] = useState([]);
  const key = collegeStorageKey(`academy-foundation:${work._id}`),
    latest = useRef(null),
    pending = useRef(false),
    mounted = useRef(true),
    revision = useRef(0);
  const baseVersion = useRef(work.version);
  const baseFiles = useRef(puzzle?.files || {});
  const readOnly = staff || !work.canWork || work.state !== "WORKING";
  const submission = repairSubmissionStatus(result, explanation, busy);
  latest.current = {
    files,
    explanation,
    version: baseVersion.current,
    dirty,
    readOnly,
    busy,
    run,
  };
  useEffect(() => {
    if (work.version !== baseVersion.current && !busy)
      setNotice(
        "The saved task changed in another session. Your local draft is retained. Refresh and inspect the retained draft before merging; it will not overwrite a newer revision automatically.",
      );
  }, [work.version, busy]);
  useEffect(() => {
    mounted.current = true;
    try {
      const draft = JSON.parse(localStorage.getItem(key) || "null");
      if (!readOnly && draft?.files) {
        if (draft.version === work.version) {
          setFiles(draft.files);
          setExplanation(draft.explanation || "");
          setDirty(true);
          setResult(null);
        } else
          setNotice(
            "A draft from an older revision is retained on this device. Load it explicitly to inspect or merge your changes.",
          );
      }
    } catch {}
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!dirty || readOnly) return;
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          files,
          explanation,
          version: baseVersion.current,
          base: baseFiles.current,
        }),
      );
    } catch {
      setNotice(
        "Device storage is unavailable. Use Save progress before leaving.",
      );
    }
    const timer = setTimeout(() => {
      if (
        !latest.current.busy &&
        !pending.current &&
        work.version === baseVersion.current
      )
        send("SAVE_REPAIR");
    }, 8000);
    return () => clearTimeout(timer);
  }, [files, explanation, dirty, readOnly, work.version]);
  function edit(source) {
    revision.current++;
    setFiles((previous) => ({ ...previous, [path]: source }));
    setDirty(true);
    setResult(null);
  }
  async function send(action) {
    const snapshot = latest.current;
    if (snapshot.busy || pending.current || snapshot.readOnly) return;
    pending.current = true;
    const editRevision = revision.current;
    try {
      const response = await snapshot.run({
        action,
        workId: work._id,
        version: snapshot.version,
        files: snapshot.files,
        evidence: { explanation: snapshot.explanation },
      });
      if (!response || !mounted.current) return;
      baseVersion.current = response.work.version;
      baseFiles.current = snapshot.files;
      if (editRevision === revision.current) {
        setDirty(false);
        setResult(response.result || response.work?.result || null);
        try {
          localStorage.removeItem(key);
        } catch {}
        setNotice(
          action === "SAVE_REPAIR"
            ? "Progress saved."
            : action === "SUBMIT"
              ? "Investigation accepted. Opening your next task…"
              : "Checks finished.",
        );
      } else {
        try {
          localStorage.setItem(
            key,
            JSON.stringify({
              files: latest.current.files,
              explanation: latest.current.explanation,
              version: response.work.version,
              base: snapshot.files,
            }),
          );
        } catch {}
        setNotice(
          "Progress saved; your newer edits are still kept on this device.",
        );
      }
    } finally {
      pending.current = false;
    }
  }
  const block = (e) => e.preventDefault();
  const blockShortcut = (e) => {
    if (
      ((e.ctrlKey || e.metaKey) &&
        ["c", "v", "x", "insert"].includes(e.key.toLowerCase())) ||
      (e.shiftKey && ["Insert", "Delete"].includes(e.key))
    )
      e.preventDefault();
  };
  const previewHtml = (files["public/index.html"] || "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<link[^>]+>/gi, "");
  const preview = `<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';img-src data:;base-uri 'none';form-action 'none'"><style>body{background:#10271d;color:#d7e4bc;font:15px system-ui}.row{display:flex;gap:1rem;flex-wrap:wrap}.container{padding:1rem}input,button{font:inherit;padding:.5rem}label{display:block}${files["public/styles.css"] || ""}</style>${previewHtml}`;
  if (!puzzle)
    return <p>Finish the previous task to open this investigation.</p>;
  return (
    <section
      className="foundation-mission"
      aria-label="Individual full-stack investigation"
    >
      <header>
        <span className="eyebrow">
          LEVEL {work.level} / TASK {work.taskIndex + 1} OF 5
        </span>
        <h3>{puzzle.title}</h3>
        <p className="foundation-role">
          {foundationRoleLabels[work.missionRole]}
        </p>
        <p>{puzzle.goal}</p>
        <p>
          Inspect the complete project and reproduce the symptoms. Fault
          locations are not marked. Keep the supplied architecture and test
          contracts.
        </p>
      </header>
      <ul className="academy-checks">
        {puzzle.requirements.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {notice && <p role="status">{notice}</p>}
      {!readOnly && work.version !== baseVersion.current && (
        <section
          className="callout"
          aria-label="Resolve saved revision conflict"
        >
          <p>
            A newer saved revision is available. Your draft remains on this
            device.
          </p>
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              const merged = mergeTeamFiles(
                baseFiles.current,
                files,
                puzzle.files,
              );
              setFiles(merged.files);
              setConflicts(merged.conflicts);
              setDirty(true);
              setResult(null);
              if (!merged.conflicts.length) {
                baseVersion.current = work.version;
                baseFiles.current = puzzle.files;
                setNotice(
                  "Merged non-overlapping changes. Inspect the project and run checks before submitting.",
                );
              } else
                setNotice(
                  "These files have overlapping changes. Compare the saved versions below, edit your draft, then explicitly apply your inspected draft.",
                );
            }}
          >
            Merge latest saved changes
          </button>
          {conflicts.map((file) => (
            <details
              key={file}
              onCopyCapture={block}
              onDragStartCapture={block}
            >
              <summary>Saved version: {file}</summary>
              <pre>{puzzle.files[file]}</pre>
            </details>
          ))}
          {conflicts.length > 0 && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                try {
                  localStorage.setItem(
                    `${key}:before-merge`,
                    JSON.stringify({
                      files,
                      base: baseFiles.current,
                      version: baseVersion.current,
                    }),
                  );
                } catch {}
                baseVersion.current = work.version;
                baseFiles.current = puzzle.files;
                setConflicts([]);
                setDirty(true);
                setNotice(
                  "Your inspected draft now targets the latest revision. Save progress and run checks.",
                );
              }}
            >
              Use my inspected draft on the latest revision
            </button>
          )}
        </section>
      )}
      {notice.includes("older revision") && (
        <button
          className="btn"
          disabled={readOnly || busy}
          onClick={() => {
            try {
              const draft = JSON.parse(localStorage.getItem(key));
              setFiles(draft.files);
              baseFiles.current = draft.base || puzzle.files;
              baseVersion.current = draft.version;
              setExplanation(draft.explanation || "");
              setDirty(true);
              setResult(null);
              setNotice(
                "Recovered the local draft. Inspect it before saving over the current revision.",
              );
            } catch {
              setNotice("The local draft could not be read.");
            }
          }}
        >
          Inspect retained draft
        </button>
      )}
      <div
        className="foundation-workspace"
        onCopyCapture={block}
        onCutCapture={block}
        onPasteCapture={block}
        onDragStartCapture={block}
        onDragOverCapture={block}
        onDropCapture={block}
        onKeyDownCapture={blockShortcut}
        draggable={false}
      >
        <nav
          className="foundation-files"
          aria-label="Investigation project files"
        >
          {Object.keys(files).map((file) => (
            <button
              type="button"
              key={file}
              aria-current={file === path ? "page" : undefined}
              className={
                codeCheckErrors(result?.checks).some(
                  (error) => error.file === file,
                )
                  ? "has-code-error"
                  : undefined
              }
              onClick={() => setPath(file)}
            >
              <FolderCode size={14} />
              {file}
            </button>
          ))}
        </nav>
        <div className="foundation-source">
          <h4>{path}</h4>
          <CodeFieldErrors
            checks={result?.checks}
            file={path}
            id="foundation-code-errors"
            onSelectFile={setPath}
          />
          <Editor
            assessed
            invalid={codeCheckErrors(result?.checks).some(
              (error) => error.file === path,
            )}
            describedBy={
              codeCheckErrors(result?.checks).length > 0
                ? "foundation-code-errors"
                : undefined
            }
            path={path}
            value={files[path] || ""}
            onChange={edit}
            onSave={() => send("SAVE_REPAIR")}
            disabled={readOnly}
          />
        </div>
      </div>
      <details>
        <summary>Screen preview · scripts and network disabled</summary>
        <iframe
          title="Private investigation screen preview"
          sandbox=""
          srcDoc={preview}
          className="academy-repair-preview"
        />
      </details>
      <p>
        Structural checks run safely on saved code. The optional isolated Node
        runner executes the Express API and Mongoose schema tests in your
        browser with disposable memory records. It does not connect to a college
        database.
      </p>
      <button
        className="btn"
        onClick={() => setRuntime((value) => !value)}
        disabled={busy}
      >
        {runtime ? "Close isolated runner" : "Open isolated Node runner"}
      </button>
      {runtime && <Runtime key={work._id} files={files} level={work.level} />}
      {result?.passed && (
        <ul className="academy-checks">
          {result.checks.map((check) => (
            <li
              key={check.label}
              className={check.passed ? "passed" : "failed"}
            >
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
      {!readOnly && (
        <>
          <label>
            What did you investigate and repair?
            <textarea
              aria-invalid={Boolean(
                result?.passed && explanation.trim().length < 30,
              )}
              aria-describedby="foundation-explanation-error"
              rows={3}
              maxLength={2000}
              value={explanation}
              onChange={(e) => {
                revision.current++;
                setExplanation(e.target.value);
                setDirty(true);
              }}
            />
          </label>
          <small
            id="foundation-explanation-error"
            className={
              result?.passed && explanation.trim().length < 30
                ? "field-validation-error"
                : "muted"
            }
          >
            {explanation.trim().length < 30
              ? `Explain your investigation and the repair. ${30 - explanation.trim().length} more characters needed (30 minimum).`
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
              aria-describedby="foundation-submit-status"
              onClick={() => send("SUBMIT")}
            >
              <Send size={16} />
              Complete task {work.taskIndex + 1}
            </button>
          </div>
          <p id="foundation-submit-status" role="status">
            {submission.message}
          </p>
        </>
      )}
    </section>
  );
}
