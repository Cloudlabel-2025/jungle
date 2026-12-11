import { hash, text } from "./pilot-rules.js";
import { demand } from "./access-scope.js";
import {
  teamContributionUrl,
  canonicalTeamRepository,
} from "./team-repository.js";
import partA from "./pilot-manifests.json" with { type: "json" };
import partB from "./pilot-part-b.json" with { type: "json" };

export const DELIVERY_POLICY = "scheduled-delivery-v1";
export const LEGACY_DELIVERY_POLICY = "scheduled-execution-v1";
export const scheduledDelivery = (team) =>
  team?.deliveryPolicy === DELIVERY_POLICY;
export const regressionCriteria = [...partA.sprints, ...partB.sprints]
  .filter((s) => s.number < 5)
  .flatMap((s) => s.acceptance);
export function deliveryProof(body, repository) {
  demand(
    repository?.url,
    "CC/MC must assign the team repository before capturing a delivery checkpoint.",
    409,
  );
  const commit = text(body.commit, "Full commit SHA", 40, 64).toLowerCase();
  demand(
    /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit),
    "Use a full immutable commit SHA.",
    400,
  );
  const contributionUrl = teamContributionUrl(
    body.contributionUrl,
    repository.url,
  );
  const parsed = new URL(contributionUrl);
  const match = parsed.pathname.match(/\/(?:commit|commits)\/([a-f0-9]+)\/?$/i);
  demand(
    !match || commit.startsWith(match[1].toLowerCase()),
    "The contribution URL and frozen commit must identify the same commit.",
    400,
  );
  return {
    commit,
    contributionUrl,
    repositoryUrl: canonicalTeamRepository(repository.url),
    repositoryVersion: repository.version,
    contribution: text(body.contribution, "Your attributed contribution"),
    tests: text(
      body.tests,
      "Executed tests, command, expected and observed results",
      20,
      8000,
    ),
    runtimeEvidence: cleanEvidence(body.runtimeEvidence),
    status: "CLAIMED_AWAITING_INDEPENDENT_VERIFICATION",
  };
}
export function cleanEvidence(value) {
  const url = new URL(text(value, "Evidence URL", 8, 2000));
  demand(
    url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash,
    "Use an HTTPS evidence URL without credentials, query strings or fragments.",
    400,
  );
  return url.href;
}
export function sourceFiles(rows) {
  demand(
    Array.isArray(rows) &&
      rows.length > 0 &&
      rows.length <= 640 &&
      new Set(rows.map((row) => row.path)).size === rows.length,
    "A bounded saved source tree is required.",
    400,
  );
  demand(
    rows.every(
      (row) =>
        typeof row.path === "string" &&
        /^[\w./-]{1,120}$/.test(row.path) &&
        !row.path
          .split("/")
          .some(
            (part) =>
              !part ||
              [
                "..",
                ".",
                ".git",
                "node_modules",
                ".env",
                ".env.local",
                "__proto__",
                "constructor",
                "prototype",
              ].includes(part),
          ) &&
        typeof row.content === "string" &&
        row.content.length <= 50000,
    ) &&
      rows.reduce(
        (sum, row) => sum + Buffer.byteLength(row.path + row.content),
        0,
      ) <= 2000000,
    "Save a valid source tree without dependency folders or environment files.",
    400,
  );
  return rows
    .map(({ path, content }) => ({ path, content }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
export const checkpointDigest = (data) =>
  hash({
    files: data.files,
    sourceVersion: data.sourceVersion,
    proof: data.proof,
    taskId: data.taskId,
    by: data.by,
  });
export function assessmentRequirements(number) {
  return number === 3
    ? ["INCIDENT"]
    : number === 4
      ? ["PROTECTED_UAT"]
      : number === 5
        ? ["REGRESSION_28", "RELEASE_ROLLBACK"]
        : [];
}
export function assessmentEvidence(kind, body) {
  const common = {
    commit: text(body.commit, "Assessed commit", 40, 64).toLowerCase(),
    target: cleanEvidence(body.target),
    evidence: cleanEvidence(body.evidence),
    findings: text(body.findings, "Actual observations and findings"),
  };
  demand(
    /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(common.commit),
    "Use a full assessed commit SHA.",
    400,
  );
  demand(
    ["ISOLATED_STAGING", "ISOLATED_BRANCH"].includes(body.environment) &&
      body.sharedReleaseUnchanged === true,
    "Use isolated staging/branch and confirm the accepted shared release is preserved.",
    400,
  );
  if (kind === "REGRESSION_28") {
    demand(
      Array.isArray(body.checks) &&
        body.checks.length === 28 &&
        new Set(body.checks.map((row) => row.id)).size === 28 &&
        regressionCriteria.every((def) =>
          body.checks.some((row) => row.id === def.id),
        ),
      "Record each of the 28 frozen prior acceptance criteria exactly once.",
      400,
    );
    common.checks = regressionCriteria.map((def) => {
      const row = body.checks.find((row) => row.id === def.id);
      demand(
        ["PASS", "FAIL", "BLOCKED"].includes(row.outcome),
        "Record actual PASS, FAIL or BLOCKED for every regression.",
        400,
      );
      return {
        id: def.id,
        criterion: def.text,
        outcome: row.outcome,
        evidence: cleanEvidence(row.evidence),
        observed: text(row.observed, "Executed result"),
      };
    });
  } else if (kind === "PROTECTED_UAT") {
    demand(
      [
        body.protectedWindow,
        body.fictionalAccounts,
        body.privacyVerified,
      ].every((value) => typeof value === "boolean"),
      "Record explicit results for the protected window, fictional accounts and privacy boundaries.",
      400,
    );
    common.protectedWindow = body.protectedWindow;
    common.fictionalAccounts = body.fictionalAccounts;
    common.privacyVerified = body.privacyVerified;
  } else {
    common.baseline = cleanEvidence(body.baseline);
    common.rollback = cleanEvidence(body.rollback);
    demand(
      typeof body.rollbackVerified === "boolean",
      "Record the actual rollback/recovery outcome.",
      400,
    );
    common.rollbackVerified = body.rollbackVerified;
    if (kind === "INCIDENT") {
      common.reproduction = cleanEvidence(body.reproduction);
      common.incident = text(
        body.incident,
        "Selected incident and reproduction before repair",
      );
    }
  }
  return {
    ...common,
    environment: body.environment,
    sharedReleaseUnchanged: true,
  };
}
