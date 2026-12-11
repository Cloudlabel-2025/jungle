import mongoose from "mongoose";
import { AsyncResource } from "node:async_hooks";
import { connect } from "./db.js";
import { collegeContext } from "./college-context.js";

// A state read fans out across many collections. Bound assembly per database
// connection so a class burst does not fill the pool with thousands of reads.
// This schedules work only: every granted turn builds a new authorized state.
export const STATE_READ_CONCURRENCY = 8;
export function createStateReadScheduler(concurrency = STATE_READ_CONCURRENCY, waitingLimit = 128) {
  const connections = new WeakMap();
  return (connection, work, signal) => new Promise((resolve, reject) => {
    const aborted = () => Object.assign(new Error("State read cancelled."), { name: "AbortError", status: 499 });
    if (signal?.aborted) { reject(aborted()); return; }
    let pool = connections.get(connection);
    if (!pool) connections.set(connection, (pool = { active: 0, waiting: [] }));
    if (pool.active >= concurrency && pool.waiting.length >= waitingLimit) {
      reject(Object.assign(new Error("Workspace reads are busy. Please try again."), { status: 503 })); return;
    }
    const cleanup = () => { if (!pool.active && !pool.waiting.length) connections.delete(connection); };
    const pump = () => {
      while (pool.active < concurrency && pool.waiting.length) {
        const job = pool.waiting.shift();
        job.signal?.removeEventListener("abort", job.abort);
        pool.active++;
        Promise.resolve().then(job.work).then(job.resolve, job.reject).finally(() => {
          pool.active--; pump(); cleanup();
        });
      }
    };
    // Admission can be triggered by another request finishing. Preserve this
    // request's Next cookies/headers and tenant context when its work starts.
    const job = { work: AsyncResource.bind(work, "StateRead"), signal, resolve, reject, abort: null };
    job.abort = () => {
      const index = pool.waiting.indexOf(job);
      if (index < 0) return;
      pool.waiting.splice(index, 1); reject(aborted()); cleanup();
    };
    signal?.addEventListener("abort", job.abort, { once: true });
    pool.waiting.push(job); pump();
  });
}

const schedule = createStateReadScheduler();
export async function withStateRead(work, { signal } = {}) {
  await connect();
  return schedule(collegeContext()?.connection || mongoose.connection, work, signal);
}
