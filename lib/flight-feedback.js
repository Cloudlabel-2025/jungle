import { skyLevels } from "./sky-journey.js";
import { experienceLevel } from "./rewards.js";
import { advanceTrophyLeague } from "./trophy-leagues.js";

export const FLIGHT_REACTION_MS = 1700;
export const KIKO_COOLDOWN_MS = 45000;
const number = (value) => (Number.isFinite(value) ? value : 0);

// Only authenticated snapshots enter this tracker. Clicks never award anything.
export function flightObservation(data) {
  const user = data.user;
  return {
    scope: `${data.college?.id || user.collegeId || "local"}:${data.cohort?._id || user.cohortId || ""}:${user._id}`,
    time: Date.parse(data.serverTime) || 0,
    xp: number(user.xp),
    trophies: number(user.trophies),
    hp: number(user.hp),
    energy: number(user.energy),
    levels: skyLevels(data).map(({ day, completed, stars }) => ({
      day,
      completed,
      stars: number(stars),
    })),
    reviews: (data.levelReviewNotices || []).map((row) => row._id).join(":"),
  };
}

export function flightReaction(previous, next) {
  if (!previous || previous.scope !== next.scope || next.time <= previous.time)
    return null;
  const life = Math.max(0, previous.hp - next.hp),
    energy = Math.max(0, previous.energy - next.energy);
  const league = advanceTrophyLeague(
    { total: previous.trophies },
    next.trophies,
  ).transition;
  const xp = Math.max(0, next.xp - previous.xp),
    trophies = Math.max(0, next.trophies - previous.trophies);
  const levels = next.levels.filter((row) => {
    const before = previous.levels.find((old) => old.day === row.day);
    return row.completed && (!before?.completed || row.stars > before.stars);
  });
  const levelUp =
    experienceLevel(next.xp) > experienceLevel(previous.xp)
      ? experienceLevel(next.xp)
      : null;
  const reviewed = previous.reviews !== next.reviews;
  if (!life && !energy && !xp && !trophies && !levels.length && !league)
    return null;
  const kind = life
    ? "life"
    : energy
      ? "energy"
      : league?.direction === "demotion"
        ? "demotion"
        : reviewed
          ? "review"
          : "reward";
  return {
    kind,
    life,
    energy,
    xp,
    trophies,
    levels,
    levelUp,
    league,
    reviewed,
  };
}

export const flightHelp = {
  0: [
    "Your flight",
    "Choose an open station on the sky map. Your discoveries are saved as you play.",
    "Open a level to see its mission. You can ask me for help without leaving your work.",
  ],
  1: [
    "First discovery",
    "Explore your assigned question with AI, save the conversation, then check one claim against evidence.",
    "Pick a claim you can test. Compare the original claim with independent evidence and explain your judgement.",
  ],
  2: [
    "Explore",
    "Read the comic clues. Investigate conflicting instructions and the lost flight signal.",
    "Separate what the clues confirm from what you suspect. Choose a fair test before drawing your conclusion.",
  ],
  3: [
    "Tell your STORY",
    "Build the request circuit, predict a fault and run a signal. Explain what your experiment shows.",
    "Follow the packet: Browser → API → Server → Database → Response → Screen. A permission check can stop a request before it reaches the data.",
  ],
  4: [
    "Light the FIRE",
    "Open a case, examine its pinned clues and try a sandbox test. Use the evidence in your FIRE report.",
    "Compare expected and actual behaviour. A safe test should protect other people's records and still allow legitimate access.",
  ],
  5: [
    "Prove your skills",
    "Investigate your new case, complete the evidence tasks and reflection, then continue to the remaining Captain’s Run checkpoints.",
    "Use the evidence you discovered, test your solution and explain what changed from your first investigation. Review each quiz question carefully.",
  ],
};

export function reactionMessage(event) {
  if (event.kind === "life")
    return `${event.life} ${event.life === 1 ? "life" : "lives"} lost. Take a breath. I’m still here to help with your next step.`;
  if (event.kind === "energy")
    return `${event.energy} energy used. Your saved work is still here. Let’s make the next attempt count.`;
  if (event.kind === "demotion")
    return `Your league is now ${event.league.to}. We can build back from here.`;
  if (event.reviewed)
    return "Your reviewed result has been updated. Check the staff feedback for the reason.";
  if (event.levelUp) return `Level ${event.levelUp}! Look how far you’ve come.`;
  return event.levels.length
    ? "Discovery secured! Well done, explorer."
    : "Reward earned. Keep exploring!";
}
