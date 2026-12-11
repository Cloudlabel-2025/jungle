"use client";
import { useEffect, useState } from "react";
import fetch, { collegeStorageKey } from "@/lib/college-fetch.js";
import Link from "./WorkspaceLink";

export function FrozenSourceViewer({ checkpoint, identity = "current" }) {
  const [open, setOpen] = useState(false),
    [data, setData] = useState(null),
    [error, setError] = useState(""),
    [path, setPath] = useState("");
  const scopeKey = collegeStorageKey(
      `${identity}:${typeof window !== "undefined" ? window.location?.pathname || "" : ""}`,
    ),
    visibleData = data?.scopeKey === scopeKey ? data : null;
  useEffect(() => {
    setData(null);
    setError("");
    if (!open || !checkpoint?.id) return;
    const controller = new AbortController();
    fetch(`/api/pilot/source?id=${encodeURIComponent(checkpoint.id)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw Error(body.error);
        if (!controller.signal.aborted) {
          setData({ ...body, scopeKey });
          setPath(body.files[0]?.path || "");
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [open, checkpoint?.id, scopeKey]);
  if (!checkpoint) return <p>No frozen source checkpoint has been captured.</p>;
  return (
    <section aria-label="Frozen source review">
      <p>
        Commit {checkpoint.commit} · Saved source version{" "}
        {checkpoint.sourceVersion}
      </p>
      <button
        type="button"
        className="btn"
        aria-pressed={open}
        onClick={() => setOpen(!open)}
      >
        {open
          ? "Close frozen source"
          : "Inspect frozen source and test evidence"}
      </button>
      {open && (
        <>
          {error && <p role="alert">{error}</p>}
          {!visibleData && !error && (
            <p role="status">Loading the preserved submission…</p>
          )}
          {visibleData && (
            <>
              <p>{visibleData.proof.contribution}</p>
              <p>Reported tests: {visibleData.proof.tests}</p>
              <p>
                Verification: {visibleData.proof.status}. The assigned reviewer
                must check the actual Git commit, attribution and runtime
                evidence.
              </p>
              <a
                className="btn"
                href={visibleData.proof.contributionUrl}
                target="_blank"
                rel="noreferrer"
              >
                Inspect Git contribution
              </a>{" "}
              <a
                className="btn"
                href={visibleData.proof.runtimeEvidence}
                target="_blank"
                rel="noreferrer"
              >
                Inspect runtime evidence
              </a>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  try {
                    const { zipSync, strToU8 } =
                      await import("three/examples/jsm/libs/fflate.module.js");
                    const bytes = zipSync(
                      Object.fromEntries(
                        visibleData.files.map((file) => [
                          file.path,
                          strToU8(file.content),
                        ]),
                      ),
                    );
                    const url = URL.createObjectURL(
                      new Blob([bytes], { type: "application/zip" }),
                    );
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = `review-${visibleData.digest.slice(0, 12)}.zip`;
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  } catch (error) {
                    setError(error.message);
                  }
                }}
              >
                Download frozen project
              </button>
              <p>
                Use this preserved project to reproduce its declared tests in
                the review environment, then record the observed runtime
                evidence.
              </p>
              <div
                className="button-row"
                role="group"
                aria-label="Frozen source files"
              >
                {visibleData.files.map((file) => (
                  <button
                    type="button"
                    className="btn"
                    key={file.path}
                    aria-pressed={file.path === path}
                    onClick={() => setPath(file.path)}
                  >
                    {file.path}
                  </button>
                ))}
              </div>
              <pre
                aria-label={`Frozen ${path}`}
                style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
              >
                {visibleData.files.find((file) => file.path === path)?.content}
              </pre>
            </>
          )}
        </>
      )}
    </section>
  );
}

export function ScheduledSourceCapture({
  data,
  team,
  task,
  user,
  run,
  Action,
}) {
  const delivery = data.delivery?.find((row) => row.teamId === team?.teamId);
  if (!delivery) return null;
  const canCapture =
    task.state === "Working" &&
    (task.userId === user._id ||
      (task.data.sharedWithTeam && team.members.includes(user._id)));
  const f = (name, label, type = "textarea") => ({ name, label, type });
  const checkpoint = ["In Review", "Accepted"].includes(task.state)
    ? task.data.deliverySubmission || task.data.deliveryCheckpoint
    : task.data.deliveryCheckpoint || task.data.deliverySubmission;
  return (
    <section className="panel" aria-label="Scheduled source handoff">
      <h3>Saved code → Git evidence → independent review</h3>
      <p>
        Save your Code Lab changes and create your own Git contribution first.
        Capturing preserves the saved files and full commit for this task. Later
        team edits do not replace that checkpoint.
      </p>
      <p>
        Team repository:{" "}
        {delivery.repository?.url || "Awaiting CC/MC assignment"} · Saved source
        version:{" "}
        {delivery.sourceVersion ?? "Open and save the team Code Lab first"}
      </p>
      <Link
        className="btn"
        href={`/${user.role === "GAMER" ? "gamer" : user.role === "MISSION_COMMANDER" ? "commander" : "centre-command"}/ide`}
      >
        Open Code Lab
      </Link>
      <FrozenSourceViewer
        key={`${user._id}:${checkpoint?.id || "empty"}`}
        identity={user._id}
        checkpoint={checkpoint}
      />
      {task.data.uatSession && (
        <p>
          Protected Client's Chair until{" "}
          {new Date(task.data.uatSession.protectedUntil).toLocaleString(
            "en-IN",
            {
              timeZone: data.sprint?.data.calendar?.timeZone || "Asia/Kolkata",
            },
          )}
          . Client interruptions wait until this reserved working-time window
          ends.
        </p>
      )}
      {canCapture && (
        <Action
          key={`${task._id}:${task.version}`}
          run={run}
          action="delivery-capture"
          values={{
            teamId: team.teamId,
            taskId: task._id,
            cardVersion: task.version,
            sourceVersion: delivery.sourceVersion,
          }}
          fields={[
            f("commit", "Full immutable commit SHA", "text"),
            f("contributionUrl", "Your commit or pull-request URL", "url"),
            f("contribution", "Your changes and attribution"),
            f(
              "tests",
              "Tests executed: command, expected result, actual result and boundary cases",
            ),
            f("runtimeEvidence", "Actual runtime/test evidence URL", "url"),
          ]}
          label="Capture saved source and Git evidence"
        />
      )}
      <p>
        Source capture records a claim, not an automatic grade. The independent
        final reviewer verifies the frozen source/Git match and actual runtime
        evidence before acceptance.
      </p>
    </section>
  );
}

function AssessmentForm({ delivery, team, kind, run }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const input = (name, label, type = "text") => (
    <label key={name}>
      {label}
      <input name={name} type={type} required />
    </label>
  );
  const confirm = (name, label) => (
    <label key={name}>
      <input
        type="checkbox"
        name={name}
        required={name === "sharedReleaseUnchanged"}
      />{" "}
      {label}
    </label>
  );
  const regression = kind === "REGRESSION_28",
    uat = kind === "PROTECTED_UAT";
  return (
    <form
      className="field-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        setBusy(true);
        const form = new FormData(event.currentTarget),
          body = Object.fromEntries(form);
        for (const key of [
          "sharedReleaseUnchanged",
          "rollbackVerified",
          "protectedWindow",
          "fictionalAccounts",
          "privacyVerified",
        ])
          body[key] = form.has(key);
        if (regression)
          body.checks = delivery.regressionCriteria.map((row) => ({
            id: row.id,
            outcome: form.get(`${row.id}.outcome`),
            evidence: form.get(`${row.id}.evidence`),
            observed: form.get(`${row.id}.observed`),
          }));
        try {
          await run(
            "assessment-record",
            { ...body, teamId: team.teamId, kind },
            setError,
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <h4>Record {kind.replaceAll("_", " ")}</h4>
      <p>
        Record observed results after human execution. Leave unexecuted checks
        unsubmitted; FAIL and BLOCKED are valid findings.
      </p>
      {input("commit", "Assessed full commit SHA")}
      {input("target", "Isolated test application URL", "url")}
      {input("evidence", "Executed evidence URL", "url")}
      <label>
        Environment
        <select name="environment" required defaultValue="">
          <option value="" disabled>
            Choose the actual isolated environment
          </option>
          <option>ISOLATED_STAGING</option>
          <option>ISOLATED_BRANCH</option>
        </select>
      </label>
      {confirm(
        "sharedReleaseUnchanged",
        "The accepted shared release was preserved",
      )}
      {!regression && !uat && (
        <>
          {input("baseline", "Baseline evidence URL", "url")}
          {input("rollback", "Rollback/recovery evidence URL", "url")}
          {confirm(
            "rollbackVerified",
            "Rollback/recovery was actually verified",
          )}
        </>
      )}
      {kind === "INCIDENT" && (
        <>
          {input(
            "incident",
            "Selected incident and reproduction before repair",
          )}
          {input("reproduction", "Pre-repair reproduction evidence URL", "url")}
        </>
      )}
      {uat && (
        <>
          {confirm(
            "protectedWindow",
            "Client's Chair had its protected window",
          )}
          {confirm("fictionalAccounts", "Fictional test accounts were used")}
          {confirm(
            "privacyVerified",
            "User and private-data boundaries were verified",
          )}
        </>
      )}
      {regression &&
        delivery.regressionCriteria.map((row) => (
          <fieldset key={row.id}>
            <legend>
              {row.id} · {row.text}
            </legend>
            <label>
              Actual outcome
              <select name={`${row.id}.outcome`} required defaultValue="">
                <option value="" disabled>
                  Not run
                </option>
                <option>PASS</option>
                <option>FAIL</option>
                <option>BLOCKED</option>
              </select>
            </label>
            {input(`${row.id}.evidence`, "Executed evidence URL", "url")}
            {input(`${row.id}.observed`, "Observed result")}
          </fieldset>
        ))}
      <label>
        Observed findings
        <textarea name="findings" minLength={10} required />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="btn" disabled={busy}>
        {busy ? "Saving evidence…" : "Save MC assessment evidence"}
      </button>
    </form>
  );
}
export default function ScheduledDeliveryPanel({
  data,
  team,
  user,
  run,
  Action,
}) {
  const [section, setSection] = useState("overview"),
    [kind, setKind] = useState("");
  const delivery = data.delivery?.find((row) => row.teamId === team?.teamId);
  if (!delivery) return null;
  const staff = user.role !== "GAMER",
    cc = user.role === "CENTRE_COMMAND",
    active =
      team.kickoff &&
      !["CLOSED", "DRAFT", "NOT_ACCEPTED"].includes(data.sprint.state);
  const selected = delivery.requirements.includes(kind)
    ? kind
    : delivery.requirements[0];
  return (
    <section className="panel" aria-label="Delivery and final assessment">
      <h2>Code delivery and assessed completion</h2>
      <div className="button-row" role="group" aria-label="Delivery sections">
        {[
          ["overview", "Handoff overview"],
          ["assessments", "Assessment evidence"],
          ["documents", "Private final documents"],
        ].map(([value, label]) => (
          <button
            type="button"
            className="btn"
            key={value}
            aria-pressed={section === value}
            onClick={() => setSection(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {section === "overview" && (
        <>
          <p>
            Assigned task → saved Code Lab source → immutable Git commit and
            test evidence → independent feedback → correction and resubmission.
            Open a task to capture or inspect its frozen source.
          </p>
          <p>
            Optional extensions and Administrator's Chair bonuses stay separate
            from core marks, keys and required completion.
          </p>
        </>
      )}
      {section === "assessments" && (
        <>
          {!delivery.requirements.length && (
            <p>
              This sprint has no additional final-assessment evidence package.
            </p>
          )}
          {delivery.assessments.map((row) => (
            <section key={row.kind}>
              <h3>
                {row.kind.replaceAll("_", " ")} · {row.status}
              </h3>
              <p>
                {row.checks
                  ? `${row.passed}/${row.checks} reported PASS. `
                  : ""}
                Commit {row.commit} · Previous evidence remains in history.
              </p>
              {staff &&
                (data.daily || [])
                  .filter(
                    (record) =>
                      record.state === "ASSESSMENT_EVIDENCE" &&
                      record.teamId === team.teamId &&
                      record.data.kind === row.kind,
                  )
                  .map((record) => (
                    <section key={record._id}>
                      <h4>
                        {record._id === row.id
                          ? "Current MC evidence"
                          : "Previous MC evidence"}
                      </h4>
                      <p>
                        {record.data.environment} · {record.data.findings}
                      </p>
                      <a
                        href={record.data.evidence}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Inspect executed evidence
                      </a>
                      {record.data.rollback && (
                        <p>
                          <a
                            href={record.data.rollback}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Inspect rollback/recovery evidence
                          </a>
                        </p>
                      )}
                      {record.data.checks?.map((check) => (
                        <p key={check.id}>
                          {check.id} · {check.outcome} · {check.observed} ·{" "}
                          <a
                            href={check.evidence}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Evidence
                          </a>
                        </p>
                      ))}
                    </section>
                  ))}
              {cc && active && (
                <Action
                  run={run}
                  action="assessment-verify"
                  values={{
                    teamId: team.teamId,
                    kind: row.kind,
                    evidenceId: row.id,
                  }}
                  fields={[
                    {
                      name: "decision",
                      label: "Independent finding",
                      options: ["PASS", "FAIL", "BLOCKED"].map((value) => ({
                        value,
                        label: value,
                      })),
                    },
                    {
                      name: "reason",
                      label: "Independent verification and evidence",
                    },
                  ]}
                  label={`Verify ${row.kind}`}
                />
              )}
            </section>
          ))}
          {staff && !cc && active && delivery.requirements.length > 0 && (
            <>
              <div
                className="button-row"
                role="group"
                aria-label="Required assessment"
              >
                {delivery.requirements.map((value) => (
                  <button
                    type="button"
                    className="btn"
                    key={value}
                    aria-pressed={selected === value}
                    onClick={() => setKind(value)}
                  >
                    {value.replaceAll("_", " ")}
                  </button>
                ))}
              </div>
              <AssessmentForm
                key={`${team.teamId}:${selected}`}
                delivery={delivery}
                team={team}
                kind={selected}
                run={run}
              />
            </>
          )}
          <p>
            MC records the executed evidence; independent CC verifies the
            current record. Use isolated staging or an isolated branch for
            incident and rollback verification.
          </p>
        </>
      )}
      {section === "documents" && (
        <>
          <p>
            Final completion requires the seven CC gates, accepted
            release/regression, passing individual demonstrations and private
            defences, and approved core results. Five distinct human arena
            assessors are required for the standard final arenas.
          </p>
          <p>
            Passport and certificate remain private: assigned MC review →
            independent CC issuance. Players can download only their own issued
            pair; staff access stays restricted to authorized reviewers. Changed
            assessment evidence requires renewed review; earlier documents and
            decisions remain in history.
          </p>
          <p>
            Use the existing final report controls below. Optional work does not
            block core completion.
          </p>
        </>
      )}
    </section>
  );
}
