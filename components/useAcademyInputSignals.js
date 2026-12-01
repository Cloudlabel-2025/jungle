"use client";
import { useEffect, useRef } from "react";
import collegeFetch, { collegeStorageKey } from "@/lib/college-fetch.js";
import { inputSignalLabels } from "@/lib/assessed-input-policy.js";

export default function useAcademyInputSignals(work, enabled, onFirstBlock) {
  const queue = useRef(null),
    firstBlock = useRef(onFirstBlock);
  firstBlock.current = onFirstBlock;
  useEffect(() => {
    if (!enabled) return;
    const state = { counts: {}, sending: false, closed: false };
    queue.current = state;
    async function flush(keepalive = false) {
      if (state.sending || !Object.keys(state.counts).length) return;
      state.sending = true;
      const counts = state.counts;
      state.counts = {};
      try {
        const response = await collegeFetch("/api/academy?view=input-signals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive,
          body: JSON.stringify({ workId: work._id, counts }),
        });
        if (!response.ok) throw Error("Signal unavailable");
      } catch {
        // Reporting is best-effort and never blocks typing, saving or submitting.
        if (!state.closed)
          for (const [kind, count] of Object.entries(counts))
            state.counts[kind] = Math.min(
              100,
              (state.counts[kind] || 0) + count,
            );
      } finally {
        state.sending = false;
      }
    }
    const interval = setInterval(() => flush(), 15000);
    const leaving = () => flush(true);
    window.addEventListener("pagehide", leaving);
    return () => {
      state.closed = true;
      clearInterval(interval);
      window.removeEventListener("pagehide", leaving);
      flush(true);
      if (queue.current === state) queue.current = null;
    };
  }, [work._id, enabled]);
  return (kind) => {
    if (!enabled || !Object.hasOwn(inputSignalLabels, kind)) return;
    const state = queue.current;
    if (state && !state.closed)
      state.counts[kind] = Math.min(100, (state.counts[kind] || 0) + 1);
    if (kind !== "LARGE_EDIT" && firstBlock.current) {
      try {
        const key = collegeStorageKey(`code-input-guide:${work.userId}`);
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "seen");
      } catch {
        return;
      }
      firstBlock.current();
    }
  };
}
