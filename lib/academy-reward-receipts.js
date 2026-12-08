export function academyRewardReceipt(data, userId, level, attempt = 0) {
  const valid = (receipt) =>
    Number.isSafeInteger(receipt.xp) &&
    receipt.xp >= 0 &&
    Number.isSafeInteger(receipt.trophies) &&
    receipt.trophies >= 0 &&
    (receipt.xp > 0 || receipt.trophies > 0);
  const event = (data.rewardReceipts || []).find(
    (row) =>
      typeof row._id === "string" &&
      row._id &&
      row.details?.userId === userId &&
      row.details.level === level &&
      (row.details.attempt || 0) === attempt &&
      valid(row.details),
  );
  if (event)
    return {
      id: event._id,
      level,
      attempt,
      xp: event.details.xp,
      trophies: event.details.trophies,
      rewardVersion: event.details.rewardVersion,
      adjustment: Boolean(event.details.adjustment),
      creditedAt: event.createdAt,
    };
  // Old accounts with exactly one paid attempt have an unambiguous receipt.
  // Never animate cumulative retry totals as if they were a single new award.
  const account = data.rewards?.find(
    (row) =>
      row.userId === userId &&
      row.level === level &&
      row.paidAttempts?.length === 1 &&
      row.paidAttempts[0] === attempt,
  );
  const receipt = account && {
    id: `account:${account._id || `${userId}:${level}`}:${attempt}`,
    level,
    attempt,
    xp: account.creditedXp,
    trophies: account.creditedTrophies,
    rewardVersion: account.rewardVersion,
  };
  return receipt && valid(receipt) ? receipt : null;
}
