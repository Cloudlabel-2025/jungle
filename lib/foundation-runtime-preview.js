import { runtimeSourceWarnings } from "./foundation-runtime-files.js";

// This is the supplied observation UI, mounted only in the disposable browser
// container. It runs the learner's real module/route; it does not grade or repair it.
const previewClient = String.raw`
const host=document.querySelector('#learning-output');
const output=document.createElement('pre');
output.setAttribute('aria-live','polite');
output.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;padding:16px;margin-top:16px;border:1px solid #d0d7de;border-radius:6px;background:#f6f8fa;color:#24292f;font:14px/1.7 "Roboto Mono",Consolas,monospace';
let displayed=false;
function display(message,error=false){if(!displayed){host.after(output);displayed=true;}output.textContent=message;output.setAttribute('role',error?'alert':'status');output.style.borderColor=error?'#cf222e':'#d0d7de';}
function browserError(error){display('Application error\n'+(error?.stack||error?.message||String(error)),true);}
window.addEventListener('error',event=>browserError(event.error||event.message));
window.addEventListener('unhandledrejection',event=>browserError(event.reason));
let task;
try{
  task=await fetch('/assignment.json').then(response=>response.json());
  document.querySelector('#learning-title').textContent=task.title;
  document.querySelector('#learning-goal').textContent=task.goal;
  if(task.kind==='react'){
    await import('/react-app.js');
  }else if(task.kind==='html'||task.kind==='css'){
    const frame=document.createElement('iframe');frame.title='Assigned screen';frame.style.cssText='width:100%;height:300px;border:0';
    frame.src=task.kind==='html'?'/'+task.file.replace(/^public\//,''):'/css-preview.html';host.append(frame);
    display('Running the assigned screen. Inspect its controls and layout.');
  }else{
    const button=document.createElement('button');button.type='button';button.textContent='Try the scenario';host.append(button);
    let ownerButton;
    if(task.id==='express-middleware'){
      ownerButton=document.createElement('button');ownerButton.type='button';ownerButton.textContent='Try with owner header';host.append(ownerButton);
    }
    async function run(withOwner=false){
      button.disabled=true;if(ownerButton)ownerButton.disabled=true;
      let timer,requestLabel='Assigned scenario';
      try{
        display('Running your code…');
        if(task.role==='FRONTEND'){
          const {default:solve}=await import('/'+task.file.replace(/^public\//,''));let value;
          if(task.id==='browser-events'){
            const form=document.createElement('form'),input=document.createElement('input'),message=document.createElement('output');
            input.value='Crew';form.append(input,message);host.append(form);solve({form,input,output:message});form.dispatchEvent(new Event('submit',{cancelable:true}));value=message.textContent;
          }else value=await solve(task.args?.[0]);
          display('Actual result\n'+(typeof value==='string'?value:JSON.stringify(value,null,2)));
        }else{
          const request=task.request;
          const path=request?'/api/mission/'+encodeURIComponent(task.id)+request.path:'/api/mission/run';
          const method=request?.method||'POST';requestLabel=method+' '+path;
          const controller=new AbortController();timer=setTimeout(()=>controller.abort(),4000);
          const response=await fetch(path,{method,signal:controller.signal,headers:{'Content-Type':'application/json',...(withOwner?{'x-owner-id':'crew-a'}:{})},
            ...(request?.body||!request?{body:JSON.stringify(request?.body||{id:task.id,input:task.args?.[0]})}:{})});
          const raw=await response.text();let body;try{body=JSON.stringify(JSON.parse(raw),null,2);}catch{body=raw;}
          display(requestLabel+'\nHTTP '+response.status+(response.statusText?' '+response.statusText:'')+'\n'+body,!response.ok);
        }
      }catch(error){
        if(error.name==='AbortError'||error.name==='TimeoutError')
          display(requestLabel+'\nRequest timed out after 4 seconds. Your route did not send an HTTP response. Check that each middleware branch sends a response or calls next().'+(sourceWarnings.length?'\n\n'+sourceWarnings.join('\n'):''),true);
        else browserError(error);
      }finally{clearTimeout(timer);button.disabled=false;if(ownerButton)ownerButton.disabled=false;}
    }
    button.addEventListener('click',()=>run());
    if(ownerButton)ownerButton.addEventListener('click',()=>run(true));
    await run();
  }
}catch(error){browserError(error);}
`;

export function foundationAppRuntimeFiles(files) {
  if (!files["public/assignment.json"] || !files["public/learning-client.js"]) return files;
  const mounted={ ...files,
    ...(files["public/index.html"] ? {
      // Only the supplied observation shell is themed. Task documents in their
      // own iframe and the player's saved styles/source stay untouched.
      "public/index.html": files["public/index.html"].replace(/<link\b[^>]*href=["']\/?styles\.css["'][^>]*>/gi,'').replace("</head>", `<style data-runtime-shell>body{background:#fff;color:#24292f;font:14px/1.6 system-ui;margin:16px}#learning-output{min-width:0}#learning-output>button{margin:8px 8px 8px 0;padding:8px 12px;background:#f6f8fa;color:#24292f;border:1px solid #d0d7de;border-radius:6px;cursor:pointer}#learning-output>button:disabled{opacity:.5}#learning-output>button:focus-visible{outline:2px solid #0969da;outline-offset:3px}</style></head>`),
    } : {}),
    "public/learning-client.js": `const sourceWarnings=${JSON.stringify(runtimeSourceWarnings(files))};\n` + previewClient,
  };
  let assignment;try{assignment=JSON.parse(files['public/assignment.json']);}catch{}
  if(assignment?.kind==='react'){
    // These are supplied observation wrappers, never the learner's component or styles.
    if(typeof files['ui/main.jsx']==='string')mounted['ui/main.jsx']=files['ui/main.jsx'].replace("createRoot(document.querySelector('#react-camp')).render(<CampShell/>);",'');
    mounted['public/index.html']=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div hidden id="learning-title"></div><div hidden id="learning-goal"></div><div id="react-camp" hidden></div><div id="learning-output"></div><script type="module" src="/learning-client.js"></script></body></html>`;
  }
  return mounted;
}

export function foundationPreviewPath(files){
 try{const task=JSON.parse(files['public/assignment.json']);if(task.kind==='html'&&/^public\/[\w./-]+\.html$/.test(task.file)&&!task.file.split('/').includes('..'))return '/'+task.file.slice(7);if(task.kind==='css')return '/css-preview.html';}catch{}return '/';
}
