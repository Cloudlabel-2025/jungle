"use client";
import {useEffect,useRef,useState} from 'react';
import {Github,CheckCircle2} from 'lucide-react';
import fetch from '@/lib/college-fetch.js';
async function api(body){const response=await fetch('/api/github',body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const result=await response.json();if(!response.ok)throw Error(result.error||'GitHub connection could not finish.');return result;}
export default function GitHubConnect({onConnection}){
 const [connection,setConnection]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const cleanup=useRef(()=>{}),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;api().then(result=>{if(mounted.current){setConnection(result);onConnection?.(result);}}).catch(error=>{if(mounted.current)setNotice(error.message);});return()=>{mounted.current=false;cleanup.current();};},[onConnection]);
 async function connect(){
  if(busy)return;const popup=window.open('about:blank','vow-github-connect','popup,width=600,height=720');
  if(!popup){setNotice('Allow the GitHub sign-in window, then click Connect GitHub again.');return;}
  setBusy(true);setNotice('');let listener,timer,expiry;
  const clear=()=>{if(listener)window.removeEventListener('message',listener);clearInterval(timer);clearTimeout(expiry);};
  cleanup.current=()=>{clear();popup.close();};
  try{
   const start=await api({action:'connect'});if(!mounted.current){popup.close();return;}
   listener=async event=>{
    if(event.source!==popup||event.origin!==start.callbackOrigin||event.data?.type!=='vow-github-complete'||event.data.state!==start.state)return;
    clear();popup.close();
    try{if(event.data.error)throw Error(event.data.error);const result=await api({action:'complete',code:event.data.code,state:event.data.state});if(mounted.current){setConnection(result);onConnection?.(result);setNotice('GitHub connected. Email verified.');}}catch(error){if(mounted.current)setNotice(error.message);}finally{if(mounted.current)setBusy(false);}
   };
   window.addEventListener('message',listener);popup.location.href=start.authorizationUrl;
   timer=setInterval(()=>{if(popup.closed){clear();if(mounted.current){setBusy(false);setNotice('GitHub sign-in window closed. Connect again if it was not completed.');}}},1000);
   expiry=setTimeout(()=>{clear();popup.close();if(mounted.current){setBusy(false);setNotice('GitHub sign-in expired. Connect again.');}},600000);
  }catch(error){clear();popup.close();if(mounted.current){setBusy(false);setNotice(error.message);}}
 }
 return <div className="github-connect"><button type="button" className="btn" disabled={busy} onClick={connect}><Github size={16}/>{busy?'Connecting…':connection?.connected?'Reconnect GitHub':'Connect GitHub'}</button>{connection?.connected&&<p className="github-verified"><CheckCircle2 size={16}/><strong>@{connection.login}</strong> · {connection.email} · Verified email</p>}{connection?.setupError&&<p role="status">{connection.setupError}</p>}{notice&&notice!==connection?.setupError&&<p role="status">{notice}</p>}</div>;
}
