import test from "node:test";
import assert from "node:assert/strict";
import { validateSetup, publicConfig, projectRecord, frozenRubric } from "../lib/day-one-rules.js";
import { buildDayOneSetup, preparedSetupMatches } from "../lib/day-one-setup.js";
import { SCHEDULED_BASELINE_POLICY } from "../lib/day-one-policy.js";
import { fixtureConfig } from "./day-one-fixture.mjs";

test("new scheduled configuration pins 90 minutes and four questions without changing D05 weights", () => {
  const config = validateSetup({ ...fixtureConfig(), durationMinutes: 5 }, { scheduled: true });
  assert.equal(config.durationMinutes, 90);
  assert.equal(config.baselinePolicy, SCHEDULED_BASELINE_POLICY);
  assert.equal(config.genres.length, 4);
  assert.deepEqual(config.rubric, frozenRubric);
  assert.equal(config.rubric.reduce((sum, row) => sum + row.max, 0), 33);
  assert.throws(() => validateSetup({ ...config, selectionMode: "research-2026-11-12" }, { scheduled: true }), /four CC-approved/);
  assert.throws(() => validateSetup({ ...config, genres: config.genres.slice(0, 3) }, { scheduled: true }), /four distinct/);
  assert.throws(() => validateSetup({ ...config, rubric: [] }, { scheduled: true }), /frozen/);
  assert.throws(() => validateSetup({ ...config, closingCutoff: "2026-11-02T04:00:00Z" }, { scheduled: true }), /90 minutes/);
});
test("completion validation cannot inherit a forged scheduled timer tag", () => {
  const config = validateSetup({ ...fixtureConfig(), baselinePolicy: SCHEDULED_BASELINE_POLICY, durationMinutes: 90 });
  assert.equal(config.durationMinutes, 30);
  assert.equal(config.baselinePolicy, undefined);
});
test("scheduled public projections omit CC criterion details while CC and saved historical results retain them", () => {
  const config = validateSetup(fixtureConfig(), { scheduled: true });
  const record = { _id: "record", data: { config, submissions: [], ledger: [], assessment: { total: 21, max: 33 } } };
  for (const role of ["MISSION_COMMANDER", "GAMER"]) {
    const projected = projectRecord(record, role);
    assert.equal(projected.config.durationMinutes, 90);
    assert.equal(projected.config.rubric, undefined);
    assert.equal(projected.config.rubricVersion, undefined);
    assert.equal(projected.config.markingInstructions, undefined);
    assert.equal(projected.assessment, undefined);
  }
  assert.deepEqual(projectRecord(record, "CENTRE_COMMAND").config.rubric, frozenRubric);
  assert.equal(projectRecord(record, "CENTRE_COMMAND").assessment.total, 21);
  assert.deepEqual(publicConfig(fixtureConfig()).rubric, frozenRubric, "older packs retain their projection policy");
});
test("scheduled setup builder uses 90-minute windows and prepared-policy differences require preparation", () => {
  const base = fixtureConfig();
  const values = { day: base.day, startTime: "09:00", endTime: "17:00", selectionMode: "legacy", setupPolicy: SCHEDULED_BASELINE_POLICY };
  const config = buildDayOneSetup(base, values);
  assert.equal(config.durationMinutes, 90);
  assert.equal(config.baselinePolicy, SCHEDULED_BASELINE_POLICY);
  assert.throws(() => buildDayOneSetup(base, { ...values, endTime: "10:00" }), /90 minutes/);
  assert.equal(preparedSetupMatches(config, { ...config, baselinePolicy: undefined, durationMinutes: 30 }), false);
});
