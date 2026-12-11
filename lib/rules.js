import { dateTimeFormat } from "./date-time-format.js";
export function ist(date = new Date()) {
  const parts = Object.fromEntries(
    dateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    seconds: Number(parts.second),
  };
}
import { trophyLeague } from "./trophy-leagues.js";
export { trophyLeague };
export const league = (trophies) => trophyLeague(trophies).name.toUpperCase();
export const allowedReports = ["Complete", "On Track", "At Risk", "Delayed"];
export const allowedStates = ["Backlog", "In Progress", "Review", "Done"];
export function attendanceRule(now, reason = "", schedule = null) {
  if (schedule) {
    if (+now > +schedule.startAt + 15 * 60000 && reason.trim().length < 10)
      throw new Error("More than 15 minutes after your scheduled start, provide a lateness reason of at least 10 characters.");
    return { day: schedule.day, onTime: +now <= +schedule.startAt };
  }
  const { day, minutes, seconds } = ist(now);
  const elapsed = minutes * 60 + seconds + now.getMilliseconds() / 1000;
  if (elapsed > 555 * 60 && reason.trim().length < 10)
    throw new Error(
      "After 09:15 IST, provide a lateness reason of at least 10 characters.",
    );
  return { day, onTime: elapsed <= 540 * 60 };
}
export function deadlineInfraction(task) {
  return !task.reportedAt || new Date(task.reportedAt) >= new Date(task.dueAt);
}
export function boundedAward(requested, today, cap = 50) {
  return Math.max(0, Math.min(requested, cap - today));
}
export const MAX_LIVES = 5;
export const MAX_ENERGY = 3;
export const playerLives = (player) =>
  Math.max(0, Math.min(MAX_LIVES, player.hp ?? MAX_LIVES));
export function playerEnergy(player) {
  return playerLives(player) <= 0
    ? 0
    : Math.min(MAX_ENERGY, Math.max(0, player.energy ?? MAX_ENERGY));
}
export const playerBalance = (player) => ({
  hp: playerLives(player),
  energy: playerEnergy(player),
});
// All paid energy shares one life meter, regardless of the reason for spending.
export function spendPlayerEnergy(player, amount = 1) {
  if (!Number.isInteger(amount) || amount < 0) throw Error("Energy cost must be a nonnegative whole number.");
  const before = playerBalance(player);
  let { hp, energy } = before, spent = 0;
  while (spent < amount && hp > 0 && energy > 0) {
    energy--;
    spent++;
    if (energy === 0) {
      hp--;
      if (hp > 0) energy = MAX_ENERGY;
    }
  }
  return { hp, energy, spent, lifeChange: hp - before.hp };
}
export function healthDrop(hp, drops, energy = 3) {
  const current = playerEnergy({ hp, energy });
  if (current === 0)
    return {
      hp,
      energy: 0,
      lifeChange: 0,
      drops: drops + 1,
      warning: drops + 1 >= 3,
      rescue: true,
    };
  const next = spendPlayerEnergy({ hp, energy: current });
  return {
    hp: next.hp,
    energy: next.energy,
    lifeChange: next.lifeChange,
    drops: drops + 1,
    warning: drops + 1 >= 3,
    rescue: next.hp === 0,
  };
}
