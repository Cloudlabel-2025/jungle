"use client";
import {useTransition} from "react";
import {RefreshCw,Unplug} from "lucide-react";
import "./platform.css";

export default function PlatformError({retry,reset}) {
  const [pending,startTransition]=useTransition();
  return <main className="platform-admin pa-connection-error">
    <section role="alert">
      <Unplug size={30} aria-hidden="true"/>
      <span className="pa-kicker">CMS CONNECTION</span>
      <h1>The college portal is temporarily unavailable.</h1>
      <p>College data could not be loaded. Check your connection and retry. If this continues, check the MongoDB connection and Atlas network access.</p>
      <button className="pa-primary" type="button" disabled={pending} onClick={()=>startTransition(()=>{
        const recover=retry||reset;
        if(typeof recover==="function")recover();
        else window.location.reload();
      })}><RefreshCw size={16} aria-hidden="true"/>{pending?"Reconnecting…":"Retry connection"}</button>
    </section>
  </main>;
}
