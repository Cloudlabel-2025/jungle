import test from "node:test";
import assert from "node:assert/strict";
import {
  flightObservation,
  flightReaction,
  reactionMessage,
  FLIGHT_REACTION_MS,
} from "../lib/flight-feedback.js";
import { createGameAudio, audioPreferences } from "../lib/game-audio.js";

const snapshot = (overrides = {}) => ({
  user: {
    _id: "player",
    role: "GAMER",
    cohortId: "cohort",
    hp: 5,
    energy: 3,
    xp: 90,
    trophies: 290,
    ...overrides,
  },
  college: { id: "college" },
  serverTime: "2026-11-29T10:00:00Z",
  dayOne: { records: [] },
  weekOneProgram: {},
});
const before = () => flightObservation(snapshot());
const after = (overrides = {}) =>
  flightObservation({
    ...snapshot(overrides),
    serverTime: "2026-11-29T10:00:01Z",
  });

test("first load, reload baseline, other tenants and stale/out-of-order responses produce no effects", () => {
  const next = after({ xp: 600, trophies: 600, hp: 2 });
  assert.equal(flightReaction(null, next), null);
  assert.equal(flightReaction(next, next), null);
  assert.equal(flightReaction(next, before()), null);
  assert.equal(
    flightReaction(before(), { ...next, scope: "another-college:player" }),
    null,
  );
  assert.equal(flightReaction(next, { ...next, time: next.time + 1000 }), null);
});
test("XP, trophies, level-up, promotion and earned stars form one confirmed reward", () => {
  const data = {
    ...snapshot({ xp: 110, trophies: 310 }),
    serverTime: "2026-11-29T10:00:01Z",
    weekOneProgram: {
      progression: { levels: [{ day: 2, completed: true, stars: 3 }] },
    },
  };
  const event = flightReaction(before(), flightObservation(data));
  assert.equal(event.kind, "reward");
  assert.equal(event.xp, 20);
  assert.equal(event.trophies, 20);
  assert.equal(event.levelUp, 2);
  assert.equal(event.league.direction, "promotion");
  assert.deepEqual(event.levels, [{ day: 2, completed: true, stars: 3 }]);
  assert.equal(FLIGHT_REACTION_MS, 1700);
  assert.match(reactionMessage(event), /Level 2/);
});
test("life loss takes priority over energy loss and cannot turn into a reward celebration", () => {
  const event = flightReaction(before(), after({ hp: 4, energy: 1, xp: 100 }));
  assert.equal(event.kind, "life");
  assert.equal(event.life, 1);
  assert.equal(event.energy, 2);
  assert.match(reactionMessage(event), /1 life lost/);
  assert.equal(flightReaction(before(), after({ energy: 2 })).kind, "energy");
  assert.equal(flightReaction(before(), after()), null);
});
test("restoring lives/energy is not a loss; result reviews and league demotions are distinguished", () => {
  assert.equal(
    flightReaction(after({ hp: 1, energy: 1 }), {
      ...after(),
      time: Date.parse("2026-11-29T10:00:02Z"),
    }),
    null,
  );
  const reviewed = { ...after({ xp: 100 }), reviews: "review-1" };
  assert.equal(flightReaction(before(), reviewed).kind, "review");
  assert.match(
    reactionMessage(flightReaction(before(), reviewed)),
    /staff feedback/,
  );
  const demotion = flightReaction(after({ trophies: 310 }), {
    ...after({ trophies: 290 }),
    time: Date.parse("2026-11-29T10:00:02Z"),
  });
  assert.equal(demotion.kind, "demotion");
  assert.equal(demotion.league.direction, "demotion");
});
test("equal/lower retry stars do not invent trophies or completion awards", () => {
  const first = {
    ...before(),
    levels: [{ day: 4, completed: true, stars: 3 }],
  };
  assert.equal(
    flightReaction(first, {
      ...after(),
      levels: [{ day: 4, completed: true, stars: 2 }],
    }),
    null,
  );
  const retry = flightReaction(first, {
    ...after({ xp: 100 }),
    levels: [{ day: 4, completed: true, stars: 2 }],
  });
  assert.equal(retry.xp, 10);
  assert.equal(retry.trophies, 0);
  assert.deepEqual(retry.levels, []);
});
test("audio preferences reject invalid values and clamp volume", () => {
  assert.deepEqual(
    audioPreferences({ volume: NaN, muted: "false" }),
    audioPreferences(),
  );
  assert.equal(audioPreferences({ volume: 10 }).volume, 1);
  assert.equal(audioPreferences({ volume: -1 }).volume, 0);
  assert.equal(audioPreferences({ effects: false, kiko: false }).muted, false);
  assert.equal(audioPreferences({ muted: true }).muted, true);
});
test("audio requires unlocking, respects separate channels/mute, and stops the rotor when hidden or travel ends", async (t) => {
  const original = globalThis.AudioContext,
    instances = [];
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  });
  class Audio {
    constructor() {
      this.state = "suspended";
      this.currentTime = 0;
      this.sampleRate = 100;
      this.destination = {};
      this.sources = [];
      instances.push(this);
    }
    node() {
      return {
        gain: param(),
        frequency: param(),
        connect() {},
        disconnect() {},
        start() {
          this.started = true;
        },
        stop() {
          this.stopped = true;
        },
      };
    }
    createGain() {
      return this.node();
    }
    createBiquadFilter() {
      return this.node();
    }
    createOscillator() {
      const node = this.node();
      this.sources.push(node);
      return node;
    }
    createBufferSource() {
      const node = this.node();
      this.sources.push(node);
      return node;
    }
    createBuffer(channels, length) {
      return { getChannelData: () => new Float32Array(length) };
    }
    async resume() {
      this.state = "running";
    }
    async close() {
      this.state = "closed";
    }
  }
  globalThis.AudioContext = Audio;
  t.after(() => {
    globalThis.AudioContext = original;
  });
  const engine = createGameAudio();
  t.after(() => engine.dispose());
  engine.configure({ muted: true });
  engine.travel(true);
  engine.cue("reward");
  assert.equal(instances.length, 0);
  assert.equal(await engine.unlock(), false);
  assert.equal(instances.length, 0);
  engine.configure({
    muted: false,
    effects: false,
    kiko: true,
    ambience: false,
  });
  assert.equal(await engine.unlock(), true);
  const context = instances[0];
  engine.cue("click");
  assert.equal(context.sources.length, 0);
  engine.cue("arrival", "kiko");
  assert.equal(context.sources.length, 3);
  context.currentTime += 1;
  engine.configure({
    muted: false,
    effects: true,
    kiko: false,
    ambience: false,
  });
  const rotor = context.sources.slice(-2);
  assert.equal(rotor.length, 2);
  assert(rotor.every((node) => node.started));
  const count = context.sources.length;
  engine.travel(true);
  assert.equal(context.sources.length, count);
  engine.visibility(true);
  assert(rotor.every((node) => node.stopped));
  engine.cue("reward");
  assert.equal(context.sources.length, count);
  engine.visibility(false);
  const freshRotor = context.sources.slice(-2);
  assert(freshRotor.every((node) => node.started && !node.stopped));
  engine.travel(false);
  for (const [cue, notes] of [
    ["mission-task", 3],
    ["mission-personal", 4],
    ["mission-team", 5],
  ]) {
    context.currentTime += 1;
    const before = context.sources.length;
    engine.cue(cue);
    assert.equal(
      context.sources.length - before,
      notes,
      `${cue} plays its own short chime`,
    );
  }
  context.currentTime += 1;
  const beforeParty = context.sources.length;
  engine.cue("party");
  assert.equal(
    context.sources.length - beforeParty,
    6,
    "one synthesized pop and five fanfare notes",
  );
  assert(
    context.sources
      .slice(beforeParty)
      .every((node) => node.started && node.stopped),
  );
  context.currentTime += 1;
  engine.configure({ effects: false, kiko: false });
  const afterParty = context.sources.length;
  engine.cue("party");
  assert.equal(
    context.sources.length,
    afterParty,
    "party sound respects disabled effects",
  );
  engine.configure({ effects: true, kiko: false });
  assert(freshRotor.every((node) => node.stopped));
  context.currentTime += 1;
  const silentCount = context.sources.length;
  engine.cue("arrival", "kiko");
  assert.equal(context.sources.length, silentCount);
  engine.configure({ muted: true, effects: true });
  engine.cue("reward");
  assert.equal(context.sources.length, silentCount);
  engine.dispose();
  assert.equal(context.state, "closed");
});
