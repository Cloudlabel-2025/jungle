import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';
const savedPath='outputs/phase-18-01a26361/CODEWILD_Phase_18_UAT_Tracking.xlsx';
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(process.argv.includes('--verify-saved')?savedPath:'tmp/CODEWILD_MC_CC_6_Week_Daily_UAT_Runbook.xlsx'));
if(process.argv.includes('--verify-saved')){
 const d=workbook.worksheets.getItem('DASHBOARD'),g=workbook.worksheets.getItem('TEAM GATES'),p=workbook.worksheets.getItem('DAY PLAN');
 const check=(s,a,wanted)=>{workbook.recalculate();if(s.getRange(a).values[0][0]!==wanted)throw Error(`Saved workbook failed ${s.name}!${a}`);};
 check(d,'D31','BLOCKED');g.getRange('G7').values=[['Pass']];check(g,'L7','Retest needed');g.getRange('G7').values=[['Fail']];check(d,'D31','FAIL');
 const keys=p.getRange('A4:A39').values.map(x=>x[0]);check(p,`M${4+keys.indexOf('W2-FRI')}`,'FAIL');
 g.getRange('G7').values=[['Not run']];check(d,'D31','BLOCKED');
 await fs.writeFile('tmp/phase18-artifact/reopened-verification.json',JSON.stringify({checks:5,passed:true,temporaryEditsExported:false}));
 console.log('Reopened XLSX: five recalculation checks passed; file unchanged');process.exit(0);
}
console.log((await workbook.inspect({kind:'sheet',include:'id,name',maxChars:1800})).ndjson);
await fs.writeFile('tmp/phase18-artifact/source-dashboard.png',new Uint8Array(await (await workbook.render({sheetName:'DASHBOARD',range:'A1:K15',scale:1,format:'png'})).arrayBuffer()));
if(process.argv.includes('--inspect'))process.exit(0);
const outputDir='outputs/phase-18-01a26361';
await fs.mkdir(outputDir,{recursive:true});
const sourceHash=createHash('sha256').update(await fs.readFile('tmp/CODEWILD_MC_CC_6_Week_Daily_UAT_Runbook.xlsx')).digest('hex');
const sourceDigester=createHash('sha256');
async function fingerprint(dir){for(const item of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=`${dir}/${item.name}`;if(item.isDirectory())await fingerprint(p);else if(/\.(js|mjs|css|json)$/.test(p)){sourceDigester.update(p);sourceDigester.update(await fs.readFile(p));}}}
for(const dir of ['app','lib','components','tests','scripts'])await fingerprint(dir);
const codeHash=sourceDigester.digest('hex');
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim();
const log=await fs.readFile('tmp/phase-eighteen-retests.log','utf8');
if(!/# fail 0\s/.test(log)||!/# skipped 0\s/.test(log))throw Error('Retests must finish without failures or skips before recording isolated passes.');
const total=Number(log.match(/# tests (\d+)/)?.[1]);
const statuses=['Not run','Pass','Fail','Blocked','N/A','Retest needed'];
const dark='#19354B',pale='#E8F0F5',amber='#FFF2CC';
const cell=(s,a,v)=>s.getRange(a).values=[[v]];
const formula=(s,a,v)=>s.getRange(a).formulas=[[v]];
const header=(s,a)=>{s.getRange(a).format={fill:dark,font:{name:'Aptos',size:10,bold:true,color:'#FFFFFF'},wrapText:true,verticalAlignment:'center',horizontalAlignment:'center',rowHeight:32};};
function newSheet(name,title,last,rows){const s=workbook.worksheets.add(name);s.showGridLines=false;s.getRange(`A1:${last}${rows}`).format={font:{name:'Aptos',size:10,color:'#192C3A'},verticalAlignment:'center',wrapText:true,rowHeight:30};s.getRange(`B2:${last}2`).format={font:{name:'Aptos',size:14,bold:true},rowHeight:23,borders:{bottom:{style:'thin',color:'#9CAEBB'}}};cell(s,'B2',title);cell(s,'B3',name);s.getRange(`A1:A${rows}`).format.columnWidth=2;s.freezePanes.freezeRows(6);return s;}
const context=newSheet('RUN CONTEXT','Phase 18 current-run evidence','D',33);
context.getRange('B5:D20').values=[
 ['Staging URL',null,'Pending deployed revision and authorized staging accounts'],
 ['Deployed commit',null,'Local HEAD below is not a deployment attestation'],
 ['Test cohort / accounts',null,'Use disposable staging identities. No passwords'],
 ['Named MC / CC reviewer',null,'No human sign-off recorded'],
 ['UAT run date',null,'Enter the date of actual hosted execution'],
 ['Local HEAD',commit,'Working tree includes uncommitted and untracked changes'],
 ['Local source SHA-256',codeHash,'app, lib, components, tests and scripts; sorted file content'],
 ['D05','Pending','Original 33/34-mark rubric still required'],
 ['Isolated retest date',new Date(),'Recorded by Codex automation; not human UAT'],
 ['Isolated test count',total,'Zero failed and zero skipped'],
 ['Original workbook SHA-256',sourceHash,'Original file retained unchanged'],
 ['Current UAT scope','Blocked','Hosted context and applicable services still pending'],
 ['Source workbook','Original SharePoint snapshot','Retained nine source tabs and historical observations'],
 ['Team slots','Five placeholders','Enter authorized cohort/team references in TEAM GATES'],
 ['Status rule','Evidence required','Pass needs reviewer, date, evidence and staging identity'],
 ['N/A rule','Conditional actions only','Enter a reason in the existing Reviewer note field'],
 ];
context.getRange('B22:D25').values=[['Source','Reference','Use'],['Programme policy','docs/programme-policy/policy-specification.md','Approved decisions override conflicting historical source text'],['Phase 17','docs/programme-policy/phase-seventeen.md','External activation gaps remain blocked'],['Phase 18','docs/programme-policy/phase-eighteen.md','Retest limits and tracker handover']];
context.getRange('B1:B29').format.columnWidth=32;context.getRange('C1:C29').format.columnWidth=85;context.getRange('D1:D29').format.columnWidth=75;
context.getRange('C5:C9').format.fill=amber;context.getRange('C9').setNumberFormat('yyyy-mm-dd');context.getRange('C13').setNumberFormat('yyyy-mm-dd');
context.getRange('B11:D12').format.rowHeight=40;header(context,'B22:D22');
context.getRange('B26:D26').values=[['Team slot','Authorized cohort / team reference','Roster approval evidence']];header(context,'B26:D26');
for(let i=0;i<5;i++)cell(context,`B${27+i}`,`Slot ${i+1}`);
context.getRange('C27:D31').format.fill=amber;
const retests=newSheet('RETEST LOG','Isolated retests and outstanding acceptance','K',21);
retests.getRange('B6:J6').values=[['Check ID','Scope','Local result','UAT status','Remaining evidence / dependency','Evidence reference','Executor','Date','Applicability']];header(retests,'B6:J6');
const qa=[
 ['W1-06','UI and setup validation','Pass','Retest needed','Hosted interaction and required-field screenshot','phase-eighteen-retests.log; W1-06-setup.html'],
 ['W1-18','Direct server actions','Pass','Retest needed','Authenticated staging HTTP/browser retest before release','phase-eighteen-retests.log'],
 ['W1-19','Genuine external thread','Not run','Blocked','Authorized genuine thread and human evidence review','No synthetic thread accepted as genuine'],
 ['W1-25','Publication and privacy','Pass','Retest needed','Named CC/MC current staging publication and privacy review','25-player workflow plus scheduled authority regressions'],
 ['W1-A01','Blank final research link','Pass','Retest needed','Authenticated staging final-submit capture','No record, reward or audit-event change in isolated test'],
 ['W1-A02','Blank EOD reflection','Pass','Retest needed','Authenticated staging final-submit capture','No reflection, reward or audit-event change in isolated test'],
 ];
const services=[
 ['EXT-MAIL','Email recovery','Microsoft app credentials, mailbox authorization and authorized delivery test'],
 ['EXT-CRON','Scheduled processing','Scheduler secret, configuration and run logs'],
 ['EXT-DEPLOY','Hosted configuration','Authoritative deployment revision, environment access and staging identities'],
 ['EXT-NOTICE','Institutional notices','Approved provider/authentication and CC-approved recipients'],
 ['EXT-MEDIA','Live monitoring','LiveKit credentials, signed webhook and maintenance scheduler'],
 ['EXT-RECORD','Recording','Private S3, egress, retention and consent acceptance'],
 ['EXT-GIT','Repository participation','Repository manager and accepted learner access evidence'],
 ];
for(let i=0;i<qa.length;i++)retests.getRange(`B${i+7}:J${i+7}`).values=[[...qa[i],qa[i][2]==='Pass'?'Codex automation':null,qa[i][2]==='Pass'?new Date():null,'Required retest']];
for(let i=0;i<services.length;i++)retests.getRange(`B${i+13}:J${i+13}`).values=[[services[i][0],services[i][1],'Not run','Blocked',services[i][2],'Phase 17 inspection',null,null,i===4||i===5?'Conditional; decision pending':'Required for this service']];
retests.getRange('B20:J20').values=[['D05','Original assessment rubric','Not run','Blocked','Authoritative original 33/34-mark rubric and approved disposition','Pending policy decision',null,null,'Required for rubric acceptance']];
for(const [c,w]of Object.entries({B:18,C:30,D:16,E:21,F:66,G:62,H:24,I:16,J:33}))retests.getRange(`${c}1:${c}21`).format.columnWidth=w;
cell(retests,'K6','Effective UAT');header(retests,'K6:K6');retests.getRange('K1:K21').format.columnWidth=22;
for(let r=7;r<=20;r++)formula(retests,`K${r}`,`=IF(OR(E${r}="Pass",E${r}="N/A"),IF(AND(H${r}<>"",COUNT(I${r})=1,G${r}<>"",'RUN CONTEXT'!$C$5<>"",'RUN CONTEXT'!$C$6<>"",IF(E${r}="N/A",AND(LEFT(J${r},11)="Conditional",F${r}<>""),TRUE)),E${r},"Retest needed"),IF(OR(E${r}="Not run",E${r}="Fail",E${r}="Blocked",E${r}="Retest needed"),E${r},"Retest needed"))`);
retests.getRange('I7:I20').setNumberFormat('yyyy-mm-dd');retests.getRange('B7:J20').format.rowHeight=58;retests.freezePanes.freezeColumns(2);
const gates=newSheet('TEAM GATES','Per-team sprint gate decisions','L',181);
gates.getRange('B6:L6').values=[['Team slot','Cohort / team reference','Day key','Gate ID','CC criterion','Result','Reviewer','Test date','Evidence reference','Reason / defect','Effective result']];header(gates,'B6:L6');
let gateRow=7;
for(let sourceRow=8;sourceRow<=42;sourceRow++)for(let team=1;team<=5;team++,gateRow++){
 cell(gates,`B${gateRow}`,`Slot ${team}`);cell(gates,`G${gateRow}`,'Not run');
 formula(gates,`C${gateRow}`,`=IF('RUN CONTEXT'!C${26+team}="","",'RUN CONTEXT'!C${26+team})`);
 for(const [c,sourceCol]of [['D','B'],['E','C'],['F','D']])formula(gates,`${c}${gateRow}`,`='CC GATES'!${sourceCol}${sourceRow}`);
 formula(gates,`L${gateRow}`,`=IF(G${gateRow}="Pass",IF(AND(C${gateRow}<>"",H${gateRow}<>"",COUNT(I${gateRow})=1,J${gateRow}<>"",'RUN CONTEXT'!$C$5<>"",'RUN CONTEXT'!$C$6<>""),"Pass","Retest needed"),IF(OR(G${gateRow}="Not run",G${gateRow}="Fail",G${gateRow}="Blocked",G${gateRow}="Retest needed"),G${gateRow},"Retest needed"))`);
}
gates.getRange('G7:G181').dataValidation={rule:{type:'list',values:statuses.filter(x=>x!=='N/A')}};
for(let r=7;r<=181;r++){
 const mappingRow=27+(r-7)%5;
 formula(gates,`L${r}`,`=IF(G${r}="Pass",IF(AND(C${r}<>"",COUNTIF('RUN CONTEXT'!$C$27:$C$31,C${r})=1,'RUN CONTEXT'!D${mappingRow}<>"",H${r}<>"",COUNT(I${r})=1,J${r}<>"",'RUN CONTEXT'!$C$5<>"",'RUN CONTEXT'!$C$6<>""),"Pass","Retest needed"),IF(OR(G${r}="Not run",G${r}="Fail",G${r}="Blocked",G${r}="Retest needed"),G${r},"Retest needed"))`);
}
gates.getRange('I7:I181').setNumberFormat('yyyy-mm-dd');
for(const [c,w]of Object.entries({B:13,C:30,D:16,E:19,F:80,G:18,H:26,I:16,J:46,K:45,L:21}))gates.getRange(`${c}1:${c}181`).format.columnWidth=w;
gates.getRange('B7:L181').format.rowHeight=58;gates.getRange('G7:K181').format.fill=amber;gates.freezePanes.freezeColumns(3);

const staging=`AND('RUN CONTEXT'!$C$5<>"",'RUN CONTEXT'!$C$6<>"")`;
for(const [name,last]of [['MC DAILY',317],['CC DAILY',241]]){
 const s=workbook.worksheets.getItem(name);cell(s,'U3','Effective UAT status');header(s,'U3:U3');s.getRange(`U3:U${last}`).format.columnWidth=23;
 for(let r=4;r<=last;r++)formula(s,`U${r}`,`=IF(A${r}="","",IF(OR(O${r}="Pass",O${r}="N/A"),IF(AND(${staging},P${r}<>"",COUNT(Q${r})=1,R${r}<>"",IF(O${r}="N/A",AND(M${r}<>"Required",N${r}<>"Always",N${r}<>"",T${r}<>""),TRUE)),O${r},"Retest needed"),IF(OR(O${r}="Not run",O${r}="Fail",O${r}="Blocked",O${r}="Retest needed"),O${r},"Retest needed")))`);
}
const ccDaily=workbook.worksheets.getItem('CC DAILY');cell(ccDaily,'O6','Blocked');cell(ccDaily,'R6','D05 pending original rubric; no weights or marks changed');cell(ccDaily,'T6','Pending authoritative rubric and approved disposition');cell(ccDaily,'O7','Blocked');cell(ccDaily,'R7','Genuine external-thread assessment route remains unverified');
const ccGates=workbook.worksheets.getItem('CC GATES');cell(ccGates,'K3','Effective result');header(ccGates,'K3:K3');ccGates.getRange('K3:K42').format.columnWidth=23;
cell(ccGates,'G4','Blocked');cell(ccGates,'J4','D05 pending. Baseline privacy can be tested; rubric acceptance remains blocked.');
for(let r=4;r<=7;r++)formula(ccGates,`K${r}`,`=IF(${r}=${4},IF('RUN CONTEXT'!$C$12="Pending","Blocked",G${r}),IF(OR(G${r}="Pass",G${r}="N/A"),IF(AND(${staging},H${r}<>"",I${r}<>"",IF(G${r}="N/A",AND(C${r}="W1-RECOV",J${r}<>""),TRUE)),G${r},"Retest needed"),IF(OR(G${r}="Not run",G${r}="Fail",G${r}="Blocked",G${r}="Retest needed"),G${r},"Retest needed")))`);
for(let r=8;r<=42;r++){
 const start=7+(r-8)*5,end=start+4,range=`'TEAM GATES'!$L$${start}:$L$${end}`;
 formula(ccGates,`G${r}`,`=IF(COUNTIF(${range},"Fail")>0,"Fail",IF(COUNTIF(${range},"Blocked")>0,"Blocked",IF(COUNTIF(${range},"Retest needed")>0,"Retest needed",IF(COUNTIF(${range},"Pass")=5,"Pass","Not run"))))`);
 formula(ccGates,`K${r}`,`=G${r}`);
}
const qaSheet=workbook.worksheets.getItem('QA FOLLOWUPS');
for(let i=0;i<qa.length;i++){formula(qaSheet,`F${i+4}`,`='RETEST LOG'!K${i+7}`);cell(qaSheet,`G${i+4}`,`Local automation: ${qa[i][2]}. Hosted acceptance is tracked in RETEST LOG.`);cell(qaSheet,`H${i+4}`,`RETEST LOG row ${i+7}`);}

const plan=workbook.worksheets.getItem('DAY PLAN');
plan.getRange('O3:T3').values=[['Accepted N/A','Retest needed','Gates open','Gate Fail','Gate Blocked','Gate retest']];header(plan,'O3:T3');plan.getRange('O3:T39').format.columnWidth=18;
function countRole(r,status){return `COUNTIFS('MC DAILY'!$B$4:$B$317,A${r},'MC DAILY'!$U$4:$U$317,"${status}")+COUNTIFS('CC DAILY'!$B$4:$B$241,A${r},'CC DAILY'!$U$4:$U$241,"${status}")`;}
for(let r=4;r<=39;r++){
 formula(plan,`I${r}`,`=COUNTIFS('MC DAILY'!$B$4:$B$317,A${r},'MC DAILY'!$U$4:$U$317,"Pass")`);
 formula(plan,`J${r}`,`=COUNTIFS('CC DAILY'!$B$4:$B$241,A${r},'CC DAILY'!$U$4:$U$241,"Pass")`);
 for(const [col,status]of [['K','Fail'],['L','Blocked'],['O','N/A'],['P','Retest needed']])formula(plan,`${col}${r}`,`=${countRole(r,status)}`);
 const gateCount=status=>`COUNTIFS('CC GATES'!$B$4:$B$42,A${r},'CC GATES'!$K$4:$K$42,"${status}")`;
 formula(plan,`Q${r}`,`=COUNTIF('CC GATES'!$B$4:$B$42,A${r})-${gateCount('Pass')}-${gateCount('N/A')}`);
 for(const [col,status]of [['R','Fail'],['S','Blocked'],['T','Retest needed']])formula(plan,`${col}${r}`,`=${gateCount(status)}`);
 formula(plan,`M${r}`,`=IF(K${r}+R${r}>0,"FAIL",IF(L${r}+S${r}>0,"BLOCKED",IF(P${r}+T${r}>0,"RETEST NEEDED",IF(I${r}+J${r}+O${r}=G${r}+H${r},IF(Q${r}>0,"GATES PENDING",IF(O${r}>0,"COMPLETE WITH N/A","ALL PASS")),IF(I${r}+J${r}+O${r}=0,"NOT RUN","IN PROGRESS")))))`);
}
const dash=workbook.worksheets.getItem('DASHBOARD');cell(dash,'I4','ROLE UAT PASS');cell(dash,'K4','ROLE UAT FAIL');
for(let i=0;i<5;i++)formula(dash,`D${18+i}`,`=IF('RUN CONTEXT'!C${5+i}="","",'RUN CONTEXT'!C${5+i})`);
dash.getRange('D22').setNumberFormat('yyyy-mm-dd');
formula(dash,'I5',`=COUNTIF('MC DAILY'!$U$4:$U$317,"Pass")+COUNTIF('CC DAILY'!$U$4:$U$241,"Pass")`);
formula(dash,'K5',`=COUNTIF('MC DAILY'!$U$4:$U$317,"Fail")+COUNTIF('CC DAILY'!$U$4:$U$241,"Fail")`);
dash.mergeCells('A30:K30');cell(dash,'A30','PHASE 18 CURRENT ACCEPTANCE');header(dash,'A30:K30');
const metrics=[['Overall status',`=IF(OR(COUNTIF('DAY PLAN'!$M$4:$M$39,"FAIL")>0,COUNTIF('RETEST LOG'!$E$7:$E$20,"Fail")>0),"FAIL",IF(OR(COUNTIF('DAY PLAN'!$M$4:$M$39,"BLOCKED")>0,COUNTIF('RETEST LOG'!$E$7:$E$20,"Blocked")>0),"BLOCKED",IF(OR(COUNTIF('DAY PLAN'!$M$4:$M$39,"RETEST NEEDED")>0,COUNTIF('RETEST LOG'!$E$7:$E$20,"Retest needed")>0),"RETEST NEEDED",IF(COUNTIF('DAY PLAN'!$M$4:$M$39,"ALL PASS")+COUNTIF('DAY PLAN'!$M$4:$M$39,"COMPLETE WITH N/A")=36,"COMPLETE","NOT COMPLETE"))))`,'Human and hosted acceptance remain open'],
 ['Gate definitions',`=G5`,'39 definitions: four Week 1 controls and 35 sprint gates'],
 ['Team decisions',`=COUNTA('TEAM GATES'!$E$7:$E$181)`,'175 required records across five placeholder slots'],
 ['Team Pass',`=COUNTIF('TEAM GATES'!$L$7:$L$181,"Pass")`,'Requires team, reviewer, date, evidence and staging identity'],
 ['Gate Fail',`=COUNTIF('CC GATES'!$K$4:$K$42,"Fail")`,'A failed independent CC gate blocks completion'],
 ['Gate Blocked',`=COUNTIF('CC GATES'!$K$4:$K$42,"Blocked")`,'Includes D05 rubric acceptance'],
 ['Role accepted N/A',`=COUNTIF('MC DAILY'!$U$4:$U$317,"N/A")+COUNTIF('CC DAILY'!$U$4:$U$241,"N/A")`,'Conditional trigger absent, with reason and execution evidence'],
 ['Role retest needed',`=COUNTIF('MC DAILY'!$U$4:$U$317,"Retest needed")+COUNTIF('CC DAILY'!$U$4:$U$241,"Retest needed")`,'Includes unsupported Pass and invalid N/A entries'],
 ['Local follow-ups passed',`=COUNTIF('RETEST LOG'!$D$7:$D$12,"Pass")`,'Automated local coverage only. Not hosted UAT Pass'],
 ['Follow-ups awaiting UAT',`=COUNTIF('RETEST LOG'!$E$7:$E$12,"Retest needed")`,'Named reviewers and current staging evidence remain required'],
 ['External checks blocked',`=COUNTIF('RETEST LOG'!$E$13:$E$19,"Blocked")`,'Missing services are Blocked, not N/A'],
 ['D05',`='RUN CONTEXT'!C12`,'No new rubric, weights, rescaling or marks implemented']];
for(let i=0;i<metrics.length;i++){let r=i+31;dash.mergeCells(`A${r}:C${r}`);dash.mergeCells(`E${r}:K${r}`);cell(dash,`A${r}`,metrics[i][0]);formula(dash,`D${r}`,metrics[i][1]);cell(dash,`E${r}`,metrics[i][2]);dash.getRange(`A${r}:K${r}`).format={font:{name:'Carlito',size:10},rowHeight:29,verticalAlignment:'center',wrapText:true,fill:i%2?pale:'#FFFFFF'};dash.getRange(`D${r}`).format={horizontalAlignment:'center',font:{bold:true}};}
formula(dash,'D31',`=IF(OR(COUNTIF('DAY PLAN'!$M$4:$M$39,"FAIL")>0,COUNTIF('RETEST LOG'!$K$7:$K$20,"Fail")>0),"FAIL",IF(OR(COUNTIF('DAY PLAN'!$M$4:$M$39,"BLOCKED")>0,COUNTIF('RETEST LOG'!$K$7:$K$20,"Blocked")>0),"BLOCKED",IF(OR(COUNTIF('DAY PLAN'!$M$4:$M$39,"RETEST NEEDED")>0,COUNTIF('RETEST LOG'!$K$7:$K$20,"Retest needed")>0),"RETEST NEEDED",IF(AND(COUNTIF('DAY PLAN'!$M$4:$M$39,"ALL PASS")+COUNTIF('DAY PLAN'!$M$4:$M$39,"COMPLETE WITH N/A")=36,COUNTIF('RETEST LOG'!$K$7:$K$20,"Pass")+COUNTIF('RETEST LOG'!$K$7:$K$20,"N/A")=14),"COMPLETE","NOT COMPLETE"))))`);
formula(dash,'D40',`=COUNTIF('RETEST LOG'!$K$7:$K$12,"Retest needed")`);
formula(dash,'D41',`=COUNTIF('RETEST LOG'!$K$13:$K$19,"Blocked")`);
formula(context,'C16',`=DASHBOARD!D31`);
formula(retests,'K20',`=IF('RUN CONTEXT'!C12="Pending","Blocked",IF(AND(E20="Pass",H20<>"",COUNT(I20)=1,G20<>"",${staging}),"Pass",IF(OR(E20="Not run",E20="Fail",E20="Blocked"),E20,"Retest needed")))`);
retests.getRange('E7:E20').dataValidation={rule:{type:'list',values:statuses}};

for(const [s,a]of [[gates,'L7:L181'],[retests,'E7:E20'],[plan,'M4:M39'],[ccGates,'K4:K42'],[dash,'D31']]){
 const first=a.split(':')[0];s.getRange(a).conditionalFormats.addCustom(`=OR(${first}="Blocked",${first}="BLOCKED",${first}="Fail",${first}="FAIL")`,{fill:'#FCE4D6',font:{color:'#9C2B18',bold:true}});
 s.getRange(a).conditionalFormats.addCustom(`=OR(${first}="Retest needed",${first}="RETEST NEEDED")`,{fill:amber,font:{color:'#7B5500'}});
}
// Verify recalculation boundaries using temporary edits, restored before export.
const checks=[];
const expect=(label,s,a,value)=>{workbook.recalculate();const actual=s.getRange(a).values[0][0];if(actual!==value)throw Error(`${label}: ${actual} != ${value}`);checks.push(label);};
expect('external and D05 blockers retained',dash,'D31','BLOCKED');
cell(gates,'G7','Pass');expect('unsupported team Pass is not accepted',gates,'L7','Retest needed');cell(gates,'G7','Not run');
cell(context,'C5','https://staging.example.invalid');cell(context,'C6','synthetic-revision');
const mc=workbook.worksheets.getItem('MC DAILY');
const save=mc.getRange('M4:T6').values;
for(let r=4;r<=6;r++){cell(mc,`O${r}`,'Pass');cell(mc,`P${r}`,'Synthetic reviewer');cell(mc,`Q${r}`,new Date('2026-12-11T00:00:00Z'));cell(mc,`R${r}`,'synthetic evidence');}
const ccSave=ccDaily.getRange('O4:T8').values;
const gateSave=ccGates.getRange('G4:K4').values;
cell(context,'C12','Approved for formula test only');cell(ccGates,'G4','Pass');
for(let r=4;r<=8;r++){cell(ccDaily,`O${r}`,'Pass');cell(ccDaily,`P${r}`,'Synthetic reviewer');cell(ccDaily,`Q${r}`,new Date('2026-12-11T00:00:00Z'));cell(ccDaily,`R${r}`,'synthetic evidence');}
// Preflight has five CC rows (4:8). No CC gate has W0-PRE.
expect('all applicable preflight tasks complete',plan,'M4','ALL PASS');
cell(mc,'O4','N/A');expect('required Always task cannot be N/A',mc,'U4','Retest needed');
cell(mc,'M4','Conditional');cell(mc,'N4','Conditional trigger absent');cell(mc,'T4','No applicable trigger in this synthetic formula test');
expect('documented conditional N/A counts as complete',plan,'M4','COMPLETE WITH N/A');
cell(mc,'O5','Retest needed');expect('retest propagates into day summary',plan,'M4','RETEST NEEDED');
cell(mc,'O5','Pass');cell(gates,'G7','Fail');expect('team Fail reaches independent gate',ccGates,'G8','Fail');
const gateDay=ccGates.getRange('B8').values[0][0];const dayKeys=plan.getRange('A4:A39').values.map(x=>x[0]);expect('team gate Fail reaches day',plan,`M${4+dayKeys.indexOf(gateDay)}`,'FAIL');expect('gate Fail reaches overall status',dash,'D31','FAIL');
cell(gates,'G7','Not run');
const fridayChanges=[];
for(const [s,last]of [[mc,317],[ccDaily,241]])for(let r=4;r<=last;r++)if(s.getRange(`B${r}`).values[0][0]===gateDay){fridayChanges.push([s,r,s.getRange(`O${r}:T${r}`).values]);cell(s,`O${r}`,'Pass');cell(s,`P${r}`,'Synthetic reviewer');cell(s,`Q${r}`,new Date('2026-12-11T00:00:00Z'));cell(s,`R${r}`,'synthetic evidence');}
expect('role completion cannot bypass pending gates',plan,`M${4+dayKeys.indexOf(gateDay)}`,'GATES PENDING');
for(const [s,r,values]of fridayChanges)s.getRange(`O${r}:T${r}`).values=values;
cell(gates,'G181','Fail');expect('last team and gate aggregate correctly',ccGates,'G42','Fail');cell(gates,'G181','Not run');
mc.getRange('M4:T6').values=save;ccDaily.getRange('O4:T8').values=ccSave;ccGates.getRange('G4:K4').values=gateSave;
cell(gates,'G7','Not run');cell(context,'C5',null);cell(context,'C6',null);cell(context,'C12','Pending');
formula(ccGates,'K4',`=IF('RUN CONTEXT'!$C$12="Pending","Blocked",IF(AND(${staging},H4<>"",I4<>""),G4,"Retest needed"))`);
workbook.recalculate();expect('final restored status',dash,'D31','BLOCKED');
console.log((await workbook.inspect({kind:'table',range:'DASHBOARD!A30:K42',include:'values,formulas',tableMaxRows:13,tableMaxCols:5,maxChars:1600})).ndjson);
console.log((await workbook.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:10},summary:'formula errors',maxChars:1500})).ndjson);
for(const [name,range]of [['DASHBOARD','A30:K42'],['DAY PLAN','G3:T9'],['QA FOLLOWUPS','A3:I9'],['RUN CONTEXT','B2:D31'],['RETEST LOG','B6:K12'],['TEAM GATES','B6:L10'],['CC GATES','F3:K9'],['MC DAILY','N3:U8'],['CC DAILY','N3:U8']]){
 const image=await workbook.render({sheetName:name,range,scale:1,format:'png'});
 await fs.writeFile(`tmp/phase18-artifact/${name.replaceAll(' ','-')}.png`,new Uint8Array(await image.arrayBuffer()));
}
const output=await SpreadsheetFile.exportXlsx(workbook);await output.save(`${outputDir}/CODEWILD_Phase_18_UAT_Tracking.xlsx`);
await fs.writeFile('tmp/phase18-artifact/build-evidence.json',JSON.stringify({sourceHash,commit,codeHash,isolatedTests:total,formulaChecks:checks,output:`${outputDir}/CODEWILD_Phase_18_UAT_Tracking.xlsx`},null,2));
console.log('Saved Phase 18 tracking copy',JSON.stringify({isolatedTests:total,formulaChecks:checks.length}));
