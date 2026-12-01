export const HELP_STATES = ["NONE", "NEED_HELP", "AVAILABLE"];
export function presenceState(presence, now = Date.now()) {
  const heartbeat = new Date(presence?.heartbeatAt).getTime(),
    active = new Date(presence?.activeAt).getTime();
  if (!presence || !Number.isFinite(heartbeat) || now - heartbeat > 45000)
    return "OFFLINE";
  if (!presence.visible || !Number.isFinite(active) || now - active > 90000)
    return "IDLE";
  return "ACTIVE";
}
export function monitorRoom(collegeId, sessionId) {
  return `vow-monitor-${Buffer.from(collegeId || "local").toString("base64url")}-${sessionId}`;
}
export function recordingDays() {
  return Math.max(
    1,
    Math.min(
      30,
      Math.floor(Number(process.env.MONITOR_RECORDING_RETENTION_DAYS)) || 7,
    ),
  );
}
export function monitorConfiguration() {
  const live = Boolean(
    process.env.LIVEKIT_URL &&
    process.env.LIVEKIT_API_KEY &&
    process.env.LIVEKIT_API_SECRET,
  );
  const recording =
    live &&
    process.env.MONITOR_RECORDING_ENABLED === "true" &&
    Boolean(
      process.env.MONITOR_S3_BUCKET &&
      process.env.MONITOR_S3_REGION &&
      process.env.MONITOR_S3_ACCESS_KEY &&
      process.env.MONITOR_S3_SECRET_KEY,
    );
  return { live, recording, retentionDays: recordingDays() };
}
