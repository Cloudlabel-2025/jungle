// Server-only: publish test observations and integrity hashes, never solutions.
import { createHash } from "node:crypto";
import { learningCatalog } from "./academy-learning-catalog.js";
import { foundationBehaviorContract, hasFoundationBehavior } from "./foundation-behavior.js";
import { canonicalFoundationSource } from "./foundation-source-contract.js";
import { academyTaskGuides } from "./academy-task-guidance.js";

const cache = new Map();
export function foundationRuntimeContract(reference, level) {
  if (!hasFoundationBehavior(reference.task)) return undefined;
  const key = createHash("sha256").update(JSON.stringify([reference.task.id, reference.files])).digest("hex");
  if (cache.has(key)) return cache.get(key);
  const contract = {
    version: 1,
    task: { id: reference.task.id, file: reference.task.file },
    files: Object.fromEntries(Object.entries(reference.files).map(([path, source]) => {
      const task = learningCatalog.find(row => row.level === level && row.file === path);
      return [path, {
        hash: createHash("sha256").update(canonicalFoundationSource(path, source, reference.task)).digest("hex"),
        ...(hasFoundationBehavior(task) ? {
          behavior: foundationBehaviorContract(task),
          requirements: academyTaskGuides[`${level}:${task.id}`]?.requirements,
        } : {}),
      }];
    })),
  };
  if (cache.size >= 64) cache.clear();
  cache.set(key, contract);
  return contract;
}
