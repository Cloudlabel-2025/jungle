"use client";
import {useTransition} from "react";
import {RefreshCw,Unplug} from "lucide-react";
import "./platform.css";

export default function PlatformError({retry,reset}) {
  const [pending,startTransition]=useTransition();
  return <main className="platform-admin pa-connection-error">
    <section role="alert">
      <Unplug size={30} aria-hidden="true"/>
      <span className="pa-kicker">CMS ERROR</span>
      <h1>The college portal is temporarily unavailable.</h1>
      <p>The portal could not load or display this page. Try again. If this continues, share the action you were taking with support so they can check the application logs.</p>
      <button className="pa-primary" type="button" disabled={pending} onClick={()=>startTransition(()=>{
        const recover=retry||reset;
        if(typeof recover==="function")recover();
        else window.location.reload();
      })}><RefreshCw size={16} aria-hidden="true"/>{pending?"Retrying…":"Try again"}</button>
    </section>
  </main>;
}
