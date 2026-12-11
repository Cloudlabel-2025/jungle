import test from "node:test";
import assert from "node:assert/strict";
import {
  deliveryProof,
  sourceFiles,
  assessmentEvidence,
  regressionCriteria,
} from "../lib/scheduled-delivery-rules.js";
const evidence = "https://example.invalid/executed",
  commit = "a".repeat(40),
  note = "Actual synthetic observations for this isolated check.";
test("frozen Git proof rejects moving links, wrong repositories, shortened SHAs and conflicting commit identities", () => {
  const repo = { url: "https://github.com/qa/crew", version: 2 };
  const body = {
    commit,
    contributionUrl: `${repo.url}/commit/${commit}`,
    contribution: note,
    tests: note,
    runtimeEvidence: evidence,
  };
  assert.equal(
    deliveryProof(body, repo).status,
    "CLAIMED_AWAITING_INDEPENDENT_VERIFICATION",
  );
  for (const contributionUrl of [
    repo.url,
    `${repo.url}/tree/main`,
    "https://github.com/qa/other/pull/12",
  ])
    assert.throws(() => deliveryProof({ ...body, contributionUrl }, repo));
  assert.throws(() => deliveryProof({ ...body, commit: "abcdef0" }, repo));
  assert.throws(
    () => deliveryProof({ ...body, commit: "b".repeat(40) }, repo),
    /same commit/,
  );
  assert.equal(
    deliveryProof({ ...body, contributionUrl: `${repo.url}/pull/12` }, repo)
      .commit,
    commit,
  );
  assert.throws(() => sourceFiles([{ path: ".env", content: "secret" }]));
  assert.throws(() => sourceFiles([{ path: "../code.js", content: "code" }]));
});
test("the regression record requires all 28 original criteria and preserves failed/blocked results without inventing passes", () => {
  assert.equal(regressionCriteria.length, 28);
  assert.equal(new Set(regressionCriteria.map((row) => row.id)).size, 28);
  const body = {
    commit,
    target: evidence,
    evidence,
    findings: note,
    environment: "ISOLATED_STAGING",
    sharedReleaseUnchanged: true,
    checks: regressionCriteria.map((row) => ({
      id: row.id,
      outcome: "PASS",
      evidence,
      observed: note,
    })),
  };
  assert.equal(assessmentEvidence("REGRESSION_28", body).checks.length, 28);
  assert.throws(
    () =>
      assessmentEvidence("REGRESSION_28", {
        ...body,
        checks: body.checks.slice(1),
      }),
    /28 frozen/,
  );
  assert.throws(
    () =>
      assessmentEvidence("REGRESSION_28", {
        ...body,
        checks: body.checks.map(() => body.checks[0]),
      }),
    /28 frozen/,
  );
  assert.throws(
    () =>
      assessmentEvidence("REGRESSION_28", {
        ...body,
        environment: "PRODUCTION",
      }),
    /isolated/,
  );
  body.checks[0].outcome = "BLOCKED";
  assert.equal(
    assessmentEvidence("REGRESSION_28", body).checks[0].outcome,
    "BLOCKED",
  );
});
