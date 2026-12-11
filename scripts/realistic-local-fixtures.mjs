import { createHash } from 'node:crypto';
import { models } from '../lib/db.js';
import { projectLevels, projectRecipients } from '../lib/project-catalog.js';
import { fullStackLevel } from '../lib/full-stack-levels.js';
import { discussionChannel } from '../lib/group-discussion.js';
import { assertDisposableUri } from './phase-nineteen-fixtures.mjs';

export const historyModels = ['Cohort','QuestWeek','WeekOneProgram','Team','DayOneRecord','WeekOneRelease','DayOneSetup',
  'Task','ProjectAttempt','ProjectEvent','Progress','Journal','HelpTicket','SupportEvent','QuestQuestion','Message'];

export async function realisticHistory(f, replica) {
  assertDisposableUri(replica, process.env.MONGODB_URI);
  const rows = Object.fromEntries(historyModels.map(name => [name, []])), now = f.now;
  const at = minutes => new Date(+now + minutes * 60000);
  const description = 'Synthetic delivery evidence: input validation, ownership checks, persistence and error handling were exercised; the reviewer retained the submitted version and feedback. ';
  for (const team of f.teams) {
    const players = f.gamers.filter(user => user.teamId === team.id);
    for (let index = 0; index < 2; index++) {
      const definition = structuredClone(fullStackLevel(projectLevels[index]));
      definition.name = `Pinned v1: ${definition.name}`;
      definition.version = 1;
      const attemptId = `history-attempt-${team.id}-${index}`, cleared = index === 0;
      const dueAt = cleared ? at(-1440) : at(1440);
      rows.ProjectAttempt.push({ _id: attemptId, teamId: team.id, levelId: definition._id, number: definition.number,
        definitionSnapshot: definition, status: cleared ? 'CLEARED' : 'ACTIVE', version: 3, startedAt: at(-2880),
        startedBy: players[0]._id, dueAt, submissionVersion: cleared ? 2 : 0,
        submissionSummary: description.repeat(2), evidenceReferences: ['https://example.invalid/synthetic/pr/1'],
        ...(cleared ? { stars: 3, reviewedBy: f.mc._id, clearedAt: at(-1400), submittedAt: at(-1450), feedback: description } : {}) });
      projectRecipients(definition, players).forEach((task, i) => rows.Task.push({
        _id: `history-task-${team.id}-${index}-${i}`, teamId: team.id, assigneeId: task.assigneeId,
        originalAssigneeId: task.assigneeId, projectAttemptId: attemptId, projectLevelId: definition._id,
        title: task.title, description: task.instructions, acceptanceCriteria: task.acceptanceCriteria,
        targetRole: task.targetRole, targetCharacter: task.targetCharacter, featureId: task.featureId, featureName: task.featureName, discipline: task.discipline,
        status: cleared ? 'Done' : i % 3 === 0 ? 'Review' : 'In Progress', dueAt, deadlineChecked: cleared,
        submissionVersion: cleared ? 2 : 1, submissionSummary: description.repeat(2), evidenceReferences: ['https://example.invalid/synthetic/test-output'],
        submittedAt: at(-1500), reviewFeedback: cleared ? description : '',
        dueHistory: [{ dueAt: at(cleared ? -1500 : 1380), reason: 'Synthetic original frozen assignment' }, { dueAt, reason: 'Synthetic approved extension before this test' }],
        contributionHistory: [{ userId: task.assigneeId, version: 1, summary: description, at: at(-1600) }, { userId: task.assigneeId, version: 2, summary: description, at: at(-1500) }],
        ...(cleared ? { approvedAt: at(-1400), reviewedBy: f.mc._id, report: 'Complete', reportedAt: at(-1450) } : {}),
      }));
      for (let i = 0; i < 10; i++) rows.ProjectEvent.push({ _id: `history-project-event-${team.id}-${index}-${i}`,
        attemptId, teamId: team.id, actorId: players[i % 5]._id, kind: i % 2 ? 'SUBMITTED' : 'REVIEWED',
        details: { version: i + 1, summary: description }, createdAt: at(-2500 + i * 30) });
    }
    for (let i = 0; i < 50; i++) {
      const quest = i >= 20, sender = players[i % 5];
      rows.Message.push({ _id: `history-message-${team.id}-${i}`, cohortId: f.cohortId,
        teamId: quest ? discussionChannel(f.cohortId, 1, team.id) : team.id,
        ...(quest ? { channelKind: 'QUEST_GROUP', questWeek: 1, groupId: team.id } : {}),
        senderId: sender._id, senderName: sender.name, senderRole: 'GAMER', audience: 'TEAM',
        message: `${team.id}: historical discussion ${i}. ${description}`, createdAt: at(-600 + i), isBlocker: false });
    }
  }
  for (const user of f.gamers) {
    for (let i = 0; i < 5; i++) {
      rows.Progress.push({ _id: `history-progress-${user._id}-${i}`, userId: user._id, moduleId: `module_${i + 1}`, completedAt: at(-2880 + i) });
      rows.Journal.push({ _id: `history-journal-${user._id}-${i}`, userId: user._id, teamId: user.teamId,
        day: new Date(+now - (i + 2) * 86400000).toISOString().slice(0, 10), workDone: description,
        learnings: description, blockers: 'Resolved synthetic blocker', tomorrowPlan: description, submittedAt: at(-(i + 2) * 1440 + 600) });
    }
    for (let i = 0; i < 2; i++) {
      const ticketId = `history-ticket-${user._id}-${i}`;
      rows.HelpTicket.push({ _id: ticketId, cohortId: f.cohortId, teamId: user.teamId, createdBy: user._id,
        description, category: 'COGNITION', tags: ['synthetic', 'resolved'], state: 'CLOSED', assignedTo: f.mc._id,
        createdAt: at(-3000 + i * 60), assignedAt: at(-2995 + i * 60), firstResponseAt: at(-2985 + i * 60),
        dueAt: at(-2970 + i * 60), resolvedAt: at(-2980 + i * 60),
        calendarSnapshot: { timeZone: 'UTC', intervals: [{ startMinute: 0, endMinute: 1440 }], weekdays: [0,1,2,3,4,5,6], holidays: [] } });
      for (const [j, kind] of ['CREATED', 'RESPONDED', 'CLOSED'].entries()) rows.SupportEvent.push({
        _id: `${ticketId}-event-${j}`, cohortId: f.cohortId, ticketId, actorId: j ? f.mc._id : user._id,
        kind, details: { summary: description }, createdAt: at(-3000 + i * 60 + j * 10) });
    }
    for (let i = 0; i < 6; i++) {
      const text = `${user._id}: historical private help ${i}. ${description}`;
      rows.QuestQuestion.push({ _id: `history-quest-${user._id}-${i}`, cohortId: f.cohortId, week: 1,
        gamerId: user._id, groupId: user.teamId, entryKind: 'HELP', requestId: `history-request-${user._id}-${i}`,
        payloadHash: createHash('sha256').update(text).digest('hex'), createdAt: at(-600 + i), version: 1,
        data: { text, replies: [{ id: `reply-${i}`, by: f.mc._id, role: 'MISSION_COMMANDER', mode: 'TEXT', text: description, at: at(-590 + i).toISOString() }], judgements: [] } });
    }
  }
  for (const [name, values] of Object.entries(rows)) if (values.length) await models[name].insertMany(values);
  return { syntheticOnly: true, profile: 'two-pinned-projects-with-history-v1', counts: Object.fromEntries(Object.entries(rows).filter(([,v]) => v.length).map(([name,v]) => [name,v.length])),
    perTeam: { projects: 2, tasks: 50, projectEvents: 20, messages: 50 }, perPlayer: { progress: 5, journals: 5, closedHelpTickets: 2, supportEvents: 6, privateQuestQuestions: 6 } };
}

export async function protectedHistory() {
  const values = await Promise.all(historyModels.map(name => models[name].find(
    ['Message','QuestQuestion'].includes(name) ? { _id: /^history-/ } : {},
  ).select(name === 'DayOneRecord' ? '-questAccessRevision' : name === 'Cohort' ? '-accessRevision' : name === 'QuestWeek' ? '-version' : '').sort({ _id: 1 }).lean()));
  return Object.fromEntries(historyModels.map((name,i) => [name, values[i]]));
}
