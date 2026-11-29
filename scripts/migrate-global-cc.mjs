import { readFile } from "node:fs/promises";
import { globalCCMigration } from "../lib/global-cc.js";
import { closeCollegeConnections } from "../lib/college-registry.js";
const args = process.argv.slice(2),
  mapping = args.find((a) => a.startsWith("--emails="));
if (args.some((a) => a !== "--apply" && !a.startsWith("--emails=")))
  throw Error("Usage: npm run cc:migrate -- [--apply] [--emails=path.json]");
try {
  const emailOverrides = mapping
    ? JSON.parse(await readFile(mapping.slice(9), "utf8"))
    : {};
  console.log(
    JSON.stringify(
      await globalCCMigration({
        apply: args.includes("--apply"),
        emailOverrides,
      }),
      null,
      2,
    ),
  );
} finally {
  await closeCollegeConnections();
}
