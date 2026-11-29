export const FLIGHT_LEVEL_MINUTES=30;
export const FLIGHT_TIMER_POLICY="level-shared-30m-v1";
export function flightTimingLabel(attempts=[],day) {
  const own=attempts.filter(a=>a.day===day);
  return own.some(a=>a.data.timerPolicy===FLIGHT_TIMER_POLICY)||!own.length?"30 minutes total for this level · both parts share one timer.":"Existing mission deadlines are preserved. A new or retried level has 30 minutes total.";
}

// Pinned deadlines always win. Existing unversioned attempts are grandfathered;
// only a new/retried level starts the shared 30-minute clock.
export function flightLevelTimer(now,attempts=[]) {
  const shared=attempts.filter(a=>a.data?.timerPolicy===FLIGHT_TIMER_POLICY);
  if(shared.length) {
    const first=shared.reduce((a,b)=>Date.parse(a.data.levelStartedAt)<Date.parse(b.data.levelStartedAt)?a:b);
    const deadline=new Date(Math.max(...shared.map(a=>Date.parse(a.data.deadline)))).toISOString();
    if(+new Date(now)>=Date.parse(deadline))throw Error("This level's 30-minute timer has ended. Use Retry Level for a fresh attempt; your saved work is retained.");
    return {timerPolicy:FLIGHT_TIMER_POLICY,levelStartedAt:first.data.levelStartedAt,deadline};
  }
  const deadline=new Date(+new Date(now)+FLIGHT_LEVEL_MINUTES*60000).toISOString();
  return attempts.length ? {timerPolicy:"legacy-level-continuation",deadline} : {timerPolicy:FLIGHT_TIMER_POLICY,levelStartedAt:new Date(now).toISOString(),deadline};
}
