import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalTeamRepository,teamContributionUrl,validateRepositoryAssignment,repositorySubmission,publicTeamRepository,repositoryConflictMessage} from '../lib/team-repository.js';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

test('team repository roots reject credentials, subpages, unsafe protocols and unsupported hosts',()=>{
 assert.deepEqual(validateRepositoryAssignment({url:'https://github.com/sasiabinesh292-beep/college-alumni-portal'}),{url:'https://github.com/sasiabinesh292-beep/college-alumni-portal'});
 assert.equal(canonicalTeamRepository(' https://github.com/College/Alumni.git/ '),'https://github.com/college/alumni');
 assert.equal(canonicalTeamRepository('https://gitlab.com/college/group/portal'),'https://gitlab.com/college/group/portal');
 for(const value of ['javascript:alert(1)','http://github.com/a/b','https://person:secret@github.com/a/b','https://github.com/a/b?token=secret','https://github.com/a/b#secret','https://github.com/a/b/tree/main','https://gitlab.com/a/b/-/tree/main','https://example.test/a/b','https://github.com/a%2fb/c','https://github.com/a/b\\c'])assert.throws(()=>canonicalTeamRepository(value),e=>e.status===400,value);
 assert.deepEqual(validateRepositoryAssignment({url:'https://github.com/College/Alumni',ownerEmail:' COLLEGE@example.edu '}),{url:'https://github.com/college/alumni',ownerEmail:'college@example.edu'});
 assert.throws(()=>validateRepositoryAssignment({url:'https://github.com/a/b',ownerEmail:'a@@b.edu'}));
 assert.throws(()=>validateRepositoryAssignment({url:'https://github.com/a/b',ownerEmail:'staff@example.edu',password:'secret'}));
});
test('repository conflicts name only teams visible to the staff member',()=>{
 const assignment={teamId:'spartans'};
 assert.match(repositoryConflictMessage(assignment,[{_id:'spartans',name:'Spartans'}]),/assigned to “Spartans”/);
 assert.match(repositoryConflictMessage(assignment,[]),/outside your current management scope/);
 assert.ok(!repositoryConflictMessage(assignment,[]).includes('Spartans'));
});

test('contribution links must be commits or review requests in the assigned repository',()=>{
 for(const [repo,link] of [
  ['https://github.com/college/portal','https://github.com/College/Portal/commit/abcdef0123456789'],
  ['https://github.com/college/portal','https://github.com/college/portal/pull/12'],
  ['https://gitlab.com/college/group/portal','https://gitlab.com/college/group/portal/-/merge_requests/4'],
  ['https://gitlab.com/college/portal','https://gitlab.com/college/portal/-/commit/abcdef0123456789'],
  ['https://bitbucket.org/college/portal','https://bitbucket.org/college/portal/pull-requests/3'],
 ])assert.equal(teamContributionUrl(link,repo),link);
 for(const link of ['https://github.com/college/portal-other/pull/1','https://github.com/other/portal/pull/1','https://gitlab.com/college/portal/-/merge_requests/1','https://github.com/college/portal/tree/main','https://github.com/college/portal/pull/0','https://github.com/college/portal/commit/not-a-hash','https://github.com/college/portal/pull/1?token=secret'])assert.throws(()=>teamContributionUrl(link,'https://github.com/college/portal'),e=>e.status===400,link);
});

test('submission always binds staff assignment, keeps evidence version and hides managing email from players',()=>{
 const repo={url:'https://github.com/college/portal',version:3,verification:{provider:'github'},ownerEmail:'private@example.edu',updatedBy:'cc'};
 assert.throws(()=>repositorySubmission(null,{}),e=>e.status===409);
 assert.throws(()=>repositorySubmission(repo,{repositoryUrl:'https://github.com/player/personal',contributionUrl:'https://github.com/player/personal/pull/1'}));
 const proof=repositorySubmission(repo,{contributionUrl:'https://github.com/college/portal/pull/1'});assert.equal(proof.repositoryUrl,repo.url);assert.equal(proof.repositoryVersion,3);
 assert.equal(publicTeamRepository(repo).ownerEmail,undefined);assert.equal(publicTeamRepository(repo,true).ownerEmail,repo.ownerEmail);
});

test('repository panel gives staff inline setup and players a read-only team URL without account passwords',async()=>{
 const output=await build({entryPoints:['components/TeamRepositoryPanel.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'}),module={exports:{}};
 new Function('require','module','exports',output.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
 const Panel=module.exports.default,repo={url:'https://github.com/college/portal',version:1,verified:true,ownerEmail:'private@example.edu'};
 const player=renderToStaticMarkup(React.createElement(Panel,{repository:repo,team:{name:'Crew 1'}}));assert.ok(player.includes(repo.url));assert.ok(!player.includes('<input'));assert.ok(!player.includes(repo.ownerEmail));assert.ok(player.includes('own Git account'));assert.ok(player.includes('Select team repository'));
 const linked=renderToStaticMarkup(React.createElement(Panel,{repository:{...repo,projectLinked:true}}));assert.match(linked,/disabled=""[^>]*>Team repository selected/);
 const staff=renderToStaticMarkup(React.createElement(Panel,{staff:true,members:[{name:'Premothan'},{name:'Abinesh'}]}));assert.ok(staff.includes('Team repository URL'));assert.ok(!staff.includes('Connect GitHub'));assert.ok(staff.includes('Assign repository'));assert.ok(!staff.includes('type="email"'));assert.ok(staff.includes('Premothan, Abinesh'));assert.ok(!staff.includes('type="password"'));assert.ok(!staff.includes('<select'));assert.ok(!staff.includes('role="dialog"'));
 const missing=renderToStaticMarkup(React.createElement(Panel,{}));assert.ok(missing.includes('You do not need to create a personal repository'));assert.ok(!missing.includes('<form'));
 const unverified=renderToStaticMarkup(React.createElement(Panel,{repository:{...repo,verified:false}}));assert.ok(unverified.includes('Select team repository'));assert.ok(!unverified.includes('Ask CC/MC to connect GitHub'));
});

test('players can add the assigned repository from the panel and stale assignments show an actionable error',async t=>{
 const output=await build({entryPoints:['components/TeamRepositoryPanel.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'}),module={exports:{}};
 const values=[];let cursor=0;
 const react={...React,useEffect(){},useState(initial){const index=cursor++;if(!(index in values))values[index]=initial;return[values[index],value=>{values[index]=value;}];}};
 const require=createRequire(import.meta.url);
 new Function('require','module','exports',output.outputFiles[0].text)(id=>id==='react'?react:require(id),module,module.exports);
 const Panel=module.exports.default,props={repository:{url:'https://github.com/college/portal',version:2,verified:true},team:{id:'crew'}};
 const render=()=>{cursor=0;return Panel(props);};
 const text=node=>typeof node==='string'?node:Array.isArray(node)?node.map(text).join(''):node?.props?text(node.props.children):'';
 const find=(node,predicate)=>Array.isArray(node)?node.map(n=>find(n,predicate)).find(Boolean):node?.props?(predicate(node)?node:find(node.props.children,predicate)):undefined;
 const previous=globalThis.fetch;t.after(()=>{globalThis.fetch=previous;});
 let request,fail=true;
 globalThis.fetch=async(url,options)=>{request={url,body:JSON.parse(options.body)};return{ok:!fail,json:async()=>fail?{error:'The repository assignment changed. Refresh the notification.'}:{linked:true}};};
 await find(render(),n=>n.type==='button'&&text(n)==='Select team repository').props.onClick();
 assert.match(text(render()),/assignment changed/);
 assert.equal(find(render(),n=>n.type==='button'&&text(n)==='Select team repository').props.disabled,false);
 fail=false;
 await find(render(),n=>n.type==='button'&&text(n)==='Select team repository').props.onClick();
 assert.equal(request.url,'/api/academy');assert.deepEqual(request.body,{action:'USE_TEAM_REPOSITORY',teamId:'crew',version:2});
 assert.equal(find(render(),n=>n.type==='button'&&text(n)==='Team repository selected').props.disabled,true);
 assert.match(text(render()),/Everyone on your team/);
});

test('staff paste a URL and assign without a GitHub connection or email',async()=>{
 const output=await build({entryPoints:['components/TeamRepositoryPanel.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'}),module={exports:{}};
 const values=[];let cursor=0;const react={...React,useEffect(){},useState(initial){const i=cursor++;if(!(i in values))values[i]=initial;return[values[i],v=>values[i]=v];}};
 const require=createRequire(import.meta.url);new Function('require','module','exports',output.outputFiles[0].text)(id=>id==='react'?react:require(id),module,module.exports);
 const text=n=>typeof n==='string'?n:Array.isArray(n)?n.map(text).join(''):n?.props?text(n.props.children):'';
 const find=(n,p)=>Array.isArray(n)?n.map(c=>find(c,p)).find(Boolean):n?.props?(p(n)?n:find(n.props.children,p)):undefined;
 let assigned=0;const render=()=>{cursor=0;return module.exports.default({staff:true,run:async()=>{assigned++;return{assigned:true};}});};
 let tree=render();assert.equal(find(tree,n=>n.type==='button'&&text(n)==='Assign repository').props.disabled,false);
 assert.equal(find(tree,n=>typeof n.props.onConnection==='function'),undefined);
 find(tree,n=>n.type==='input').props.onChange({target:{value:'https://github.com/college/portal'}});
 await find(render(),n=>n.type==='form').props.onSubmit({preventDefault(){}});assert.equal(assigned,1);
 assert.match(text(render()),/Repository assigned and sent to your team/);

});
