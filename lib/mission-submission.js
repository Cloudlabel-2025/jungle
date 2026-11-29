// A small, own-attempt receipt. Never include private reference answers or quiz keys.
export function missionSubmissionReceipt(record) {
  const d=record.data;
  return {attemptId:record._id,userId:record.userId,version:record.version,submittedAt:d.submittedAt,submission:d.submissions.at(-1),draft:d.draft,gameState:d.gameState,result:d.result?{status:d.result.status==="ACCEPTED"?"AWAITING_RELEASE":"HUMAN_REVIEW"}:null};
}
export function applyMissionSubmission(state,receipt) {
  if(!receipt||!state?.weekOneProgram||state.user?._id!==receipt.userId)return state;
  const attempts=state.weekOneProgram.attempts;
  const current=attempts.find(a=>a._id===receipt.attemptId);
  if(!current||current.version>receipt.version||!receipt.submittedAt||!receipt.submission)return state;
  const submissions=[...(current.data.submissions||[])];
  if(!submissions.some(s=>s.id===receipt.submission.id))submissions.push(receipt.submission);
  const updated={...current,version:receipt.version,data:{...current.data,draft:receipt.draft,gameState:receipt.gameState,submissions,submittedAt:receipt.submittedAt,result:receipt.result}};
  return {...state,weekOneProgram:{...state.weekOneProgram,attempts:attempts.map(a=>a._id===receipt.attemptId?updated:a)}};
}
