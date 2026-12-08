import test from "node:test";
import assert from "node:assert/strict";
import { createTeamHandoffNotice, publicTeamHandoffNotice } from "../lib/team-handoff-notices.js";
import { teamHandoffConversation } from "../lib/team-handoff-conversation.js";
import { buildNotifications } from "../lib/notifications.js";

const player = {_id: "left", name: "Former teammate"};
const members = [{_id:"one",name:"Mira"},{_id:"two",name:"Arun"}];
const user = {_id:"one",name:"Mira",role:"GAMER",cohortId:"alpha",teamId:"team"};
const moves = [
  {id:"a",from:"left",to:"one",kind:"ACADEMY",level:1,title:"Express middleware"},
  {id:"b",from:"left",to:"two",kind:"ACADEMY",level:1,title:"Safe rendering"},
  {id:"unrelated",from:"someone-else",to:"one",kind:"ACADEMY",level:1,title:"Not this handoff"},
];
const eventFor = (tasks=moves) => ({_id:"event",teamId:"team",cohortId:"alpha",action:"DISCONTINUE",reason:"PRIVATE STAFF REASON",createdAt:"2026-12-03T06:00:00Z",details:{teamNotice:createTeamHandoffNotice(player,{name:"Wild crew"},members,tasks)}});

test("avatar reacts to different replies, gives accurate assignments and supports worried players", () => {
  const notice=publicTeamHandoffNotice(eventFor(),user), before=JSON.stringify(notice);
  const dialogue = teamHandoffConversation(notice,user.name,user._id);
  assert.match(dialogue.hello.text,/Hey Mira/);
  assert.match(dialogue.news.text,/discontinued/);
  assert.match(dialogue.handoff.text,/you're taking 1 task, and Arun is taking 1 task/);
  assert.match(dialogue.support.text,/I hear you, Mira/);
  assert.equal(dialogue.support.mood,"reassuring");
  assert.equal(dialogue.mine.mood,"determined");
  assert.equal(dialogue.mine.tasks.length,1);
  assert.match(dialogue.mine.text,/Express middleware/);
  assert.match(dialogue.plan.text,/as soon as possible/);
  for(const node of Object.values(dialogue)) for(const reply of node.replies) assert.ok(dialogue[reply.to] || ["open","done"].includes(reply.to),"Every reply must lead somewhere valid");
  assert.equal(JSON.stringify(notice),before,"Talking never changes tasks or ownership");
  const empty=teamHandoffConversation(publicTeamHandoffNotice(eventFor([]),user),user.name,user._id);
  assert.match(empty.handoff.text,/weren't any pending tasks/i);
  assert.doesNotMatch(empty.plan.text,/as soon as possible|picked up/);
});

test("handoff briefing names recipients and pending tasks without exposing private reasons or other team work", () => {
  const event = eventFor(); const notice = publicTeamHandoffNotice(event,user);
  assert.equal(notice.tasks.length,2); assert.equal(notice.ownCount,1);
  assert.equal(notice.href,"/gamer/ide?level=1&workId=a");
  assert.match(notice.message,/Former teammate has been discontinued/);
  assert.match(notice.message,/Mira: 1; Arun: 1/);
  assert.match(notice.message,/as soon as possible/);
  assert.doesNotMatch(JSON.stringify(notice),/PRIVATE|someone-else|Not this handoff/);
  for(const other of [{...user,teamId:"other"},{...user,cohortId:"other"},{...user,_id:"new-member"},{...user,role:"CENTRE_COMMAND"}]) assert.equal(publicTeamHandoffNotice(event,other),null);
  assert.equal(publicTeamHandoffNotice({...event,action:"RESTORE"},user),null);
});

test("important handoffs persist in inbox, honor individual read receipts, and never imply reading completes work", () => {
  const notice = publicTeamHandoffNotice(eventFor(),user);
  const data = {user,teamHandoffNotices:[notice],events:[{_id:"dispatch",title:"Other news"}]};
  const first = buildNotifications(data);
  assert.equal(first.items[0].id,notice.id);assert.equal(first.items[0].requiresAttention,true);
  assert.equal(first.items[0].handoff.ownCount,1);
  const read = buildNotifications(data,[{notificationId:notice.id}]);
  assert.equal(read.items[0].read,true);assert.equal(read.items[0].handoff.tasks.length,2);
  assert.equal(buildNotifications({...data,user:{...user,teamId:"other"}}).items.some(item=>item.handoff),false);
});

test("zero pending work is explained honestly and shared tasks identify the whole team's responsibility", () => {
  const empty = publicTeamHandoffNotice(eventFor([]),user);
  assert.equal(empty.tasks.length,0);assert.match(empty.message,/No pending tasks needed reassignment/);
  assert.doesNotMatch(empty.message,/Please prioritize/);
  const shared = publicTeamHandoffNotice(eventFor([{id:"shared",from:"left",to:"two",sharedWith:["one","two"],kind:"SPRINT",title:"Shared task"}]),user);
  assert.equal(shared.ownCount,1);assert.equal(shared.tasks[0].shared,true);
  assert.equal(shared.href,"/gamer/sprint-board?board=programme");
});
