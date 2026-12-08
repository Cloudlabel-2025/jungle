import { academyWorkStars } from "./academy-results.js";
import { alumniVersion, alumniBrief } from "./alumni-curriculum.js";

// Quality first; speed breaks quality ties. Missing timing never counts as zero.
export function rankAcademyTeammates(members, works, timings, level) {
  return members.map(member => {
    const completed = works.filter(w => !w.archivedAt && !w.retryAttempt && w.level === level && w.userId === member._id && w.state === "ACCEPTED");
    const grades = completed.map(academyWorkStars).filter(Number.isFinite);
    const durations = completed.map(w => timings.find(t => t.workId === w._id && t.userId === member._id)?.activeMs).filter(ms => Number.isFinite(ms) && ms > 0);
    return {
      userId: member._id, name: member.name, completed: completed.length,
      averageStars: grades.length ? grades.reduce((a,b)=>a+b,0)/grades.length : 0,
      averageActiveMs: durations.length ? durations.reduce((a,b)=>a+b,0)/durations.length : null,
      timedTasks: durations.length,
    };
  }).sort((a,b) => b.averageStars-a.averageStars ||
    (a.averageActiveMs ?? Infinity)-(b.averageActiveMs ?? Infinity) ||
    b.completed-a.completed || a.userId.localeCompare(b.userId))
    .map((row,index)=>({...row,rank:index+1}));
}

export function planAcademyHandoff(members, works, timings = []) {
  const ids = new Set(members.map(p=>p._id));
  const rankings = [1,2,3].map(level=>({level,players:rankAcademyTeammates(members,works,timings,level)}));
  const moves = [];
  for (const {level,players} of rankings) {
    const pending = works.filter(w=>!w.archivedAt && (w.kind==="FOUNDATION" || w.assignmentVersion===alumniVersion) && w.level===level && w.state==="WORKING" && (!ids.has(w.userId)||w.membershipPaused))
      .sort((a,b)=>(a.taskIndex??0)-(b.taskIndex??0)||a._id.localeCompare(b._id));
    pending.forEach((work,index)=>{
      const recipient = players.length ? players[index%players.length] : null;
      moves.push({kind:"ACADEMY",id:work._id,level,title:alumniBrief(work) ? `Level ${level} · ${alumniBrief(work).title}` : `Level ${level} · Task ${(work.taskIndex??0)+1} · ${work.assignmentId||"Investigation"}`,
        from:work.userId,to:recipient?.userId||null,sharedWith:[],canExtend:false,
        performanceRank:recipient?.rank||null,ranking:recipient});
    });
  }
  return {moves,rankings};
}
