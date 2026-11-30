"use client";
import { useEffect, useRef, useState } from "react";
import { fileTree } from "@/lib/team-lab-project.js";
import Link from "./WorkspaceLink";
import { awaitRuntimeStartup } from "@/lib/runtime-startup.js";

// No editable terminal, credentials, server evaluator or production DB access.
export default function FoundationRuntime({ files, level = 1 }) {
  const runtime = useRef(null),
    job = useRef(null),
    alive = useRef(true),
    controller = useRef(null),
    unsubscribe = useRef(null);
  const [busy, setBusy] = useState(false),
    [log, setLog] = useState(""),
    [error, setError] = useState(""),
    [preview, setPreview] = useState("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controller.current?.abort();
      unsubscribe.current?.();
      job.current?.kill();
      runtime.current?.teardown();
      runtime.current = null;
    };
  }, []);
  const append = (text) => {
    if (alive.current) setLog((previous) => (previous + text).slice(-14000));
  };
  async function run(mode = "test") {
    if (busy) return;
    setBusy(true);
    setLog("");
    setError("");
    job.current?.kill();
    setPreview("");
    const abort = new AbortController();
    controller.current = abort;
    const wait = (promise) =>
      awaitRuntimeStartup(promise, { signal: abort.signal, timeoutMs: 120000 });
    try {
      if (!window.crossOriginIsolated)
        throw Error(
          "Open Code Lab in a separate tab to enable the isolated Node runner. Saved progress and structural checks remain available here.",
        );
      if (!runtime.current) {
        const { WebContainer } = await import("@webcontainer/api");
        runtime.current = await awaitRuntimeStartup(
          WebContainer.boot({
            coep: "credentialless",
            workdirName: "private-investigation",
          }),
          {
            signal: abort.signal,
            timeoutMs: 30000,
            releaseLate: (late) => late.teardown(),
          },
        );
        unsubscribe.current = runtime.current.on(
          "server-ready",
          (port, url) => {
            try {
              const parsed = new URL(url);
              if (
                alive.current &&
                port === 3000 &&
                ["https:", "http:"].includes(parsed.protocol) &&
                parsed.origin !== location.origin
              )
                setPreview(parsed.href);
            } catch {}
          },
        );
      }
      await wait(runtime.current.mount(fileTree(files)));
      for (const [command, args] of [
        ["npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"]],
        mode === "preview" ? ["node", ["server/index.js"]] : ["npm", ["test"]],
      ]) {
        append(`\n> ${command} ${args.join(" ")}\n`);
        const process = await wait(runtime.current.spawn(command, args));
        job.current = process;
        process.output
          .pipeTo(new WritableStream({ write: append }))
          .catch(() => {});
        if (mode === "preview" && command === "node") {
          append(
            "\nStarting your private application. Close the runner to stop it.\n",
          );
          process.exit.then((code) => {
            if (alive.current && code !== 0)
              setError(
                "The application stopped. Inspect its output and repair the startup failure.",
              );
          });
          return;
        }
        const exit = await wait(process.exit);
        job.current = null;
        if (exit !== 0)
          throw Error(
            "The practice command failed. Inspect the output, repair your files and run it again.",
          );
      }
      append(
        "\nIsolated Node tests passed. Use Run checks and Complete task to save the official result.\n",
      );
    } catch (e) {
      job.current?.kill();
      job.current = null;
      if (alive.current) setError(e.message);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  return (
    <section
      className="foundation-runtime"
      aria-label="Isolated Node practice runner"
    >
      <p>
        Runs Node.js, Express HTTP requests and Mongoose schema validation.
        Persistence tests use a private in-memory repository; they do not
        certify a live MongoDB deployment.
      </p>
      <button className="btn" disabled={busy} onClick={() => run("test")}>
        {busy ? "Running private tests…" : "Run Node integration tests"}
      </button>
      <button className="btn" disabled={busy} onClick={() => run("preview")}>
        Run application
      </button>
      {busy && (
        <button
          className="btn"
          onClick={() => {
            controller.current?.abort();
            job.current?.kill();
          }}
        >
          Stop runner
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <Link href={`/gamer/ide?level=${level}`} target="_blank" className="btn">
        Open standalone Code Lab
      </Link>
      <pre aria-live="polite">{log || "No process started."}</pre>
      {preview && (
        <iframe
          className="academy-repair-preview"
          title="Private running full-stack application"
          sandbox="allow-scripts allow-forms allow-same-origin"
          src={preview}
          allow="cross-origin-isolated"
        />
      )}
    </section>
  );
}
