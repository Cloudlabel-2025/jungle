// Authored replies react to the player's choice; they never change task rules.
export function teamHandoffConversation(notice, playerName, userId) {
  const counts = new Map();
  for (const task of notice.tasks) {
    const row = counts.get(task.assignedTo) || {name:task.assignedName, count:0};
    row.count++; counts.set(task.assignedTo, row);
  }
  const assignments = [...counts].map(([id, {name, count}]) => `${id === userId ? "you're taking" : `${name} is taking`} ${count} ${count === 1 ? "task" : "tasks"}`).join(", and ");
  const own = notice.tasks.filter(task => task.assignedTo === userId || task.shared);
  const choice = (label, to) => ({label, to});
  return {
    hello: {mood:"wave", text:`Hey ${playerName}… got a moment? I have an important update about our team.`, replies:[choice("I'm listening", "news"),choice("Give me the short version", "quick")]},
    news: {mood:"reassuring", text:`${notice.playerName} has been discontinued. They can no longer sign in. I know that changes things for our team.`, replies:[choice("What about their tasks?", "handoff"),choice("I'm worried about the extra work", "support")]},
    support: {mood:"reassuring", text:`I hear you, ${playerName}. Let's take this one task at a time. You can ask your Commander for help if you're stuck. Want to look at your part together?`, replies:[choice("Yes, show me my part", "mine"),choice("Who else is helping?", "crew")]},
    handoff: {mood:"thinking", text:notice.tasks.length ? `They left ${notice.tasks.length} unfinished ${notice.tasks.length===1?"task":"tasks"}. The work has been reassigned: ${assignments}. Nobody has to guess who owns what.` : "There weren't any pending tasks to transfer. Your current assignments stay as they are.", replies:[choice("Show me my tasks", "mine"),choice("Who else is helping?", "crew")]},
    mine: {mood:"determined", text:notice.ownCount ? `You've picked up ${notice.ownCount} of these tasks.${own[0] ? ` Let's start with “${own[0].title}”.` : ""} One repair, then the next. Want to get started?` : "None of the transferred tasks are assigned to you. Keep going with your current work, and support your teammates if they need a hand.", tasks:own, replies:[choice(notice.ownCount?"Let's get started":"Back to my team", "open"),choice("Who else is helping?", "crew"),choice("What should I prioritize?", "plan")]},
    crew: {mood:"curious", text:notice.tasks.length ? `Here's how the team is sharing it: ${assignments}. Shared tasks can be tackled together. We're still a crew.` : "There's no extra work to divide this time. Your team can carry on with its current tasks.", replies:[choice("Okay, show me my part", "mine"),choice("What's the next step?", "plan")]},
    plan: {mood:"determined", text:notice.tasks.length ? "Let's prioritize the transferred tasks and finish them as soon as possible. Start with one, check your work, then move on. I'm with you." : "Keep moving through your current tasks. I'm here if you need another look at the team update.", replies:[choice(notice.ownCount?"I'll get started":"Let's keep going", "open"),choice("Where can I find this later?", "saved")]},
    quick: {mood:"thinking", text:`${notice.playerName} has been discontinued and can no longer sign in. ${notice.tasks.length ? `${notice.tasks.length} pending tasks were reassigned: ${assignments}. Let's make these a priority.` : "No pending tasks needed transferring."}`, replies:[choice("Show me my part", "mine"),choice("I need a little help", "support")]},
    checkin: {mood:"wave", text:`Right here, ${playerName}. ${notice.playerName} has been discontinued. Shall we look at your tasks, or talk through the handoff again?`, replies:[choice("My tasks", "mine"),choice("The team handoff", "handoff"),choice("I'm a little worried", "support")]},
    saved: {mood:"reassuring", text:"I'll leave the full handoff in Notifications for you. Reading this doesn't complete any work—your tasks stay pending until you finish them.", replies:[choice("Open my tasks", "open"),choice("Got it. Thanks!", "done")]},
  };
}
