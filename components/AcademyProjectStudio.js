"use client";
import { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import fetch, { collegeStorageKey } from "@/lib/college-fetch.js";
import { Save, Download, Terminal, RefreshCw } from "lucide-react";
import { recoverTeamDraft } from "@/lib/team-lab-merge.js";
const Editor = dynamic(() => import("./TeamCodeEditor"), {
  ssr: false,
  loading: () => <p>Opening editor…</p>,
});
const Runtime = dynamic(() => import("./TeamNodeRuntime"), {
  ssr: false,
  loading: () => <p>Opening Node.js tools…</p>,
});

export default function AcademyProjectStudio({
  teamId,
  userId,
  staff,
  onSaved,
  level = 5,
  projectKey = "legacy",
  initialPath,
}) {
  const [files, setFiles] = useState(null),
    [base, setBase] = useState(null),
    [version, setVersion] = useState(0),
    [active, setActive] = useState(initialPath || (projectKey === "alumni-onboarding-v1" || level >= 5 ? "src/App.jsx" : "camp.html")),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [terminal, setTerminal] = useState(false),
    [preview, setPreview] = useState(""),
    [restore, setRestore] = useState(null),
    [newPath, setNewPath] = useState("");
  const [isolated, setIsolated] = useState(false);
  const [conflicts, setConflicts] = useState([]);
  useEffect(() => setIsolated(window.crossOriginIsolated), []);
  useEffect(() => { if (initialPath) setActive(initialPath); }, [initialPath]);
  const key = collegeStorageKey(`academy-draft:${teamId}:${userId}${projectKey === "alumni-onboarding-v1" ? `:${projectKey}` : ""}`),
    live = useRef(true);
  const dirty = Boolean(
    files && JSON.stringify(files) !== JSON.stringify(base),
  );
  const draftRef = useRef();
  draftRef.current = { base, files, version, dirty, conflicts };
  async function load() {
    setBusy(true);
    try {
      const r = await fetch(
        `/api/academy?view=project&teamId=${encodeURIComponent(teamId)}`,
        { cache: "no-store" },
      );
      const result = await r.json();
      if (!r.ok) throw Error(result.error);
      if (!live.current) return;
      if (dirty) {
        const merged = recoverTeamDraft(
          { base, files, conflicts },
          result.files,
        );
        setFiles(merged.files);
        setConflicts(merged.conflicts);
      } else {
        setFiles(result.files);
        setConflicts([]);
      }
      setBase(result.files);
      setVersion(result.version);
      setError("");
      try {
        const draft = JSON.parse(sessionStorage.getItem(key) || "null");
        if (
          draft?.files &&
          JSON.stringify(draft.files) !== JSON.stringify(result.files)
        )
          setRestore(draft);
      } catch {}
    } catch (e) {
      if (live.current) setError(e.message);
    } finally {
      if (live.current) setBusy(false);
    }
  }
  useEffect(() => {
    live.current = true;
    load();
    return () => {
      live.current = false;
      const draft = draftRef.current;
      if (draft?.dirty && !staff)
        try {
          sessionStorage.setItem(key, JSON.stringify(draft));
        } catch {}
    };
  }, [teamId]);
  useEffect(() => {
    if (!dirty || staff) return;
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({ files, base, version, conflicts }),
        );
      } catch {}
    }, 500);
    return () => clearTimeout(timer);
  }, [files, base, version, conflicts, dirty, staff, key]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function save() {
    if (busy || !dirty || conflicts.length) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/academy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_PROJECT",
          teamId,
          files,
          version,
        }),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error);
      setVersion(result.version);
      setBase(files);
      sessionStorage.removeItem(key);
      onSaved?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    try {
      const { zipSync, strToU8 } = await import("fflate"),
        blob = new Blob([
          zipSync(
            Object.fromEntries(
              Object.entries(files).map(([p, s]) => [p, strToU8(s)]),
            ),
          ),
        ]),
        href = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = href;
      link.download = `${projectKey === "alumni-onboarding-v1" ? "alumni-portal" : "camp-hub"}-v${version}${dirty ? "-draft" : ""}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <section className="academy-studio" aria-label="Full-stack project studio">
      <header>
        <div>
          <h3>{projectKey === "alumni-onboarding-v1" ? "Alumni portal" : "Camp Hub"} · shared project</h3>
          <p>
            Shared source for your Phase 2 missions. Version {version}
            {dirty ? " · Unsaved local changes" : " · Saved"}.
          </p>
        </div>
        <div className="button-row">
          <button className="btn" disabled={busy} onClick={load}>
            <RefreshCw size={16} />
            {dirty ? "Merge latest team changes" : "Load team changes"}
          </button>
          <button className="btn" disabled={!files} onClick={download}>
            <Download size={16} />
            Download project
          </button>
          {!staff && (
            <button
              className="btn primary"
              disabled={!dirty || busy || conflicts.length > 0}
              onClick={save}
            >
              <Save size={16} />
              {busy ? "Saving…" : "Save my contribution"}
            </button>
          )}
        </div>
      </header>
      {error && (
        <p role="alert" className="academy-error">
          {error} Your local draft is retained. If the team version changed,
          download your draft before reloading and merge it with the newer code.
        </p>
      )}
      {restore && (
        <div className="callout">
          <p>
            A saved local draft is available from version {restore.version}.
          </p>
          <button
            className="btn"
            onClick={() => {
              const merged = recoverTeamDraft(
                {
                  base: restore.base || {},
                  files: restore.files,
                  conflicts: restore.conflicts || [],
                },
                base,
              );
              setFiles(merged.files);
              setConflicts(merged.conflicts);
              setRestore(null);
            }}
          >
            Restore local draft for merging
          </button>
          <button
            className="btn"
            onClick={() => {
              sessionStorage.removeItem(key);
              setRestore(null);
            }}
          >
            Keep saved team code
          </button>
        </div>
      )}
      {conflicts.length > 0 && (
        <section className="academy-error">
          <h4>Resolve overlapping edits before saving</h4>
          <p>
            Your draft and the team changed the same files. Inspect each file
            and explicitly choose the version to keep; edit it further before
            saving if needed.
          </p>
          {conflicts.map((path) => (
            <div key={path}>
              <strong>{path}</strong>
              <div className="button-row">
                <button
                  className="btn"
                  onClick={() => {
                    setActive(path);
                    setConflicts((old) => old.filter((p) => p !== path));
                  }}
                >
                  Keep my edited version
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    setFiles((old) => {
                      const next = { ...old };
                      if (base[path] === undefined) delete next[path];
                      else next[path] = base[path];
                      return next;
                    });
                    setConflicts((old) => old.filter((p) => p !== path));
                  }}
                >
                  Use team version
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
      {files && (
        <>
          <div className="academy-code-layout">
            <nav aria-label="Project files">
              {Object.keys(files)
                .sort()
                .map((path) => (
                  <button
                    key={path}
                    aria-current={active === path ? "page" : undefined}
                    onClick={() => setActive(path)}
                  >
                    {path}
                  </button>
                ))}
              {!staff && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newPath && !Object.hasOwn(files, newPath)) {
                      setFiles({ ...files, [newPath]: "" });
                      setActive(newPath);
                      setNewPath("");
                    }
                  }}
                >
                  <label>
                    New file
                    <input
                      value={newPath}
                      onChange={(e) => setNewPath(e.target.value)}
                      placeholder="src/features/Notes.jsx"
                      maxLength={120}
                    />
                  </label>
                  <button className="btn" type="submit">
                    Add file
                  </button>
                </form>
              )}
            </nav>
            <div className="academy-code-editor">
              <Editor
                path={active}
                value={files[active] || ""}
                disabled={staff || busy}
                onChange={(value) =>
                  setFiles((old) => ({ ...old, [active]: value }))
                }
                onSave={save}
              />
            </div>
          </div>
          <p>
            {level < 5 && projectKey !== "alumni-onboarding-v1" && (
              <>
                For Levels 3–4, open <code>/camp.html</code> on your Vite
                preview to build with plain HTML, CSS, Bootstrap and JavaScript.
                Convert the prototype into React components in Level 5.{" "}
              </>
            )}
            Run <code>{projectKey === "alumni-onboarding-v1" ? "npm install --ignore-scripts" : "npm install"}</code>, <code>npm run api</code> and{" "}
            <code>npm run dev</code> in separate terminals. Use{" "}
            <code>npm test</code> for HTTP tests. Add your own boundary and security tests.
            {projectKey === "alumni-onboarding-v1" ? " Run npm run test:mongo in a disposable local/CI environment for real MongoDB persistence; browser tests cannot verify it. See README.md and COURSE_REQUIREMENTS.md." : " MongoDB may require a private local environment; see README."}
          </p>
          {isolated ? (
            <button className="btn" onClick={() => setTerminal(!terminal)}>
              <Terminal size={16} />
              {terminal
                ? "Close terminal tools"
                : "Open Node.js terminal & preview"}
            </button>
          ) : (
            <a
              className="btn"
              href={`/code-studio?workspace=academy&level=${level}&team=${encodeURIComponent(teamId)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open full Node.js coding studio ↗
            </a>
          )}
          {terminal && (
            <Runtime
              alumni={projectKey === "alumni-onboarding-v1"}
              files={files}
              setFiles={staff ? () => {} : setFiles}
              notify={(message) => setError(message)}
              onPreview={setPreview}
            />
          )}
          {preview && (
            <iframe
              title={projectKey === "alumni-onboarding-v1" ? "Alumni portal application preview" : "Camp Hub application preview"}
              src={preview}
              sandbox="allow-scripts allow-forms allow-same-origin"
              className="academy-app-preview"
            />
          )}
        </>
      )}
    </section>
  );
}
