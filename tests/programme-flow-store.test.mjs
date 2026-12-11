import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { programmeFlowSnapshot } from "../lib/programme-flow-store.js";

test("programme projection isolates college/cohort/team and preserves saved work and assignments", { skip: !process.env.TEST_MONGODB_URI }, async () => {
  const connections = [];
  const make = async name => {
    const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `phase4_${name}_${randomUUID().replaceAll("-", "")}`, autoIndex: false }).asPromise();
    connections.push(connection);
    return { college: { _id: name }, connection, models: createModels(connection) };
  };
  const inventory = async context => {
    const output = {};
    for (const name of ["academyenrollments", "pilotsprints", "academyworks", "users"])
      output[name] = await context.connection.db.collection(name).find({}).sort({ _id: 1 }).toArray();
    return output;
  };
  try {
    const left = await make("left"), right = await make("right");
    for (const context of [left, right]) {
      await context.connection.db.collection("academyenrollments").insertMany([
        { _id: "academy:crew", cohortId: "alpha", teamId: "crew", curriculumVersion: `${context.college._id}-pinned`, definition: { projectVersion: "saved", secretSource: "MUST_NOT_LEAK" } },
        { _id: "other-cohort", cohortId: "other", teamId: "crew", curriculumVersion: "MUST_NOT_LEAK" },
        { _id: "academy:outside", cohortId: "alpha", teamId: "outside", curriculumVersion: "MUST_NOT_LEAK" },
      ]);
      await context.connection.db.collection("pilotsprints").insertMany([
        { _id: "loaded", cohortId: "alpha", state: "PREVIEW", data: { teams: [{ teamId: "crew", members: ["PRIVATE"] }, { teamId: "outside" }] } },
        { _id: "draft", cohortId: "alpha", state: "DRAFT", data: { teams: [{ teamId: "draft-only" }] } },
      ]);
      await context.connection.db.collection("academyworks").insertOne({ _id: "saved", userId: "me", state: "ACCEPTED", source: "preserve", stars: 3 });
      await context.connection.db.collection("users").insertOne({ _id: "me", teamId: "crew", assignment: "preserve", xp: 123, trophies: 456 });
    }
    const beforeLeft = await inventory(left), beforeRight = await inventory(right);
    const user = { role: "GAMER", teamId: "crew" };
    const shared = { cohortId: "alpha", program: { data: { progressionMode: "COMPLETION" } } };
    for (const context of [left, right]) await runWithCollege(context, async () => {
      const result = await programmeFlowSnapshot(user, { teamIds: ["crew", "outside"] }, shared);
      assert.deepEqual(result.teams, [{ teamId: "crew", academy: true, curriculumVersion: `${context.college._id}-pinned`, projectVersion: "saved", sprints: true }]);
      assert.doesNotMatch(JSON.stringify(result), /PRIVATE|MUST_NOT_LEAK/);
      const staff = await programmeFlowSnapshot({ role: "MISSION_COMMANDER" }, { teamIds: ["draft-only"] }, shared);
      assert.deepEqual(staff.teams, [{ teamId: "draft-only", academy: false, sprints: false }]);
      assert.deepEqual(await programmeFlowSnapshot(user, { teamIds: ["crew"] }, shared, { flight: true }), { entryMode: "COMPLETION", teams: [] });
    });
    assert.deepEqual(await inventory(left), beforeLeft);
    assert.deepEqual(await inventory(right), beforeRight);
  } finally {
    for (const connection of connections) { await connection.dropDatabase(); await connection.close(); }
  }
});
