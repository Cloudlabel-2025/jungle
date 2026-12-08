// Original procedural audio. No recordings, samples, remote requests or music libraries.
export const defaultGameAudio = Object.freeze({
  muted: false,
  effects: true,
  kiko: true,
  ambience: false,
  volume: 0.35,
});
export function audioPreferences(value) {
  const prefs = { ...defaultGameAudio };
  for (const key of ["muted", "effects", "kiko", "ambience"])
    if (typeof value?.[key] === "boolean") prefs[key] = value[key];
  if (Number.isFinite(value?.volume))
    prefs.volume = Math.max(0, Math.min(1, value.volume));
  return prefs;
}

export function createGameAudio() {
  let context,
    master,
    prefs = { ...defaultGameAudio },
    hidden = false,
    flying = false,
    lastCue = -Infinity;
  const loops = new Map(),
    voices = new Set();
  const active = () =>
    context?.state === "running" && !hidden && !prefs.muted && prefs.volume > 0;
  function stopLoop(name) {
    const loop = loops.get(name);
    if (!loop) return;
    const end = context.currentTime + 0.12;
    loop.gain.gain.cancelScheduledValues(context.currentTime);
    loop.gain.gain.setTargetAtTime(0, context.currentTime, 0.025);
    for (const node of loop.sources) {
      try {
        node.stop(end);
      } catch {}
    }
    setTimeout(() => loop.nodes.forEach((node) => node.disconnect()), 180);
    loops.delete(name);
  }
  function tone(freq, offset, length, level, type = "sine") {
    const start = context.currentTime + offset,
      oscillator = context.createOscillator(),
      gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(gain);
    gain.connect(master);
    voices.add(oscillator);
    oscillator.onended = () => {
      voices.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
  }
  function startLoop(name) {
    if (loops.has(name) || !active()) return;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(
      name === "rotor" ? 0.13 : 0.035,
      context.currentTime,
      0.25,
    );
    gain.connect(master);
    const nodes = [gain],
      sources = [];
    if (name === "rotor") {
      const buffer = context.createBuffer(
          1,
          context.sampleRate * 2,
          context.sampleRate,
        ),
        samples = buffer.getChannelData(0);
      let seed = 143;
      for (let i = 0; i < samples.length; i++) {
        seed = (seed * 16807) % 2147483647;
        samples[i] = seed / 1073741823.5 - 1;
      }
      const noise = context.createBufferSource(),
        filter = context.createBiquadFilter(),
        pulse = context.createOscillator(),
        depth = context.createGain();
      noise.buffer = buffer;
      noise.loop = true;
      filter.type = "lowpass";
      filter.frequency.value = 320;
      pulse.frequency.value = 17;
      depth.gain.value = 0.35;
      const chopper = context.createGain();
      chopper.gain.value = 0.55;
      noise.connect(filter);
      filter.connect(chopper);
      pulse.connect(depth);
      depth.connect(chopper.gain);
      chopper.connect(gain);
      nodes.push(noise, filter, pulse, depth, chopper);
      sources.push(noise, pulse);
    } else {
      for (const frequency of [130.81, 196, 261.63]) {
        const oscillator = context.createOscillator();
        oscillator.frequency.value = frequency;
        oscillator.connect(gain);
        nodes.push(oscillator);
        sources.push(oscillator);
      }
    }
    sources.forEach((source) => source.start());
    loops.set(name, { gain, sources, nodes });
  }
  function sync() {
    if (master)
      master.gain.setTargetAtTime(
        active() ? prefs.volume : 0,
        context.currentTime,
        0.03,
      );
    if (active() && flying && prefs.effects) startLoop("rotor");
    else stopLoop("rotor");
    if (active() && prefs.ambience) startLoop("ambience");
    else stopLoop("ambience");
  }
  return {
    async unlock() {
      if (prefs.muted || hidden) return false;
      try {
        if (!context) {
          const Audio =
            globalThis.AudioContext || globalThis.webkitAudioContext;
          if (!Audio) return false;
          context = new Audio();
          master = context.createGain();
          master.connect(context.destination);
        }
        await context.resume();
        sync();
        return context.state === "running";
      } catch {
        return false;
      }
    },
    configure(value) {
      prefs = audioPreferences(value);
      if (prefs.muted)
        for (const voice of voices) {
          try {
            voice.stop();
          } catch {}
        }
      sync();
    },
    travel(value) {
      flying = Boolean(value);
      sync();
    },
    visibility(value) {
      hidden = Boolean(value);
      if (hidden) {
        for (const voice of voices) {
          try {
            voice.stop();
          } catch {}
        }
      }
      sync();
    },
    cue(name, channel = "effects") {
      if (!active() || !prefs[channel]) return;
      const now = context.currentTime;
      if (now - lastCue < (name === "click" ? 0.09 : 0.04)) return;
      lastCue = now;
      const milestoneNotes = {
        "mission-task": [523.25, 659.25, 783.99],
        "mission-personal": [523.25, 659.25, 783.99, 1046.5],
        "mission-team": [392, 523.25, 659.25, 783.99, 1046.5],
      }[name];
      if (milestoneNotes) {
        milestoneNotes.forEach((frequency, index) =>
          tone(frequency, index * 0.09, 0.25, 0.085, "triangle"),
        );
        return;
      }
      if (name === "party") {
        // Original synthesized party pop and a short fanfare; no sampled audio.
        const buffer = context.createBuffer(
            1,
            Math.floor(context.sampleRate * 0.18),
            context.sampleRate,
          ),
          samples = buffer.getChannelData(0);
        let seed = 157;
        for (let i = 0; i < samples.length; i++) {
          seed = (seed * 16807) % 2147483647;
          samples[i] = (seed / 1073741823.5 - 1) * (1 - i / samples.length);
        }
        const pop = context.createBufferSource(),
          gain = context.createGain();
        pop.buffer = buffer;
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        pop.connect(gain);
        gain.connect(master);
        voices.add(pop);
        pop.onended = () => {
          voices.delete(pop);
          pop.disconnect();
          gain.disconnect();
        };
        pop.start(now);
        pop.stop(now + 0.2);
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((frequency, index) =>
          tone(frequency, 0.07 + index * 0.075, 0.24, 0.085, "triangle"),
        );
        return;
      }
      const notes =
        name === "click"
          ? [520]
          : name === "select"
            ? [440, 660]
            : name === "reward"
              ? [523, 659, 784, 1046]
              : name === "life"
                ? [220, 164, 110]
                : name === "energy" || name === "demotion"
                  ? [330, 247]
                  : [784, 1046, 880];
      notes.forEach((frequency, index) =>
        tone(
          frequency,
          index * 0.085,
          name === "click" ? 0.06 : 0.23,
          name === "click" ? 0.07 : 0.1,
        ),
      );
    },
    reaction(name) {
      this.cue(name, prefs.effects ? "effects" : "kiko");
    },
    dispose() {
      flying = false;
      lastCue = -Infinity;
      for (const name of [...loops.keys()]) stopLoop(name);
      for (const voice of voices) {
        try {
          voice.stop();
        } catch {}
      }
      const old = context;
      context = null;
      master = null;
      voices.clear();
      old?.close().catch(() => {});
    },
  };
}
export const gameAudio = createGameAudio();
