"use client";
import { useEffect, useState, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import LabWorkspace from "./LabWorkspace";
import LabBrowser from "./LabBrowser";
import TeamRepositoryPanel from './TeamRepositoryPanel';
import fetch, { collegeStorageKey } from "@/lib/college-fetch.js";
import { Save, Download, Terminal, RefreshCw } from "lucide-react";
import { recoverTeamDraft } from "@/lib/team-lab-merge.js";
import { canEditProjectFile, projectFileGrant, projectFilePresentation, blockedProjectPaths, permittedProjectDraft } from "@/lib/alumni-file-rules.js";
import { retryWorkBlocked } from "@/lib/academy-retry-client.js";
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
  teamRepository,
  onRegisterSave,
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
  const [fileAccess, setFileAccess] = useState(null),
    [fileTab, setFileTab] = useState("all"),
    [recovery, setRecovery] = useState(null);
  const [fileHint, setFileHint] = useState(null);
  const alumni = projectKey === "alumni-onboarding-v1" || fileAccess?.restricted === true;
  useEffect(() => setIsolated(window.crossOriginIsolated), []);
  useEffect(() => { if (initialPath) setActive(initialPath); }, [initialPath]);
  const key = collegeStorageKey(`academy-draft:${teamId}:${userId}${alumni ? ":alumni-onboarding-v1" : ""}`),
    live = useRef(true);
  const dirty = Boolean(
    files && JSON.stringify(files) !== JSON.stringify(base),
  );
  const draftRef = useRef();
  const presentationCache=useMemo(()=>new Map(),[fileAccess,level,userId]);
  const presentation = path => {
    if(!presentationCache.has(path))presentationCache.set(path,projectFilePresentation(fileAccess,path,level,userId));
    return presentationCache.get(path);
  };
  const editable = path => !staff && !presentation(path).outside && canEditProjectFile(fileAccess, path) && !retryWorkBlocked(projectFileGrant(fileAccess,path)?.workId);
  const openable = path => staff || !presentation(path).outside;
  const fileState = path => openable(path) ? presentation(path).state : "Locked · Unavailable in this level";
  function fileLabel(path) {
    const info=presentation(path);
    return `${info.level ? `Level ${info.level}${info.taskNumber ? ` · Task ${info.taskNumber}` : ""}` : "Shared course file"} · ${info.ownerName} · ${fileState(path)}`;
  }
  function showFileHint(event,path) {
    const rect=event.currentTarget.getBoundingClientRect();
    setFileHint({path,left:Math.max(12,Math.min(rect.right+12,window.innerWidth-332)),top:Math.max(12,Math.min(rect.top,window.innerHeight-100))});
  }
  function selectFileTab(tab) {
    setFileTab(tab);
    setFileHint(null);
    const matches = path => matchesFileTab(path,tab);
    if (!matches(active) || !openable(active)) setActive(Object.keys(files).sort().find(path => matches(path) && openable(path)) || "");
  }
  function matchesFileTab(path,tab=fileTab) {
    if (!fileAccess?.restricted || tab === "all") return true;
    if (tab === "current") return presentation(path).level === level;
    return (projectFileGrant(fileAccess,path)?.userId === userId) === (tab === "mine");
  }
  function retainRecovery(draft) {
    setRecovery(draft);
    try { sessionStorage.setItem(`${key}:recovery`, JSON.stringify(draft)); } catch {}
  }
  function acceptFiles(next) {
    const blocked = blockedProjectPaths(fileAccess, files, next);
    if (staff || blocked.length) throw Error(`Read-only files cannot be changed: ${blocked.join(", ") || "staff view"}. Your terminal edits remain in the private runtime; only assigned files can be imported.`);
    setFiles(next);
  }
  draftRef.current = { base, files, version, dirty, conflicts };
  const loadRef = useRef();
  loadRef.current = load;
  useEffect(() => {
    // Re-check authoritative ownership after returning to the lab. A handoff or
    // staff decision can revoke editing without changing this browser's draft.
    const refresh = () => { if (!document.hidden) loadRef.current?.(); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [teamId, userId, projectKey, key, level]);
  async function load() {
    setBusy(true);
    try {
      const r = await fetch(
        `/api/academy?view=project&teamId=${encodeURIComponent(teamId)}&level=${level}`,
        { cache: "no-store" },
      );
      const result = await r.json();
      if (!r.ok) throw Error(result.error);
      if (!live.current) return;
      setFileAccess({...result.fileAccess,teamRepository:result.teamRepository});
      const allowed = path => staff || !projectFilePresentation(result.fileAccess,path,level,userId).outside;
      setActive(path => Object.hasOwn(result.files,path) && allowed(path) ? path :
        Object.keys(result.files).sort().find(p => allowed(p) && canEditProjectFile(result.fileAccess,p)) || Object.keys(result.files).sort().find(allowed) || "");
      if (dirty) {
        const merged = recoverTeamDraft(
          { base, files, conflicts },
          result.files,
        );
        if (blockedProjectPaths(result.fileAccess, result.files, merged.files).length) retainRecovery({ files: merged.files, version });
        setFiles(permittedProjectDraft(result.fileAccess, result.files, merged.files));
        setConflicts(merged.conflicts.filter(path => canEditProjectFile(result.fileAccess, path)));
      } else {
        setFiles(result.files);
        setConflicts([]);
      }
      setBase(result.files);
      setVersion(result.version);
      setError("");
      try {
        const loadedKey = collegeStorageKey(`academy-draft:${teamId}:${userId}${result.fileAccess?.restricted || alumni ? ":alumni-onboarding-v1" : ""}`);
        const retained = JSON.parse(sessionStorage.getItem(`${loadedKey}:recovery`) || "null");
        if (retained?.files) setRecovery(retained);
        const draft = JSON.parse(sessionStorage.getItem(loadedKey) || "null");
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
  }, [teamId, userId, projectKey, key, level]);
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
  useEffect(()=>{
    onRegisterSave?.(()=>save(true));
    return ()=>onRegisterSave?.(null);
  },[onRegisterSave,files,base,version,busy,conflicts,fileAccess,staff]);
  async function save(forSubmission=false) {
    const strict=forSubmission===true;
    if (staff || busy || conflicts.length) { if(strict)throw Error('Finish loading or resolve the team changes in Code Lab before handing in.'); return; }
    if (!dirty) return true;
    const blocked = blockedProjectPaths(fileAccess, base, files);
    if (blocked.length) { const message=`Read-only files cannot be changed: ${blocked.join(", ")}. Download your draft for recovery and load team changes.`; setError(message); if(strict)throw Error(message); return; }
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/academy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_PROJECT",
          level,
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
      return true;
    } catch (e) {
      setError(e.message);
      if(strict)throw e;
    } finally {
      setBusy(false);
    }
  }
  async function download(source = files) {
    try {
      const { zipSync, strToU8 } = await import("fflate"),
        blob = new Blob([
          zipSync(
            Object.fromEntries(
              Object.entries(source).map(([p, s]) => [p, strToU8(s)]),
            ),
          ),
        ]),
        href = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = href;
      link.download = `${alumni ? "alumni-portal" : "camp-hub"}-v${version}${dirty ? "-draft" : ""}.zip`;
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
          <h3>{alumni ? "Alumni portal" : "Camp Hub"} · shared project</h3>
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
          <button className="btn" disabled={!files} onClick={() => download()}>
            <Download size={16} />
            Download project
          </button>
          {!staff && !onRegisterSave && (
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
      {recovery && (
        <div className="callout" role="status">
          <p>A recovery copy of your earlier draft is retained. Read-only files stay at the saved team version.</p>
          <button className="btn" onClick={() => download(recovery.files)}>Download recovery draft</button>
        </div>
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
              if (blockedProjectPaths(fileAccess, base, merged.files).length) retainRecovery(restore);
              setFiles(permittedProjectDraft(fileAccess, base, merged.files));
              setConflicts(merged.conflicts.filter(path => editable(path)));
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
        <LabWorkspace storageKey={`project:${userId}`} panels={[{id:"files",label:"Files",selector:".academy-code-layout nav"},{id:"editor",label:"Editor",selector:".academy-code-editor"},{id:"output",label:"Output",selector:".academy-browser-panel"},...(isolated?[{id:"terminal",label:"Terminal",selector:".team-terminal"}]:[])]} flatten={[".academy-code-layout"]}>
          <div className="academy-code-layout">
            <nav aria-label="Project files" onScroll={() => setFileHint(null)}>
              {fileAccess?.restricted && (
                <div className="button-row academy-file-tabs" aria-label="File access">
                  <button className={`btn${fileTab === "all" ? " primary" : ""}`} type="button" aria-pressed={fileTab === "all"} onClick={() => selectFileTab("all")}>All project files</button>
                  <button className={`btn${fileTab === "current" ? " primary" : ""}`} type="button" aria-pressed={fileTab === "current"} onClick={() => selectFileTab("current")}>Current level · {level}</button>
                  <button className={`btn${fileTab === "mine" ? " primary" : ""}`} type="button" aria-pressed={fileTab === "mine"} onClick={() => selectFileTab("mine")}>My files</button>
                  <button className={`btn${fileTab === "team" ? " primary" : ""}`} type="button" aria-pressed={fileTab === "team"} onClick={() => selectFileTab("team")}>Team files · Read only</button>
                </div>
              )}
              {Object.keys(files)
                .filter(path => matchesFileTab(path))
                .sort()
                .map((path) => (
                  <button
                    key={path}
                    className={`academy-project-file${presentation(path).outside ? " is-other-level" : ""}${presentation(path).mine && !presentation(path).outside ? " is-owned" : ""}`}
                    aria-label={`${path} · ${fileLabel(path)}`}
                    onMouseEnter={event => showFileHint(event,path)}
                    onMouseLeave={() => setFileHint(null)}
                    onFocus={event => showFileHint(event,path)}
                    onBlur={() => setFileHint(null)}
                    aria-current={active === path ? "page" : undefined}
                    aria-disabled={!openable(path) || undefined}
                    onClick={() => { if (openable(path)) setActive(path); }}
                  >
                    <span className="academy-project-file-path">{path}</span>
                  </button>
                ))}
              {!staff && (fileAccess?.restricted === false || (fileTab !== "team" && fileAccess?.grants.some(g => g.writable))) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!editable(newPath)) { setError("Create supporting files only in your assigned locations shown below."); return; }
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
                      placeholder="Use an assigned supporting-file location"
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
              <p role="status"><strong>{active}</strong> · {fileLabel(active)}{editable(active) ? " · Editable" : ""}</p>
              {!openable(active) || !active ? <p className="callout">This file is locked. Open a current Level {level} file to continue.</p> : <Editor
                path={active}
                value={files[active] || ""}
                disabled={!editable(active) || busy}
                onChange={(value) => { if (editable(active)) setFiles((old) => ({ ...old, [active]: value })); }}
                onSave={save}
              />}
            </div>
          </div>
          {isolated && (
            <Runtime
              alumni={alumni}
              files={files}
              setFiles={acceptFiles}
              notify={(message) => setError(message)}
              onPreview={setPreview}
            />
          )}
          <section className="academy-browser-panel"><LabBrowser title={alumni ? "Alumni portal application preview" : "Camp Hub application preview"} src={preview}/></section>
        </LabWorkspace>
      )}
      {level>=3&&<TeamRepositoryPanel repository={teamRepository??fileAccess?.teamRepository} compact/>}
      {files&&<>
          {fileAccess?.restricted && !staff && (
            <section aria-label="Your supporting-file locations">
              <h4>Your supporting files</h4>
              <p>Open current-level files only. Teammates’ files, submitted and accepted files are read-only. Edit files belonging to your working tasks. Blurred files are locked.</p>
              {fileAccess.grants.filter(g => g.userId === userId && g.writable && g === projectFileGrant(fileAccess, active)).map(g => <p key={g.workId}><strong>{g.assignmentId}</strong> · Supporting folders: {g.prefixes.join(", ")} · Extra tests: {g.testPrefixes.map(p => `${p}NAME.test.js`).join(", ")}</p>)}
            </section>
          )}
          <p>
            {level < 5 && !alumni && (
              <>
                For Levels 3–4, open <code>/camp.html</code> on your Vite
                preview to build with plain HTML, CSS, Bootstrap and JavaScript.
                Convert the prototype into React components in Level 5.{" "}
              </>
            )}
            Run <code>{alumni ? "npm install --ignore-scripts" : "npm install"}</code>, <code>npm run api</code> and{" "}
            <code>npm run dev</code> in separate terminals. Use{" "}
            <code>npm test</code> for HTTP tests. Add your own boundary and security tests.
            {alumni ? " Run npm run test:mongo in a disposable local/CI environment for real MongoDB persistence; browser tests cannot verify it. See README.md and COURSE_REQUIREMENTS.md." : " MongoDB may require a private local environment; see README."}
          </p>
      {!isolated&&<a className="btn" href={`/code-studio?workspace=academy&level=${level}&team=${encodeURIComponent(teamId)}`} target="_blank" rel="noopener noreferrer">Open full Node.js coding studio</a>}
      </>}
      {fileHint && <div role="tooltip" className="academy-file-hint" style={{left:fileHint.left,top:fileHint.top}}>
        <strong>{fileLabel(fileHint.path).split(" · ").slice(0,presentation(fileHint.path).taskNumber ? 2 : 1).join(" · ")}</strong>
        <span>{presentation(fileHint.path).ownerName}</span>
        <span>{fileState(fileHint.path)}</span>
      </div>}
    </section>
  );
}
