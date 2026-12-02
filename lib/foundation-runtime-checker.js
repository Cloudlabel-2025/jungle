// Shared checking code bundled for Node in the private WebContainer.
import { createHash } from "node:crypto";
import { canonicalFoundationSource } from "./foundation-source-contract.js";
import { checkFoundationBehaviorContract } from "./foundation-behavior.js";

export function checkRuntimeContract(contract, files) {
  if (contract?.version !== 1) throw Error("Runtime check tools are outdated. Refresh Code Lab and try again.");
  const paths = Object.keys(contract.files);
  if (Object.keys(files).length !== paths.length || Object.keys(files).some(path => !Object.hasOwn(contract.files, path)) ||
      Object.values(files).some(source => typeof source !== "string" || source.includes("\0") || source.length > 80000) ||
      Object.values(files).reduce((sum, source) => sum + source.length, 0) > 180000)
    return [{ file: "Project files", field: "File limits", expected: "Keep the supplied files; maximum 80,000 characters per file and 180,000 total, without null characters." }];
  return paths.flatMap(path => {
    try {
      const rule = contract.files[path];
      const hash = createHash("sha256").update(canonicalFoundationSource(path, files[path], contract.task)).digest("hex");
      if (hash === rule.hash) return [];
      if (rule.behavior) return checkFoundationBehaviorContract(rule.behavior, files[path]).map(error => ({ file: path, ...error }));
      return [{ file: path, field: "Project integrity", expected: "Keep the supplied shared files and tests intact; repair your assigned file." }];
    } catch (error) {
      return [{ file: path, field: "File syntax", found: error.message, expected: "Valid source in the named file." }];
    }
  });
}
