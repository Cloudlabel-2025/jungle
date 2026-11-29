export const avatarHistory = (avatar) => ({
  past: [],
  present: avatar,
  future: [],
});
export function editAvatarHistory(history, value) {
  const next = typeof value === "function" ? value(history.present) : value;
  if (JSON.stringify(next) === JSON.stringify(history.present)) return history;
  return {
    past: [...history.past, history.present].slice(-30),
    present: next,
    future: [],
  };
}
export function moveAvatarHistory(history, direction) {
  if (direction === "undo" && history.past.length)
    return {
      past: history.past.slice(0, -1),
      present: history.past.at(-1),
      future: [history.present, ...history.future].slice(0, 30),
    };
  if (direction === "redo" && history.future.length)
    return {
      past: [...history.past, history.present].slice(-30),
      present: history.future[0],
      future: history.future.slice(1),
    };
  return history;
}
