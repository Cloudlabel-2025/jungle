// Refreshes replace copies by ID. A broadcast is one post, with one delivery per team.
export function mergeMessages(current, incoming) {
  const byId = new Map(current.map((m) => [m._id, m]));
  for (const row of incoming) byId.set(row._id, row);
  return [...byId.values()].sort(
    (a, b) =>
      Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
      a._id.localeCompare(b._id),
  );
}
export function messageGroups(messages, all = false) {
  const groups = [],
    byBroadcast = new Map(),
    legacy = new Map();
  for (const row of mergeMessages([], messages)) {
    const broadcastKey =
      row.broadcastId &&
      (all ? row.broadcastId : `${row.broadcastId}:${row.teamId}`);
    const legacyKey =
      !row.requestId && !row.broadcastId
        ? JSON.stringify([
            row.teamId,
            row.senderId,
            row.message,
            Boolean(row.isBlocker),
          ])
        : null;
    let group = broadcastKey
      ? byBroadcast.get(broadcastKey)
      : legacyKey
        ? legacy.get(legacyKey)
        : null;
    if (
      group &&
      legacyKey &&
      (!Number.isFinite(Date.parse(row.createdAt)) ||
        Date.parse(row.createdAt) - Date.parse(group.createdAt) > 5000)
    )
      group = null;
    if (group) {
      if (!group.teamIds.includes(row.teamId)) group.teamIds.push(row.teamId);
      if (legacyKey) group.legacyCopies++;
      if (row.resolvedAt) group.resolvedAt = row.resolvedAt;
    } else {
      group = { ...row, teamIds: [row.teamId], legacyCopies: 1 };
      groups.push(group);
      if (broadcastKey) byBroadcast.set(broadcastKey, group);
      if (legacyKey) legacy.set(legacyKey, group);
    }
  }
  return groups;
}

// A failed/ambiguous send keeps its key. An intentional new send gets a new key.
export function createMessageSender(
  post,
  makeId = () => globalThis.crypto.randomUUID(),
  cache,
) {
  let saved;
  try {
    saved = cache?.read();
  } catch {}
  if (
    typeof saved?.requestId !== "string" ||
    !/^[a-zA-Z0-9_-]{8,100}$/.test(saved.requestId)
  )
    saved = null;
  let pending = false,
    fingerprint =
      typeof saved?.fingerprint === "string" ? saved.fingerprint : null,
    requestId = saved?.requestId;
  return async (payload) => {
    if (pending) return { ignored: true };
    const next = JSON.stringify(payload);
    if (next !== fingerprint) {
      fingerprint = next;
      requestId = makeId();
    }
    try {
      cache?.write({ fingerprint, requestId });
    } catch {}
    pending = true;
    try {
      const result = await post({ ...payload, requestId });
      try {
        if (cache?.read()?.requestId === requestId) cache.remove();
      } catch {}
      fingerprint = null;
      requestId = null;
      return result;
    } finally {
      pending = false;
    }
  };
}
