"use client";
import { useState, useEffect, useRef } from "react";
import AcademyStars from "./AcademyStars";
import CrewStatus from "./CrewStatus";
import PhaseTwoFieldGuide from "./PhaseTwoFieldGuide";
import InvestigationRepairMission from "./InvestigationRepairMission";
import FoundationMission from "./FoundationMission";
import FoundationPanel from "./FoundationPanel";
import AcademyInputSignals from "./AcademyInputSignals";
import useAcademyInputSignals from "./useAcademyInputSignals";
import {
  inputEventSignal,
  inputPolicyMessage,
} from "@/lib/assessed-input-policy.js";
import MissionDialogue from "./MissionDialogue";
import AcademyRewardPanel from "./AcademyRewardPanel";
import AcademyLevelReviewPanel from "./AcademyLevelReviewPanel";
import AcademyRetryCompanion from "./AcademyRetryCompanion";
import AcademyMilestoneCompanion from "./AcademyMilestoneCompanion";
import useRetryDiscard from "./useRetryDiscard";
import { retryWorkBlocked } from "@/lib/academy-retry-client.js";
import { preferredAcademyWork } from "@/lib/academy-navigation.js";
import { teamFoundationVersion } from "@/lib/academy-foundation.js";
import { draftIdentity, readFoundationDraft } from "@/lib/foundation-drafts.js";
import Link from "./WorkspaceLink";
import dynamic from "next/dynamic";
import fetch, { collegeStorageKey } from "@/lib/college-fetch.js";
import {
  academyApi,
  acknowledgeAcademyWork,
  freshAcademySnapshot,
  refreshAfterAcademyAction,
} from "@/lib/academy-client.js";
import {
  Code2,
  Play,
  Check,
  Lock,
  ArrowRight,
  BookOpen,
  ShieldCheck,
  Download,
  RotateCcw,
  Cog,
  ListChecks,
  Users,
  History,
  Trophy,
} from "lucide-react";
const Studio = dynamic(() => import("./AcademyProjectStudio"), {
  loading: () => <p>Opening project studio…</p>,
});
const Editor = dynamic(() => import("./TeamCodeEditor"), { ssr: false });
async function api(query = "", body) {
  return academyApi(query, body);
}

function SourceReview({
  teamId,
  workId,
  eventId,
  archived = false,
  onInspect,
}) {
  const [opened, setOpened] = useState(false);
  const [source, setSource] = useState(null),
    [path, setPath] = useState(""),
    [devicePath, setDevicePath] = useState(""),
    [error, setError] = useState("");
  async function load() {
    try {
      const r = await api(
        `?view=submission&teamId=${encodeURIComponent(teamId)}&workId=${encodeURIComponent(workId)}${eventId ? `&eventId=${encodeURIComponent(eventId)}` : ""}`,
      );
      if (archived) {
        if (r.deviceDraft) {
          try {
            const local = await readFoundationDraft(
              draftIdentity({
                scope: collegeStorageKey("foundation"),
                playerId: r.deviceDraft.playerId,
                version: r.deviceDraft.version,
                workId,
              }),
            );
            if (local?.files) {
              r.deviceFiles = local.files;
              r.deviceExplanation = local.explanation;
              setDevicePath(Object.keys(local.files)[0] || "");
            }
          } catch {
            setError(
              "The previous device draft could not be opened. It has not been removed; saved server work is shown below.",
            );
          }
        }
        try {
          const local = JSON.parse(
            localStorage.getItem(
              collegeStorageKey(`academy-foundation:${workId}`),
            ) || "null",
          );
          if (
            !r.deviceFiles &&
            local?.files &&
            typeof local.files === "object"
          ) {
            r.deviceFiles = local.files;
            r.deviceExplanation = local.explanation;
            setDevicePath(Object.keys(local.files)[0] || "");
          }
        } catch {}
        try {
          const draft = JSON.parse(
            sessionStorage.getItem(
              collegeStorageKey(`academy-investigation:${workId}`),
            ) || "null",
          );
          if (typeof draft?.source === "string" && draft.source !== r.source)
            r.localDraft = draft.source;
        } catch {}
      }
      setSource(r);
      onInspect?.();
      setPath(Object.keys(r.evidence?.files || {})[0] || "");
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <section>
      <button
        type="button"
        className="lab-tool"
        aria-expanded={opened}
        onClick={() => {
          setOpened(!opened);
          if (!opened && !source) load();
        }}
      >
        {" "}
        {opened ? "Close saved source" : "Inspect saved source snapshot"}
      </button>
      <div hidden={!opened}>
        {error && <p role="alert">{error}</p>}
        {source?.evidence?.explanation && <p>{source.evidence.explanation}</p>}
        {typeof source?.source === "string" && (
          <div className="academy-review-source">
            <Editor
              path={
                source.source.includes("<section") ? "camp.html" : "repair.js"
              }
              value={source.source}
              disabled
              onChange={() => {}}
              onSave={() => {}}
            />
          </div>
        )}
        {typeof source?.localDraft === "string" && (
          <section>
            <h4>Unsaved draft retained on this device</h4>
            <div className="academy-review-source">
              <Editor
                path="device-draft.html"
                value={source.localDraft}
                disabled
                onChange={() => {}}
                onSave={() => {}}
              />
            </div>
          </section>
        )}
        {source?.deviceFiles && (
          <section>
            <h4>Previous curriculum draft on this device</h4>
            <p>{source.deviceExplanation}</p>
            <div className="foundation-hint-files">
              {Object.keys(source.deviceFiles).map((file) => (
                <button
                  type="button"
                  className="lab-tool"
                  key={file}
                  onClick={() => setDevicePath(file)}
                  aria-pressed={file === devicePath}
                >
                  <Code2 size={14} />
                  {file}
                </button>
              ))}
            </div>
            <div className="academy-review-source">
              <Editor
                path={devicePath}
                value={source.deviceFiles[devicePath] || ""}
                disabled
                onChange={() => {}}
                onSave={() => {}}
              />
            </div>
          </section>
        )}
        {source?.evidence?.files && (
          <>
            <div
              className="foundation-hint-files"
              role="group"
              aria-label="Saved files"
            >
              {Object.keys(source.evidence.files).map((p) => (
                <button
                  type="button"
                  className="lab-tool"
                  aria-pressed={p === path}
                  key={p}
                  onClick={() => setPath(p)}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="academy-review-source">
              <Editor
                path={path}
                value={source.evidence.files[path] || ""}
                disabled
                onChange={() => {}}
                onSave={() => {}}
              />
            </div>
          </>
        )}
        {archived && (
          <p className="muted">
            This is retained work from the previous curriculum. It does not
            replace or reset your new tasks.
          </p>
        )}
      </div>
    </section>
  );
}
function WorkHistory({ teamId, workId, expanded = false, staff = false }) {
  const [opened, setOpened] = useState(expanded);
  const [rows, setRows] = useState([]),
    [next, setNext] = useState(0),
    [more, setMore] = useState(true),
    [error, setError] = useState("");
  async function load() {
    try {
      const r = await api(
        `?view=history&teamId=${encodeURIComponent(teamId)}&workId=${encodeURIComponent(workId)}&offset=${next}`,
      );
      setRows((old) => [...old, ...r.events]);
      setNext(r.nextOffset);
      setMore(r.hasMore);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    if (expanded) load();
  }, [expanded]);
  const content = (
    <>
      {staff && (expanded || opened) && (
        <AcademyInputSignals teamId={teamId} workId={workId} />
      )}
      {error && <p role="alert">{error}</p>}
      {rows.map((row) => (
        <article key={row._id}>
          <strong>
            {row.kind === "SUBMITTED"
              ? `Submission ${row.details.submissionVersion}`
              : row.kind === "GUIDED_STARTER_ENABLED"
                ? "Draft retained before lighter starter"
                : "Staff review"}
          </strong>
          <small>
            {" "}
            ·{" "}
            {new Date(row.createdAt).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            })}
          </small>
          <p>
            {row.details.review?.reason ||
              row.details.evidence?.summary ||
              row.details.evidence?.explanation}
          </p>
          {row.details.review?.stars > 0 && (
            <AcademyStars stars={row.details.review.stars} />
          )}
          {row.details.answers && (
            <pre>
              {Object.entries(row.details.answers)
                .map(([i, line]) => `Line ${Number(i) + 1}: ${line}`)
                .join("\n")}
            </pre>
          )}
          {row.details.source && <pre>{row.details.source}</pre>}
          {row.details.evidence?.testEvidence && (
            <pre>{row.details.evidence.testEvidence}</pre>
          )}
          {row.details.evidence?.sourceAvailable &&
            ["SUBMITTED", "GUIDED_STARTER_ENABLED"].includes(row.kind) && (
              <SourceReview teamId={teamId} workId={workId} eventId={row._id} />
            )}
        </article>
      ))}
      {more && rows.length > 0 && (
        <button className="btn" onClick={load}>
          Older revisions
        </button>
      )}
    </>
  );
  return expanded ? (
    <section aria-label="Submission and staff review history">
      {!rows.length && !error && (
        <p>No submissions or reviews recorded for this task yet.</p>
      )}
      {content}
    </section>
  ) : (
    <details
      onToggle={(event) => {
        setOpened(event.currentTarget.open);
        if (event.currentTarget.open && !rows.length && next === 0) load();
      }}
    >
      <summary>Submission and staff review history</summary>
      {content}
    </details>
  );
}
export function RepairMission({ work, run, busy, staff, player, cue }) {
  if (work.puzzle?.mode === "INVESTIGATE")
    return (
      <InvestigationRepairMission
        work={work}
        run={run}
        busy={busy}
        staff={staff}
        player={player}
        cue={cue}
      />
    );
  return (
    <GapRepairMission
      work={work}
      run={run}
      busy={busy}
      staff={staff}
      player={player}
      cue={cue}
    />
  );
}
function GapRepairMission({ work, run, busy, staff, player, cue }) {
  const [inputNotice, setInputNotice] = useState("");
  const [answers, setAnswers] = useState(() =>
      Object.fromEntries(
        work.puzzle.gaps.map((i) => [i, work.answers?.[i] || ""]),
      ),
    ),
    [explanation, setExplanation] = useState(work.evidence?.explanation || ""),
    [result, setResult] = useState(work.result),
    [dirty, setDirty] = useState(false);
  const retryBlocked = useRetryDiscard(work._id);
  const sealed =
    work.state !== "WORKING" || staff || !work.canWork || retryBlocked;
  const reportInput = useAcademyInputSignals(work, !sealed);
  const draftKey = collegeStorageKey(`academy-repair:${work._id}`);
  useEffect(() => {
    if (sealed) return;
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) || "null");
      if (draft?.version === work.version) {
        setAnswers(draft.answers);
        setExplanation(draft.explanation || "");
        setDirty(true);
        setResult(null);
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (!dirty || sealed || retryWorkBlocked(work._id)) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ version: work.version, answers, explanation }),
      );
    } catch {}
  }, [answers, explanation, dirty, sealed, draftKey, work.version]);
  const block = (e) => {
    e.preventDefault();
    const kind = inputEventSignal(e.nativeEvent || e);
    if (kind && !sealed) {
      reportInput(kind);
      setInputNotice(inputPolicyMessage(kind));
    }
  };
  function keys(e) {
    if (inputEventSignal(e.nativeEvent || e)) block(e);
  }
  async function send(action) {
    const response = await run({
      action,
      workId: work._id,
      version: work.version,
      answers,
      evidence: { explanation },
    });
    if (response) {
      sessionStorage.removeItem(draftKey);
      setDirty(false);
      setResult(response.result || response.work?.result);
    }
  }
  const preview =
    work.puzzle.language === "html"
      ? work.puzzle.lines.map((line, i) => line ?? answers[i] ?? "").join("\n")
      : null;
  return (
    <section className="academy-repair">
      {!staff ? (
        <MissionDialogue
          work={work}
          player={player}
          result={result}
          busy={busy}
          explanation={explanation}
          cue={cue}
        />
      ) : (
        <>
          <h3>{work.puzzle.title}</h3>
          <p>{work.puzzle.goal}</p>
        </>
      )}
      {!sealed && (
        <ol
          className="academy-repair-steps"
          aria-label="How to finish this repair"
        >
          <li>1. Fill the two highlighted code gaps</li>
          <li>2. Run checks and fix any failures</li>
          <li>3. Explain one repaired line</li>
          <li>4. Complete repair</li>
        </ol>
      )}
      <p className="muted">
        Two gaps · typed code only · saved gaps stay the same when you return.
        Clipboard and drag/drop are disabled for this assessed editor.
      </p>
      <div
        className="academy-repair-code"
        onCopy={block}
        onCut={block}
        onPaste={block}
        onDragStart={block}
        onDrop={block}
        onDragOver={block}
        onKeyDown={keys}
        onBeforeInput={(e) => {
          if (inputEventSignal(e.nativeEvent || e)) block(e);
        }}
        draggable={false}
      >
        {work.puzzle.lines.map((line, i) => (
          <div className={line === null ? "is-gap" : ""} key={i}>
            <span aria-hidden="true">{i + 1}</span>
            {line === null ? (
              <input
                aria-label={`Missing code at line ${i + 1}`}
                autoComplete="off"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="off"
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
                data-lt-active="false"
                maxLength={400}
                value={answers[i] || ""}
                disabled={sealed || busy}
                onChange={(e) => {
                  if (
                    !String(e.nativeEvent?.inputType || "").startsWith(
                      "history",
                    ) &&
                    !e.nativeEvent?.isComposing &&
                    e.target.value.length - (answers[i] || "").length >= 200
                  )
                    reportInput("LARGE_EDIT");
                  setAnswers((old) => ({ ...old, [i]: e.target.value }));
                  setDirty(true);
                  setResult(null);
                }}
              />
            ) : (
              <code>{line}</code>
            )}
          </div>
        ))}
      </div>
      {inputNotice && <p role="status">{inputNotice}</p>}
      {preview && (
        <iframe
          title="Your repaired camp screen"
          sandbox=""
          srcDoc={`<!doctype html><html><head><style>body{font:16px system-ui;color:#173b2a;background:#eff3e7;padding:20px}button,input{font:inherit;padding:8px;margin:8px}label,output{display:block}</style></head><body>${preview}</body></html>`}
          className="academy-repair-preview"
        />
      )}
      {result && (
        <ul className="academy-checks">
          {result.checks.map((check, i) => (
            <li key={i} className={check.passed ? "passed" : "failed"}>
              {check.passed ? <Check size={16} /> : <RotateCcw size={16} />}{" "}
              {check.label}
            </li>
          ))}
        </ul>
      )}
      {!sealed && (
        <>
          <label>
            Explain one repaired line
            <textarea
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              rows={2}
              minLength={30}
              maxLength={2000}
              placeholder="What does the line do, and why is it needed?"
            />
          </label>
          <div className="button-row">
            <button
              className="btn"
              disabled={busy}
              onClick={() => send("SAVE_REPAIR")}
            >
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
              disabled={
                busy || !result?.passed || explanation.trim().length < 30
              }
              onClick={() => send("SUBMIT")}
            >
              <ArrowRight size={16} />
              Complete repair
            </button>
          </div>
          <p className="academy-repair-hint" role="status">
            {!work.puzzle.gaps.every((i) => answers[i]?.trim())
              ? "Type code into both highlighted gaps to begin."
              : !result?.passed
                ? "Run checks, then fix any failed checks."
                : explanation.trim().length < 30
                  ? "Checks passed. Explain one repaired line in at least 30 characters to finish."
                  : "Checks passed. Your repair is ready to complete."}
          </p>
        </>
      )}
    </section>
  );
}
function BuildMission({ work, level, run, busy, staff, teamId, player, cue }) {
  const retryBlocked = useRetryDiscard(work._id);
  const [stars, setStars] = useState(3);
  const [summary, setSummary] = useState(work.evidence?.summary || ""),
    [tests, setTests] = useState(work.evidence?.testEvidence || ""),
    [repository, setRepository] = useState(work.evidence?.repositoryUrl || ""),
    [deployment, setDeployment] = useState(work.evidence?.deploymentUrl || ""),
    [checks, setChecks] = useState([]),
    [reason, setReason] = useState("");
  const [edited, setEdited] = useState(false),
    proofKey = collegeStorageKey(`academy-proof:${work._id}`);
  useEffect(() => {
    if (staff || retryBlocked || work.state !== "WORKING") return;
    try {
      const d = JSON.parse(sessionStorage.getItem(proofKey) || "null");
      if (d && d.version === work.version) {
        setSummary(d.summary);
        setTests(d.tests);
        setRepository(d.repository);
        setDeployment(d.deployment);
        setEdited(true);
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (
      !edited ||
      staff ||
      retryWorkBlocked(work._id) ||
      work.state !== "WORKING"
    )
      return;
    try {
      sessionStorage.setItem(
        proofKey,
        JSON.stringify({
          version: work.version,
          summary,
          tests,
          repository,
          deployment,
        }),
      );
    } catch {}
  }, [
    summary,
    tests,
    repository,
    deployment,
    edited,
    staff,
    work.state,
    work.version,
    proofKey,
  ]);
  return (
    <section className="academy-build">
      {!staff && (
        <MissionDialogue
          work={work}
          level={level}
          player={player}
          busy={busy}
          explanation={summary}
          cue={cue}
        />
      )}
      <h3>
        {work.feature} · {level.skills}
      </h3>
      <p>{level.mission}</p>
      <p>
        {work.featureGoal} Build the layer taught in this level; the complete
        feature is your capstone goal.
      </p>
      {work.evidence?.summary && (
        <article>
          <h4>Submitted evidence · revision {work.submissionVersion}</h4>
          <p>{work.evidence.summary}</p>
          <pre>{work.evidence.testEvidence}</pre>
          <a
            href={work.evidence.repositoryUrl}
            target="_blank"
            rel="noreferrer"
          >
            Repository
          </a>
          {work.evidence.deploymentUrl && (
            <>
              {" "}
              ·{" "}
              <a
                href={work.evidence.deploymentUrl}
                target="_blank"
                rel="noreferrer"
              >
                Deployed application
              </a>
            </>
          )}
          <p>Saved project snapshot: version {work.evidence.projectVersion}</p>
          <SourceReview teamId={teamId} workId={work._id} />
        </article>
      )}
      {work.canWork && !staff && !retryBlocked && work.state === "WORKING" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await run({
              action: "SUBMIT",
              workId: work._id,
              version: work.version,
              evidence: {
                summary,
                testEvidence: tests,
                repositoryUrl: repository,
                deploymentUrl: deployment,
              },
            });
          }}
        >
          <p>
            Build and save your code in the project studio below. Submit real
            evidence; your Guide will inspect the saved source and verify these
            outcomes.
          </p>
          <label>
            What did you build, verify and learn?
            <textarea
              required
              minLength={30}
              maxLength={4000}
              value={summary}
              onChange={(e) => {
                setSummary(e.target.value);
                setEdited(true);
              }}
            />
          </label>
          <label>
            Test results, boundary cases and how to reproduce them
            <textarea
              required
              minLength={20}
              maxLength={8000}
              value={tests}
              onChange={(e) => {
                setTests(e.target.value);
                setEdited(true);
              }}
            />
          </label>
          <div className="academy-form-row">
            <label>
              Repository URL
              <input
                required
                type="url"
                value={repository}
                onChange={(e) => {
                  setRepository(e.target.value);
                  setEdited(true);
                }}
              />
            </label>
            {level.number >= 9 && (
              <label>
                Deployed application URL
                <input
                  required
                  type="url"
                  value={deployment}
                  onChange={(e) => {
                    setDeployment(e.target.value);
                    setEdited(true);
                  }}
                />
              </label>
            )}
          </div>
          <button className="btn primary" disabled={busy}>
            Submit saved feature for review <ArrowRight size={16} />
          </button>
        </form>
      )}
      {staff && work.state === "REVIEW" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run({
              action: "REVIEW",
              workId: work._id,
              version: work.version,
              decision: "ACCEPT",
              stars,
              checks: level.criteria.map((_, i) => checks.includes(i)),
              reason,
            });
          }}
        >
          <h4>Verify individual competence</h4>
          <StarGrade value={stars} onChange={setStars} />
          {level.criteria.map((criterion, i) => (
            <label className="academy-check-label" key={criterion}>
              <input
                type="checkbox"
                checked={checks.includes(i)}
                onChange={(e) =>
                  setChecks((old) =>
                    e.target.checked ? [...old, i] : old.filter((x) => x !== i),
                  )
                }
              />
              <span>{criterion}</span>
            </label>
          ))}
          <label>
            Evidence verified and feedback
            <textarea
              required
              minLength={10}
              maxLength={4000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <div className="button-row">
            <button
              className="btn primary"
              disabled={busy || checks.length !== level.criteria.length}
            >
              Accept verified work
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy || reason.trim().length < 10}
              onClick={() =>
                run({
                  action: "REVIEW",
                  workId: work._id,
                  version: work.version,
                  decision: "RETURN",
                  reason,
                })
              }
            >
              Return with feedback
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
export default function PhaseTwoAcademy({
  user,
  teamId: fixedTeam,
  initialLevel,
  embedded = true,
  codeLab = false,
  onNextLevel,
  onProgress,
  initialPlayerId,
  playSession,
}) {
  const staff = user.role !== "GAMER",
    [teams, setTeams] = useState([]),
    [team, setTeam] = useState(fixedTeam || user.teamId || ""),
    [data, setData] = useState(null),
    [selected, setSelected] = useState(initialLevel || 1),
    [workId, setWorkId] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [tab, setTab] = useState("mission"),
    [refresh, setRefresh] = useState(0),
    [missionCue, setMissionCue] = useState(null),
    [labPanel, setLabPanel] = useState(null),
    [retryChat, setRetryChat] = useState(null),
    [crewCompanionRequest, setCrewCompanionRequest] = useState(0);
  function askRetry(request) {
    setLabPanel(null);
    setRetryChat({ ...request, id: Date.now() });
  }
  useEffect(() => {
    if (!missionCue) return;
    const timer = setTimeout(() => setMissionCue(null), 1800);
    return () => clearTimeout(timer);
  }, [missionCue]);
  const generation = useRef(0);
  const actionSequence = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
      actionSequence.current++;
    },
    [],
  );
  const taskRef = useRef(null),
    focusTask = useRef(false);
  function showWork(id) {
    focusTask.current = !staff;
    setWorkId(id);
    setTab("mission");
  }
  useEffect(() => {
    if (
      !focusTask.current ||
      !workId ||
      busy ||
      tab !== "mission" ||
      !taskRef.current
    )
      return;
    focusTask.current = false;
    const frame = requestAnimationFrame(() => {
      taskRef.current?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
      taskRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [workId, data?.revision, busy, tab]);
  const currentRevision = useRef(null),
    saving = useRef(false);
  currentRevision.current = data?.revision;
  saving.current = busy;
  useEffect(() => {
    if (fixedTeam) setTeam(fixedTeam);
  }, [fixedTeam]);
  useEffect(() => {
    if (staff && !fixedTeam) {
      let live = true;
      api("?view=teams")
        .then((r) => {
          if (live) {
            setTeams(r.teams);
            setTeam((old) =>
              r.teams.some((t) => t.id === old) ? old : r.teams[0]?.id || "",
            );
          }
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
      return () => {
        live = false;
      };
    }
  }, [staff, fixedTeam]);
  useEffect(() => {
    if (!team) return;
    let live = true;
    const n = ++generation.current;
    setBusy(false);
    setData(null);
    setWorkId(null);
    setError("");
    api(`?teamId=${encodeURIComponent(team)}`)
      .then((r) => {
        if (live && n === generation.current) {
          setData((previous) => freshAcademySnapshot(previous, r));
          if (embedded && initialLevel)
            showWork(
              preferredAcademyWork(
                initialPlayerId
                  ? r.works.filter((w) => w.userId === initialPlayerId)
                  : r.works,
                initialLevel,
                initialPlayerId || user._id,
                staff,
              )?._id || null,
            );
          setSelected(
            initialLevel ||
              r.levels.find((l) => l.unlocked && !l.complete)?.number ||
              10,
          );
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [team]);
  useEffect(() => {
    if (!team || !data?.enrolled) return;
    let live = true,
      pending = false;
    async function tick() {
      if (document.visibilityState !== "visible" || saving.current || pending)
        return;
      pending = true;
      try {
        const r = await api(
          "?teamId=" +
            encodeURIComponent(team) +
            "&revision=" +
            encodeURIComponent(currentRevision.current || ""),
        );
        if (live && !saving.current && !r.unchanged) {
          setData((previous) => freshAcademySnapshot(previous, r));
          setRefresh((x) => x + 1);
        }
      } catch {
      } finally {
        pending = false;
      }
    }
    const timer = setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [team, Boolean(data?.enrolled)]);
  async function reload() {
    if (busy || !team) return;
    setBusy(true);
    setError("");
    try {
      const r = await api("?teamId=" + encodeURIComponent(team));
      setData((previous) => freshAcademySnapshot(previous, r));
      if (
        !staff &&
        r.works?.find((w) => w._id === workId)?.state === "ACCEPTED"
      ) {
        const following = preferredAcademyWork(
          r.works,
          selected,
          user._id,
          staff,
        );
        if (following?.state === "WORKING" && !following.locked)
          showWork(following._id);
      }
      setRefresh((x) => x + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function run(body) {
    if (busy) return;
    if (body.workId && retryWorkBlocked(body.workId)) {
      if (body.files)
        throw Error(
          "This retry is closing or has been quit. Its previous accepted result is safe.",
        );
      return null;
    }
    if (
      !staff &&
      playSession &&
      !["SAVE_REPAIR", "SAVE_PROJECT", "CANCEL_RETRY"].includes(body.action)
    ) {
      const end =
        playSession.state === "EXTRA"
          ? playSession.extraSession?.plannedEndAt
          : playSession.cutoffAt;
      if (
        !["ACTIVE", "EXTRA"].includes(playSession.state) ||
        (end && Date.now() >= Date.parse(end))
      ) {
        const message =
          "Clock in before playing Phase 2. Open the clock icon to check your shift. Your saved drafts remain available.";
        setError(message);
        if (
          (body.files && body.workId) ||
          ["RETRY_LEVEL", "CANCEL_RETRY"].includes(body.action)
        )
          throw Object.assign(Error(message), { status: 409 });
        return null;
      }
    }
    const n = generation.current;
    const sequence = ++actionSequence.current;
    setBusy(true);
    setError("");
    try {
      const r = await api("", { ...body, teamId: team });
      if (["RETRY_LEVEL", "CANCEL_RETRY"].includes(body.action)) {
        try {
          onProgress?.();
        } catch {}
        refreshAfterAcademyAction({
          load: () => api(`?teamId=${encodeURIComponent(team)}`),
          isCurrent: () =>
            n === generation.current && sequence === actionSequence.current,
          onData: (next) => {
            setData((previous) => freshAcademySnapshot(previous, next));
            setRefresh((value) => value + 1);
            showWork(
              r.workId ||
                preferredAcademyWork(next.works, body.level, user._id, staff)
                  ?._id ||
                null,
            );
          },
          onError: () =>
            setError(
              body.action === "RETRY_LEVEL"
                ? "Retry started and energy was charged. Refresh saved status to open its tasks."
                : "Retry was quit. Refresh saved status to return to your accepted result.",
            ),
        });
        return r;
      }
      if (
        body.files &&
        r.work &&
        [
          "SAVE_REPAIR",
          "RUN_REPAIR",
          "SUBMIT",
          "ENABLE_GUIDED_STARTER",
        ].includes(body.action)
      ) {
        if (
          n === generation.current &&
          sequence === actionSequence.current &&
          !retryWorkBlocked(r.work._id)
        ) {
          setData((previous) => acknowledgeAcademyWork(previous, r.work));
          // Checking/saving changes only this private work item. Its response
          // already contains the authoritative checkpoint and validation.
          // Only a submission needs an immediate crew/next-task refresh.
          if (body.action !== "SUBMIT") return r;
          if (body.action === "SUBMIT" && r.work.state === "ACCEPTED")
            try {
              onProgress?.();
            } catch {}
          refreshAfterAcademyAction({
            load: () => api(`?teamId=${encodeURIComponent(team)}`),
            isCurrent: () =>
              n === generation.current && sequence === actionSequence.current,
            onData: (next) => {
              setData((previous) => freshAcademySnapshot(previous, next));
              setRefresh((value) => value + 1);
              if (
                !staff &&
                body.action === "SUBMIT" &&
                r.work.state === "ACCEPTED"
              ) {
                const following = preferredAcademyWork(
                  next.works,
                  r.work.level,
                  user._id,
                  staff,
                );
                if (
                  following?.state === "WORKING" &&
                  !following.locked &&
                  following._id !== body.workId
                ) {
                  setMissionCue({
                    targetWorkId: following._id,
                    taskName: `task ${r.work.taskNumber ?? r.work.taskIndex + 1}`,
                    role: r.work.missionRole,
                    reward: r.reward,
                  });
                  showWork(following._id);
                }
              }
            },
            onError: () =>
              setError(
                body.action === "SUBMIT" && r.work.state === "ACCEPTED"
                  ? "Your task was submitted successfully. Crew progress could not refresh yet; your accepted work is saved."
                  : "Your action completed successfully. Crew progress could not refresh yet; your code and check result are retained.",
              ),
          });
        }
        return r;
      }
      const next = await api(`?teamId=${encodeURIComponent(team)}`);
      if (n === generation.current && sequence === actionSequence.current) {
        setData((previous) => freshAcademySnapshot(previous, next));
        setRefresh((x) => x + 1);
        if (body.action === "RETRY_LEVEL") showWork(r.workId);
        if (["ENTER_LEVEL", "OPEN_LEVEL"].includes(body.action))
          showWork(
            preferredAcademyWork(next.works, body.level, user._id, staff)
              ?._id || null,
          );
        if (
          !staff &&
          body.action === "SUBMIT" &&
          r.work?.state === "ACCEPTED"
        ) {
          const following = preferredAcademyWork(
            next.works,
            r.work.level,
            user._id,
          );
          if (following?.state === "WORKING" && following._id !== body.workId) {
            setMissionCue({
              targetWorkId: following._id,
              taskName:
                r.work.taskIndex !== undefined
                  ? `task ${r.work.taskNumber ?? r.work.taskIndex + 1}`
                  : "our repair",
              role: r.work.missionRole,
              reward: r.reward,
            });
            showWork(following._id);
          }
        }
        if (
          [
            "ENTER_LEVEL",
            "OPEN_LEVEL",
            "SUBMIT",
            "REVIEW",
            "REVIEW_LEVEL",
            "RATE_RESULT",
            "RETRY_LEVEL",
            "ISSUE_CERTIFICATE",
          ].includes(body.action)
        )
          onProgress?.();
      }
      return r;
    } catch (e) {
      if (n === generation.current) setError(e.message);
      if (
        (body.files && body.workId) ||
        ["RETRY_LEVEL", "CANCEL_RETRY"].includes(body.action)
      )
        throw e;
      return null;
    } finally {
      if (n === generation.current) setBusy(false);
    }
  }
  async function download(id) {
    try {
      const r = await fetch(
        `/api/academy?view=certificate&id=${encodeURIComponent(id)}`,
      );
      if (!r.ok) {
        const e = await r.json();
        throw Error(e.error);
      }
      const href = URL.createObjectURL(await r.blob()),
        a = document.createElement("a");
      a.href = href;
      a.download = "full-stack-certificate.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      setError(e.message);
    }
  }
  const level = data?.levels.find((l) => l.number === selected),
    work = data?.works.find((w) => w._id === workId),
    levelWork =
      data?.works
        .filter((w) => w.level === selected)
        .sort(
          (a, b) =>
            (b.retryAttempt || 0) - (a.retryAttempt || 0) ||
            (a.taskNumber ?? a.taskIndex ?? 0) -
              (b.taskNumber ?? b.taskIndex ?? 0),
        ) || [];
  useEffect(() => {
    if (!staff)
      window.dispatchEvent(
        new CustomEvent("vow-monitor-task", {
          detail: { workId: work?._id, level: work?.level },
        }),
      );
  }, [staff, work?._id, work?.level]);
  useEffect(() => {
    if (
      !data ||
      !workId ||
      data.works.some((work) => work._id === workId) ||
      !data.archivedWorks?.some((work) => work._id === workId)
    )
      return;
    showWork(
      preferredAcademyWork(data.works, selected, user._id, staff)?._id || null,
    );
  }, [data?.revision, workId, selected]);
  const milestoneCompanion =
    !staff && data?.enrolled && level ? (
      <AcademyMilestoneCompanion
        key={`${team}:${selected}`}
        data={data}
        user={user}
        level={selected}
        attempt={work?.retryAttempt || 0}
        blocked={Boolean(retryChat)}
        openRequest={crewCompanionRequest}
        showLauncher={
          !(work?.kind === "FOUNDATION" && work?.puzzle && (codeLab || tab === "mission"))
        }
        onOpen={() => setLabPanel(null)}
        onNextTask={() => {
          setLabPanel(null);
          showWork(
            preferredAcademyWork(data.works, selected, user._id, false)?._id ||
              null,
          );
        }}
        onNextLevel={() => {
          if (data.levels.find((l) => l.number === selected + 1)?.unlocked) {
            setLabPanel(null);
            if (onNextLevel) onNextLevel(selected + 1);
            else {
              setSelected(selected + 1);
              showWork(
                preferredAcademyWork(data.works, selected + 1, user._id, false)
                  ?._id || null,
              );
            }
          }
        }}
        onReview={() => {
          setLabPanel(null);
          setTab("lesson");
          if (codeLab) setLabPanel("field-guide");
        }}
      />
    ) : null;
  if (codeLab && !staff && level?.kind === "FOUNDATION" && data.enrolled) {
    const own = levelWork.filter(
      (item) => item.userId === user._id || item.canWork,
    );
    return (
      <section className="foundation-code-lab" aria-label="Phase 2 Code Lab">
        {milestoneCompanion}
        {retryChat && (
          <AcademyRetryCompanion
            key={retryChat.id}
            request={retryChat}
            data={data}
            user={user}
            busy={busy}
            run={run}
            onClose={() => setRetryChat(null)}
            onRefresh={reload}
          />
        )}
        <header className="foundation-lab-heading">
          <div>
            <span className="eyebrow">INTO THE WILD / LEVEL {selected}</span>
            <h3>{level.name}</h3>
          </div>
          <AcademyStars stars={level.stars} />
        </header>
        <AcademyLevelReviewPanel
          data={data}
          level={level}
          user={user}
          staff={false}
          busy={busy}
          run={run}
        />
        <nav
          className="foundation-lab-navigation"
          aria-label="Expedition tools"
        >
          <button
            type="button"
            className="lab-tool"
            onClick={reload}
            disabled={busy}
          >
            <RotateCcw size={17} /> Refresh saved status
          </button>
          <button className="lab-tool" onClick={() => setLabPanel("tasks")}>
            <ListChecks size={16} />
            Tasks · {own.filter((item) => item.state === "ACCEPTED").length}/
            {own.length || 5}
          </button>
          <button className="lab-tool" onClick={() => setLabPanel("crew")}>
            <Users size={16} />
            Crew
          </button>
          <button
            className="lab-tool"
            onClick={() => setLabPanel("history")}
            disabled={!work}
          >
            <History size={16} />
            History
          </button>
          <button className="lab-tool" onClick={() => setLabPanel("rewards")}>
            <Trophy size={16} />
            Rewards
          </button>
          <button
            className="lab-tool"
            onClick={() => setLabPanel("field-guide")}
          >
            <BookOpen size={16} />
            Field guide
          </button>
        </nav>
        {error && (
          <p role="alert" className="callout">
            {error}
          </p>
        )}
        {work?.puzzle ? (
          <div key={work._id} ref={taskRef} tabIndex={-1}>
            <FoundationMission
              teamId={team}
              work={work}
              run={run}
              busy={busy}
              staff={false}
              player={user}
              cue={missionCue}
              onCrewProgress={() => setCrewCompanionRequest((value) => value + 1)}
            />
          </div>
        ) : (
          <div className="foundation-start">
            <h4>
              {level.unlocked
                ? "Ready for your investigation?"
                : "This level is locked"}
            </h4>
            <p>
              {level.unlocked
                ? "Open your own saved task to begin. Your avatar will show you where to start."
                : "Complete the preceding level with your crew to unlock this investigation."}
            </p>
            <button
              className="lab-tool lab-primary"
              disabled={busy || !level.unlocked}
              onClick={() => run({ action: "ENTER_LEVEL", level: selected })}
            >
              <Play size={16} />
              {busy ? "Opening task…" : `Play Level ${selected}`}
            </button>
          </div>
        )}
        {level.complete && (
          <div className="foundation-complete">
            <Check size={17} />
            <span>
              Level {selected} complete.{" "}
              {level.helicopterPart?.name &&
                `${level.helicopterPart.name} recovered.`}
            </span>
            <button
              className="lab-tool lab-primary"
              onClick={() => onNextLevel?.(selected + 1)}
            >
              Next level
              <ArrowRight size={16} />
            </button>
          </div>
        )}
        {labPanel && (
          <FoundationPanel
            title={
              {
                tasks: "Your assigned tasks",
                crew: "Crew progress",
                history: "Submission history",
                rewards: "Level rewards and retries",
                "field-guide": "Field guide",
              }[labPanel]
            }
            onClose={() => setLabPanel(null)}
          >
            {labPanel === "tasks" && (
              <>
                <p>
                  {data.curriculumVersion === teamFoundationVersion
                    ? "Complete all your assigned tasks. The team shares 25 distinct tasks per level as evenly as possible; three players receive 9, 8 and 8. Accepted repairs join the shared team build."
                    : "Complete your five tasks in sequence. Responsibilities rotate every two tasks across Levels 1 and 2."}
                </p>
                <div className="foundation-task-picker">
                  {own.map((item) => (
                    <button
                      key={item._id}
                      className="lab-tool"
                      disabled={
                        busy || (!item.canWork && item.state !== "ACCEPTED")
                      }
                      onClick={() => {
                        showWork(item._id);
                        setLabPanel(null);
                      }}
                    >
                      {item.state === "ACCEPTED" ? (
                        <Check size={17} />
                      ) : item.locked ? (
                        <Lock size={17} />
                      ) : (
                        <Code2 size={17} />
                      )}
                      <span>
                        Task {item.taskNumber ?? item.taskIndex + 1} ·{" "}
                        {item.missionRole}
                        <small>
                          {item.state === "ACCEPTED"
                            ? "Complete"
                            : item.locked
                              ? "Complete the previous task"
                              : "Ready to investigate"}
                        </small>
                      </span>
                      <AcademyStars stars={item.stars} />
                    </button>
                  ))}
                </div>
              </>
            )}
            {labPanel === "crew" && (
              <CrewStatus
                onBuild={() => {
                  setLabPanel(null);
                  window.dispatchEvent(
                    new CustomEvent("vow-monitor-open-build"),
                  );
                }}
              />
            )}
            {labPanel === "history" && work && (
              <WorkHistory
                teamId={team}
                workId={work._id}
                expanded
                staff={staff}
              />
            )}
            {labPanel === "rewards" && (
              <AcademyRewardPanel
                data={data}
                level={level}
                user={user}
                busy={busy}
                run={run}
                onAskRetry={askRetry}
              />
            )}
            {labPanel === "field-guide" && (
              <PhaseTwoFieldGuide
                levels={data.levels}
                initialLevel={selected}
                busy={busy}
                onOpenLevel={(number) => {
                  if (
                    !data.levels.find((item) => item.number === number)
                      ?.unlocked
                  )
                    return;
                  setLabPanel(null);
                  if (number !== selected) onNextLevel?.(number);
                }}
              />
            )}
          </FoundationPanel>
        )}
      </section>
    );
  }
  return (
    <section className="academy" aria-label="Phase 2 level mission">
      {milestoneCompanion}
      {retryChat && data && (
        <AcademyRetryCompanion
          key={retryChat.id}
          request={retryChat}
          data={data}
          user={user}
          busy={busy}
          run={run}
          onClose={() => setRetryChat(null)}
          onRefresh={reload}
        />
      )}
      {!embedded && (
        <header className="academy-heading">
          <div>
            <span className="eyebrow">
              INTO THE WILD / FULL-STACK EXPEDITION
            </span>
            <h2>From first line to first launch.</h2>
            <p>Learn, repair, build and ship Camp Hub together.</p>
          </div>
          <div className="academy-progress">
            <Code2 size={22} />
            <strong>
              {data?.levels.filter((l) => l.complete).length || 0}
              <small> / 10 levels</small>
            </strong>
          </div>
        </header>
      )}
      {staff && !fixedTeam && (
        <label>
          Team
          <select
            value={team}
            disabled={busy}
            onChange={(e) => setTeam(e.target.value)}
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && (
        <p className="academy-error" role="alert">
          {error}
        </p>
      )}
      {!team && (
        <p>
          Choose a team, or ask CC/MC to assign you to an active team before
          beginning the journey.
        </p>
      )}
      {team && (
        <button className="btn" disabled={busy} onClick={reload}>
          Refresh learning progress
        </button>
      )}
      {!data && !error && team && <p role="status">Opening this level…</p>}
      {data && (
        <>
          {data.archivedWorks?.length > 0 && (
            <details className="academy-reward-drawer">
              <summary>Previous curriculum work · retained history</summary>
              <p>
                Your earlier work is preserved here. Continue the new curriculum
                using the tasks below.
              </p>
              {data.archivedWorks.map((previous) => (
                <article key={previous._id}>
                  <strong>
                    Previous Level {previous.level} · Task {previous.slot + 1} ·{" "}
                    {previous.state.replaceAll("_", " ")}
                  </strong>
                  <AcademyStars
                    stars={previous.stars}
                    pendingValidation={previous.stars === null}
                  />
                  <SourceReview teamId={team} workId={previous._id} archived />
                  <WorkHistory
                    teamId={team}
                    workId={previous._id}
                    staff={staff}
                  />
                </article>
              ))}
            </details>
          )}
          {!embedded && (
            <p className="academy-stack">{data.stack.join(" · ")}</p>
          )}
          {!data.enrolled && !embedded ? (
            <div className="academy-intro">
              <h3>A new, versioned learning journey</h3>
              <p>
                Start ten beginner-to-full-stack levels with individual repair
                missions, a shared React/Bootstrap and Express/MongoDB project,
                and assessed programme certification. Existing games, timers and
                Code Lab files stay intact.
              </p>
              <button
                className="btn primary"
                disabled={busy}
                onClick={() => run({ action: "ENROLL" })}
              >
                Begin team learning journey <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <>
              {!embedded && (
                <nav className="academy-levels" aria-label="Full-stack levels">
                  {data.levels.map((l) => (
                    <button
                      key={l.id}
                      disabled={!l.unlocked || busy}
                      aria-current={selected === l.number ? "step" : undefined}
                      onClick={() => {
                        setSelected(l.number);
                        showWork(
                          preferredAcademyWork(
                            data.works,
                            l.number,
                            user._id,
                            staff,
                          )?._id || null,
                        );
                      }}
                    >
                      <span>
                        {l.complete ? (
                          <Check size={16} />
                        ) : !l.unlocked ? (
                          <Lock size={14} />
                        ) : (
                          String(l.number).padStart(2, "0")
                        )}
                      </span>
                      <strong>{l.name}</strong>
                      <small>{l.skills}</small>
                    </button>
                  ))}
                </nav>
              )}
              <div className="academy-level-heading">
                <div>
                  <span className="eyebrow">
                    LEVEL {String(selected).padStart(2, "0")} / {level.skills}
                  </span>
                  <h3>{level.name}</h3>
                  <p>{level.mission}</p>
                  {level.helicopterPart && (
                    <p className="academy-part-reward">
                      <Cog size={17} />
                      <span>
                        {level.helicopterPart.earned
                          ? "Recovered & fitted"
                          : "Level recovery reward"}
                        : <strong>{level.helicopterPart.name}</strong>
                      </span>
                    </p>
                  )}
                  <AcademyStars
                    stars={level.stars}
                    pendingValidation={level.pendingValidation}
                  />
                </div>
                <div className="button-row">
                  {!staff && (
                    <Link
                      className="btn"
                      href={`/gamer/objectives?level=${selected}`}
                    >
                      Level objectives
                    </Link>
                  )}
                  <button
                    className="btn"
                    aria-pressed={tab === "lesson"}
                    onClick={() =>
                      setTab(tab === "lesson" ? "mission" : "lesson")
                    }
                  >
                    <BookOpen size={16} />
                    Field guide
                  </button>
                  {selected >= 3 && (
                    <button
                      className="btn"
                      aria-pressed={tab === "studio"}
                      disabled={!data.enrolled || !data.levels[1]?.complete}
                      onClick={() =>
                        setTab(tab === "studio" ? "mission" : "studio")
                      }
                    >
                      <Code2 size={16} />
                      Project studio
                    </button>
                  )}
                </div>
              </div>
              {!staff && (
                <section className="academy-reward-drawer">
                  <h4>Level rewards and retry options</h4>
                  <AcademyRewardPanel
                    key={level.number}
                    data={data}
                    level={level}
                    user={user}
                    busy={busy}
                    run={run}
                    onAskRetry={askRetry}
                  />
                </section>
              )}
              <AcademyLevelReviewPanel
                data={data}
                level={level}
                user={user}
                staff={staff}
                busy={busy}
                run={run}
                renderSource={(w, onInspect) => (
                  <SourceReview
                    key={`${w._id}:${w.version}`}
                    teamId={team}
                    workId={w._id}
                    onInspect={onInspect}
                  />
                )}
              />
              {tab === "lesson" ? (
                <PhaseTwoFieldGuide
                  key={selected}
                  levels={data.levels}
                  initialLevel={selected}
                  busy={busy}
                  onOpenLevel={(number) => {
                    if (
                      !data.levels.find((level) => level.number === number)
                        ?.unlocked
                    )
                      return;
                    if (embedded && onNextLevel && number !== selected) {
                      onNextLevel(number);
                      return;
                    }
                    setSelected(number);
                    showWork(
                      preferredAcademyWork(data.works, number, user._id, staff)
                        ?._id || null,
                    );
                  }}
                />
              ) : tab === "studio" ? (
                <Studio
                  key={`${team}:${user._id}`}
                  teamId={team}
                  userId={user._id}
                  staff={staff}
                  level={selected}
                />
              ) : (
                <>
                  <div className="academy-mission-top">
                    <p>
                      {level.kind === "FOUNDATION"
                        ? data.curriculumVersion === teamFoundationVersion
                          ? "Complete all your assigned investigations. Each level has 25 distinct team tasks, shared as evenly as possible among active players. Each task has its own requirements and avatar clues. Accepted repairs publish into the shared team build."
                          : "Complete five individual investigations in your own project. Responsibilities switch every two tasks across Levels 1 and 2."
                        : level.kind === "REPAIR"
                          ? "Each teammate receives a different saved repair task. Complete your own task; the whole crew clears this checkpoint together."
                          : "Each player carries a feature through the learning journey. Everyone learns UI, API, database, testing and deployment."}
                    </p>
                    <button
                      className="btn"
                      disabled={busy || !level.unlocked}
                      onClick={() =>
                        run({
                          action: embedded ? "ENTER_LEVEL" : "OPEN_LEVEL",
                          level: selected,
                        })
                      }
                    >
                      <Play size={16} aria-hidden="true" />
                      {levelWork.length
                        ? `Continue Level ${selected}`
                        : `Play Level ${selected}`}
                    </button>
                  </div>
                  {!staff && levelWork.some((w) => w.userId === user._id) && (
                    <div className="academy-personal-progress" role="status">
                      <strong>
                        My tasks:{" "}
                        {
                          levelWork.filter(
                            (w) =>
                              w.userId === user._id && w.state === "ACCEPTED",
                          ).length
                        }
                        /{levelWork.filter((w) => w.userId === user._id).length}{" "}
                        accepted
                      </strong>
                      <span>
                        {!level.complete &&
                        levelWork
                          .filter((w) => w.userId === user._id)
                          .every((w) => w.state === "ACCEPTED")
                          ? "Your tasks are complete. The next level unlocks after the team's required tasks and CC/MC approvals are complete."
                          : "Open your assigned repair below. Complete each task you own to keep the crew moving."}
                      </span>
                    </div>
                  )}
                  <div className="academy-work-list">
                    {levelWork
                      .filter(
                        (w) =>
                          staff ||
                          level.kind !== "FOUNDATION" ||
                          w.userId === user._id ||
                          w.canWork,
                      )
                      .map((w) => (
                        <button
                          key={w._id}
                          aria-pressed={w._id === workId}
                          disabled={
                            busy ||
                            (!w.canWork && !staff && w.state !== "ACCEPTED") ||
                            (!staff && w.userId !== user._id && !w.canWork)
                          }
                          onClick={() => showWork(w._id)}
                        >
                          <span>
                            {data.members.find((p) => p._id === w.userId)
                              ?.name || "Previous teammate"}
                            {w.canWork ? " · You can continue" : ""}
                          </span>
                          <strong>
                            {w.kind === "FOUNDATION"
                              ? `Task ${w.taskNumber ?? w.taskIndex + 1} · ${w.missionRole}${w.locked ? " · Complete your previous task first" : ""}`
                              : w.kind === "REPAIR"
                                ? w.puzzle?.title || `Repair ${w.slot + 1}`
                                : w.feature}
                            {w.retryAttempt
                              ? ` · Retry ${w.retryAttempt}`
                              : w.core
                                ? ""
                                : " · Catch-up"}
                          </strong>
                          <small>
                            {w.state === "ACCEPTED"
                              ? "✓ Complete"
                              : w.state === "REVIEW"
                                ? "Awaiting Guide review"
                                : "In progress"}
                          </small>
                          <AcademyStars stars={w.stars} />
                        </button>
                      ))}
                  </div>
                  {level.kind === "FOUNDATION" && !staff && (
                    <div
                      className="foundation-crew"
                      aria-label="Crew investigation progress"
                    >
                      {data.members.map((member) => {
                        const tasks = levelWork.filter(
                          (w) => w.userId === member._id && !w.retryAttempt,
                        );
                        return (
                          <span key={member._id}>
                            <strong>{member.name}</strong>{" "}
                            {tasks.filter((w) => w.state === "ACCEPTED").length}
                            /{tasks.length || 5} tasks
                          </span>
                        );
                      })}
                      {data.formerContributors
                        ?.filter((p) => p.level === selected)
                        .map((p) => (
                          <span
                            key={p.id}
                            className="foundation-former-contributor"
                          >
                            <strong>{p.name}</strong> ·{" "}
                            {p.discontinued
                              ? "Discontinued"
                              : "Former teammate"}
                            <small>
                              {p.completed} completed{" "}
                              {p.completed === 1 ? "task" : "tasks"} · Counts
                              toward team progress
                            </small>
                          </span>
                        ))}
                    </div>
                  )}
                  {work && (
                    <article
                      ref={taskRef}
                      tabIndex={-1}
                      className="academy-task"
                      key={
                        work.kind === "FOUNDATION"
                          ? work._id
                          : `${work._id}:${work.version}`
                      }
                    >
                      <header>
                        <AcademyStars stars={work.stars} />
                        <span className="eyebrow">
                          {work.state.replaceAll("_", " ")}
                        </span>
                        {work.review?.reason && (
                          <p className="callout">
                            Guide feedback: {work.review.reason}
                          </p>
                        )}
                      </header>
                      {work.kind === "FOUNDATION" ? (
                        <FoundationMission
                          teamId={team}
                          work={work}
                          run={run}
                          busy={busy}
                          staff={staff}
                          player={user}
                          cue={missionCue}
                          onCrewProgress={
                            !staff
                              ? () => setCrewCompanionRequest((value) => value + 1)
                              : undefined
                          }
                        />
                      ) : work.kind === "REPAIR" ? (
                        <RepairMission
                          work={work}
                          run={run}
                          busy={busy}
                          staff={staff}
                          player={user}
                          cue={missionCue}
                        />
                      ) : (
                        <BuildMission
                          work={work}
                          level={level}
                          run={run}
                          busy={busy}
                          staff={staff}
                          teamId={team}
                          player={user}
                          cue={missionCue}
                        />
                      )}
                      {staff &&
                        work.state === "ACCEPTED" &&
                        !work.staffApprovalRequired && (
                          <ResultReview
                            key={`${work._id}:${work.version}`}
                            work={work}
                            run={run}
                            busy={busy}
                          />
                        )}
                      <WorkHistory
                        key={`${work._id}:${refresh}`}
                        staff={staff}
                        teamId={team}
                        workId={work._id}
                      />
                    </article>
                  )}
                  {level.complete && (
                    <div className="academy-cleared">
                      <ShieldCheck size={23} />
                      <div>
                        <strong>Level {selected} complete.</strong>
                        {level.helicopterPart && (
                          <p>
                            Your crew recovered the{" "}
                            <strong>{level.helicopterPart.name}</strong>. It is
                            now fitted to the helicopter.
                          </p>
                        )}
                        <p>
                          {selected === 10
                            ? "The team capstone is complete. CC can publish certificates for individually qualified learners."
                            : "Your crew is ready for the next trail."}
                        </p>
                      </div>
                      {selected < 10 && (
                        <button
                          className="btn primary"
                          onClick={() => {
                            if (embedded && onNextLevel)
                              onNextLevel(selected + 1);
                            else {
                              setSelected(selected + 1);
                              setWorkId(null);
                            }
                          }}
                        >
                          Next level <ArrowRight size={16} />
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
              {selected === 10 && (
                <section className="academy-certificates">
                  <h3>Your full-stack developer seal</h3>
                  <p>
                    Ten team checkpoints, ten individual outcomes, a deployed
                    capstone and a verified walkthrough are required. MC/CC
                    assess the evidence; CC publishes the programme certificate.
                  </p>
                  {data.canIssue &&
                    data.members.map((p) => (
                      <button
                        className="btn"
                        key={p._id}
                        disabled={busy || !data.levels.every((l) => l.complete)}
                        onClick={() =>
                          run({ action: "ISSUE_CERTIFICATE", userId: p._id })
                        }
                      >
                        Publish certificate · {p.name}
                      </button>
                    ))}
                  {data.certificates
                    .filter((c) => c.status === "ISSUED")
                    .map((c) => (
                      <article key={c._id}>
                        <strong>{c.recipient} · Full-Stack Development</strong>
                        <small>{c._id}</small>
                        <button className="btn" onClick={() => download(c._id)}>
                          <Download size={16} />
                          Download certificate
                        </button>
                      </article>
                    ))}
                </section>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

function StarGrade({ value, onChange }) {
  return (
    <fieldset className="academy-star-grade">
      <legend>Validated stars</legend>
      <div className="button-row">
        {[1, 2, 3].map((stars) => (
          <button
            type="button"
            key={stars}
            className="btn"
            aria-pressed={stars === value}
            onClick={() => onChange(stars)}
          >
            {"★".repeat(stars)}{" "}
            <span>
              {stars} {stars === 1 ? "star" : "stars"}
            </span>
          </button>
        ))}
      </div>
      <small>
        1: meets the essentials · 2: clear, tested work · 3: thorough,
        well-explained work. Verify every required criterion before accepting.
      </small>
    </fieldset>
  );
}
function ResultReview({ work, run, busy }) {
  const [stars, setStars] = useState(work.stars || 3),
    [reason, setReason] = useState("");
  return (
    <form
      className="academy-result-review"
      onSubmit={(event) => {
        event.preventDefault();
        run({
          action: "RATE_RESULT",
          workId: work._id,
          version: work.version,
          stars,
          reason,
        });
      }}
    >
      <h4>Validate or correct earned stars</h4>
      <StarGrade value={stars} onChange={setStars} />
      <label>
        Reason for this result
        <textarea
          required
          minLength={10}
          maxLength={4000}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <button
        className="btn primary"
        disabled={busy || reason.trim().length < 10}
      >
        Save validated result
      </button>
      <p className="muted">
        The reason is retained in submission history. Completed work and
        unlocked levels stay available.
      </p>
    </form>
  );
}
