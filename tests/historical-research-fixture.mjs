import { models, transaction } from "../lib/db.js";
import { validateSetup, requiredText } from "../lib/day-one-rules.js";
import { researchConfig, provisionResearch } from "../lib/research.js";
import { ensureWeekOne, lockWeekOne } from "../lib/week-one.js";
import { prepareDay, cohortOf } from "../lib/week-one-rules.js";

// Seed an already-approved historical pack. The current scheduled release API
// deliberately no longer creates new bank-based six-week baselines.
export async function seedHistoricalResearchRelease(cc, config, now) {
  return seedHistoricalDayOneRelease(cc, config, now);
}

export async function seedHistoricalDayOneRelease(cc, config, now = new Date(config.availableAt)) {
  const cohortId = cohortOf(cc);
  const bank = config.selectionMode === "research-2026-11-12";
  if (bank) requiredText(config.bankApproval, "Historical bank approval", 20, 2000);
  const pack = validateSetup(bank ? researchConfig(config) : config);
  pack.version = 1;
  pack.genres = pack.genres.map(question => ({ ...question, version: 1 }));
  pack.releasedAt = now.toISOString();
  await ensureWeekOne(cohortId);
  await transaction(async session => {
    const release = await lockWeekOne(cohortId, session);
    if (bank) await provisionResearch(pack, cohortId, session);
    prepareDay(release, 1, pack, cc._id, pack.releasedAt);
    release.markModified("days"); await release.save({ session });
    await models.DayOneSetup.updateOne({ _id: cohortId }, { $set: {
      draft: pack, released: pack, versions: [pack], editVersion: 1,
    } }, { upsert: true, session });
  });
}
