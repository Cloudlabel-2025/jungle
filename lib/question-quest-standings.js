import { questPoints, questRequire as need } from "./question-quest-rules.js";

// Compare exact integer fractions. Display rounding never decides a winner.
export function questFraction(a, b) {
  const difference =
    BigInt(a.points) * BigInt(b.maximum) - BigInt(b.points) * BigInt(a.maximum);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}
const leaders = (rows, compare) => {
  if (!rows.length) return [];
  const best = rows.reduce((a, b) => (compare(a, b) >= 0 ? a : b));
  return rows
    .filter((r) => compare(r, best) === 0)
    .map((r) => r.id)
    .sort();
};
export function weeklyQuestStandings(week, groups, questions, names = {}) {
  const people = new Map();
  for (const g of groups)
    for (const id of g.members) {
      need(!people.has(id), "The pinned roster contains duplicate players.");
      people.set(id, {
        id,
        name: names[id] || id,
        groupId: g.id,
        points: 0,
        slotsUsed: 0,
        genuine: false,
      });
    }
  let pending = 0;
  const maximum = questPoints[week - 1][3] * 2;
  const evidence = [];
  for (const q of questions) {
    const person = people.get(q.gamerId);
    need(
      person && person.groupId === q.groupId,
      "Competition entry does not match the pinned weekly roster.",
    );
    person.slotsUsed++;
    need(
      person.slotsUsed <= 2,
      "Competition slots exceed the approved weekly limit.",
    );
    const award = q.data.award;
    if (!award) {
      pending++;
      continue;
    }
    const rank = ["ZERO", "GOOD", "STRONG", "OUTSTANDING"].indexOf(award.grade);
    need(
      rank >= 0 &&
        typeof award.sincere === "boolean" &&
        (award.sincere || rank === 0) &&
        award.points === questPoints[week - 1][rank],
      "Invalid stored Quest award.",
    );
    person.points += award.points;
    person.genuine ||= award.sincere === true;
    evidence.push({ id: q._id, judgementIndex: q.data.judgements.length - 1 });
  }
  const individuals = [...people.values()].sort(
    (a, b) => b.points - a.points || a.id.localeCompare(b.id),
  );
  const teams = groups
    .map((g) => {
      const members = g.members.map((id) => people.get(id));
      const size = members.length,
        genuine = members.filter((p) => p.genuine).length;
      return {
        id: g.id,
        name: g.name,
        size,
        points: members.reduce((n, p) => n + p.points, 0),
        maximum: size * maximum,
        genuine,
        eligible: genuine === size && [3, 4, 5].includes(size),
        category:
          size === 5
            ? "STANDARD"
            : size === 3 || size === 4
              ? "SMALL_CREW"
              : "EXCEPTION_REVIEW",
      };
    })
    .sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
  return {
    week,
    groupKind: week === 1 ? "TEMPORARY" : "FORMAL",
    pending,
    individuals,
    teams,
    winners: {
      standard: leaders(
        teams.filter((t) => t.category === "STANDARD" && t.eligible),
        (a, b) => a.points - b.points,
      ),
      smallCrew: leaders(
        teams.filter((t) => t.category === "SMALL_CREW" && t.eligible),
        questFraction,
      ),
    },
    evidence,
  };
}
export function cumulativeQuestStandings(weeks) {
  const people = new Map(),
    teams = new Map();
  for (const w of weeks) {
    for (const p of w.individuals) {
      const row = people.get(p.id) || {
        id: p.id,
        name: p.name,
        points: 0,
        genuine: false,
      };
      row.points += p.points;
      row.genuine ||= p.genuine;
      people.set(p.id, row);
    }
    if (w.week === 1) continue;
    for (const t of w.teams) {
      const row = teams.get(t.id) || {
        id: t.id,
        name: t.name,
        points: 0,
        weeks: [],
      };
      row.points += t.points;
      row.weeks.push({
        week: w.week,
        category: t.category,
        eligible: t.eligible,
      });
      teams.set(t.id, row);
    }
  }
  const individuals = [...people.values()].sort(
    (a, b) => b.points - a.points || a.id.localeCompare(b.id),
  );
  const formalTeams = [...teams.values()].sort(
    (a, b) => b.points - a.points || a.id.localeCompare(b.id),
  );
  return {
    individuals,
    formalTeams,
    leaders: {
      individuals: leaders(
        individuals.filter((p) => p.genuine),
        (a, b) => a.points - b.points,
      ),
      standard: leaders(
        formalTeams.filter((t) =>
          t.weeks.every((w) => w.category === "STANDARD"),
        ),
        (a, b) => a.points - b.points,
      ),
    },
  };
}
