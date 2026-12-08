import test from "node:test";
import assert from "node:assert/strict";
import {
  academyMilestoneState as state,
  academyMilestoneEvent as event,
  academyMilestoneDialogue as speech,
  academyMilestoneValid as valid,
} from "../lib/academy-milestones.js";
const fixture = () => ({
  members: [
    { _id: "p", name: "Maya" },
    { _id: "q", name: "Ravi" },
  ],
  levels: [{ number: 1, tasksComplete: false, complete: false }],
  works: [
    ...Array.from({ length: 2 }, (_, i) => ({
      _id: `p${i}`,
      userId: "p",
      level: 1,
      taskNumber: i + 1,
      state: "WORKING",
      staffApprovalRequired: true,
    })),
    {
      _id: "q0",
      userId: "q",
      level: 1,
      state: "WORKING",
      staffApprovalRequired: true,
    },
  ],
  rewards: [],
});

test("returning after approval introduces the next level once and never unlocks an unapproved level", () => {
  const data = fixture();
  data.works.forEach((w) => {
    w.state = "ACCEPTED";
    w.levelReview = { decision: "ACCEPT", stars: 3 };
  });
  data.levels = [
    { number: 1, tasksComplete: true, complete: true },
    { number: 2, name: "Build the next camp", unlocked: true, complete: false },
  ];
  data.works.push({
    _id: "next",
    userId: "p",
    level: 2,
    state: "WORKING",
    submissionVersion: 0,
    taskNumber: 1,
  });
  const after = state(data, "p", 2),
    cue = event(undefined, after);
  assert.equal(cue.kind, "transition");
  assert.match(speech(cue).title, /Level 2 is unlocked/);
  assert.match(speech(cue).text, /cleared Level 1/);
  assert.match(speech(cue).text, /3 overall stars/);
  data.rewardReceipts = [
    {
      _id: "old-paid",
      details: { userId: "p", level: 1, attempt: 0, xp: 180, trophies: 36 },
    },
  ];
  assert.equal(
    event(after, state(data, "p", 2)).kind,
    "reward",
    "a missed reward reveal is recovered even when the next-level welcome was already seen",
  );
  assert.equal(
    state(data, "p", 2).previousRewardReceipt.xp,
    180,
    "next-level avatar carries the previous level's actual receipt",
  );
  assert.equal(
    event(JSON.parse(JSON.stringify(after)), after),
    null,
    "seen transition does not repeat on refresh",
  );
  data.works.at(-1).state = "ACCEPTED";
  assert.equal(state(data, "p", 2).transitionReady, false);
  assert.equal(
    valid(cue, state(data, "p", 2)),
    false,
    "a stale welcome closes after progress",
  );
  data.works.at(-1).state = "WORKING";
  data.levels[0].complete = false;
  data.levels[1].unlocked = false;
  assert.equal(
    event(undefined, state(data, "p", 2)),
    null,
    "approval gate cannot be bypassed by the avatar",
  );
});
test("accepted task, personal finish, team review and approved clearance have separate milestones", () => {
  const data = fixture();
  let before = state(data, "p", 1);
  data.works[0].result = { passed: true };
  assert.equal(
    event(before, state(data, "p", 1)),
    null,
    "passing checks isn't acceptance",
  );
  data.works[0].state = "ACCEPTED";
  let after = state(data, "p", 1),
    cue = event(before, after);
  assert.equal(cue.kind, "task");
  assert.match(speech(cue).title, /Task 1 complete/);
  assert.equal(after.personal, false);
  before = after;
  data.works[1].state = "ACCEPTED";
  after = state(data, "p", 1);
  cue = event(before, after);
  assert.equal(cue.kind, "personal");
  assert.match(speech(cue).text, /teammates finish/);
  assert.equal(after.cleared, false);
  before = after;
  data.works[2].state = "ACCEPTED";
  data.levels[0].tasksComplete = true;
  after = state(data, "p", 1);
  cue = event(before, after);
  assert.equal(cue.kind, "team");
  assert.match(speech(cue).text, /wait for CC\/MC/);
  assert.equal(after.cleared, false);
  before = after;
  data.works
    .slice(0, 2)
    .forEach((w) => (w.levelReview = { decision: "ACCEPT", stars: 2 }));
  after = state(data, "p", 1);
  assert.equal(event(before, after).kind, "approved");
  before = after;
  data.works[2].levelReview = { decision: "ACCEPT", stars: 3 };
  data.levels[0].complete = true;
  after = state(data, "p", 1);
  cue = event(before, after);
  assert.equal(cue.kind, "cleared");
  assert.match(speech(cue).text, /all required CC\/MC approvals/);
  assert.equal(
    event(JSON.parse(JSON.stringify(after)), after),
    null,
    "refresh doesn't replay milestones",
  );
  assert.equal(
    event(undefined, after),
    null,
    "old cleared levels don't celebrate on first load",
  );
});
test("simultaneous last personal and team task gives one combined crew celebration", () => {
  const data = fixture();
  data.works[1].state = "ACCEPTED";
  data.works[2].state = "ACCEPTED";
  const before = state(data, "p", 1);
  data.works[0].state = "ACCEPTED";
  data.levels[0].tasksComplete = true;
  const cue = event(before, state(data, "p", 1));
  assert.equal(cue.kind, "team");
  assert.match(speech(cue).text, /Task 1 complete/);
});
test("retries and archived or discontinued rows cannot clear the original level", () => {
  const data = fixture();
  data.works.forEach((w) => (w.state = "ACCEPTED"));
  data.levels[0].tasksComplete = true;
  data.works.push(
    {
      _id: "retry",
      retryAttempt: 1,
      userId: "p",
      level: 1,
      state: "WORKING",
      staffApprovalRequired: true,
    },
    {
      _id: "archived",
      userId: "p",
      level: 1,
      state: "WORKING",
      archivedAt: "now",
    },
    { _id: "former", userId: "inactive", level: 1, state: "WORKING" },
  );
  assert.equal(state(data, "p", 1).total, 2);
  let before = state(data, "p", 1, 1);
  assert.equal(before.total, 1);
  data.works[3].state = "ACCEPTED";
  let after = state(data, "p", 1, 1);
  let cue = event(before, after);
  assert.equal(cue.kind, "personal");
  assert.match(speech(cue).text, /retry tasks are complete/);
  assert.equal(after.cleared, false);
  assert.equal(after.approved, false);
  data.works[3].levelReview = { decision: "ACCEPT", stars: 3 };
  cue = event(after, state(data, "p", 1, 1));
  assert.equal(cue.kind, "approved");
  assert.match(speech(cue).text, /reduced rewards/);
});
test("transferred unfinished assignments revoke personal completion; new totals drive the next celebration", () => {
  const data = fixture();
  data.works.slice(0, 2).forEach((w) => (w.state = "ACCEPTED"));
  const old = state(data, "p", 1);
  assert.equal(old.personal, true);
  data.works.push({
    _id: "transferred",
    userId: "p",
    level: 1,
    taskNumber: 3,
    state: "WORKING",
  });
  let next = state(data, "p", 1);
  assert.equal(next.personal, false);
  assert.equal(event(old, next), null);
  data.works[3].state = "ACCEPTED";
  const cue = event(next, state(data, "p", 1));
  assert.equal(cue.kind, "personal");
  assert.match(speech(cue).title, /All 3/);
  assert.notEqual(cue.id, event(undefined, old).id);
});
test("joining a waiting level explains current status without replaying old task confetti", () => {
  const data = fixture();
  data.works[0].state = "ACCEPTED";
  assert.equal(event(undefined, state(data, "p", 1)), null);
  data.works[1].state = "ACCEPTED";
  assert.equal(event(undefined, state(data, "p", 1)).kind, "personal");
  data.works[2].state = "ACCEPTED";
  assert.equal(
    state(data, "p", 1).team,
    false,
    "server must confirm all required team tasks",
  );
});
test("a returned task can celebrate its next accepted revision without replaying the old one", () => {
  const data = fixture();
  let before = state(data, "p", 1);
  data.works[0].state = "ACCEPTED";
  data.works[0].version = 1;
  const first = event(before, state(data, "p", 1));
  data.works[0].state = "WORKING";
  data.works[0].version = 2;
  before = state(data, "p", 1);
  data.works[0].state = "ACCEPTED";
  data.works[0].version = 3;
  const corrected = event(before, state(data, "p", 1));
  assert.equal(corrected.kind, "task");
  assert.notEqual(corrected.id, first.id);
  assert.equal(event(corrected.state, corrected.state), null);
});
