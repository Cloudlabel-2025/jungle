export function attendanceArrivalKey(data) {
  const s = data?.playSession;
  if (data?.user?.role !== "GAMER" || !s || s.attendanceRequired === false)
    return null;
  if (s.state === "CHOICE" && s.responseDeadline)
    return `${data.user._id}:${s.day}:choice:${s.responseDeadline}`;
  if (s.gameplayUnrestricted || !["NOT_IN", "OUT"].includes(s.state))
    return null;
  return `${data.user._id}:${s.day}:arrival`;
}
export function attendanceIsLate(session, now, flight = false) {
  if (session?.schedule?.lateAt)
    return +new Date(now) > +new Date(session.schedule.lateAt);
  if (flight) return false;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: session?.timeZone || "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const value = (type) =>
    Number(parts.find((p) => p.type === type)?.value || 0);
  return (
    value("hour") * 3600 +
      value("minute") * 60 +
      value("second") +
      new Date(now).getMilliseconds() / 1000 >
    540 * 60
  );
}
export function attendanceCheckInCharge(result) {
  const energy = result?.attendanceEnergy;
  if (!energy) return null;
  const spent =
    energy.steps?.reduce(
      (sum, step) => sum + Math.max(0, -(step.change || 0)),
      0,
    ) || 0;
  const lifeChange = Math.min(0, energy.livesAfter - energy.livesBefore);
  return spent || lifeChange < 0
    ? {
        energySpent: spent,
        lifeChange,
        balance: { energy: energy.energyAfter, hp: energy.livesAfter },
      }
    : null;
}
