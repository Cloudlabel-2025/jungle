"use client";
import {useEffect,useState} from "react";
import {watchSessionEnd} from "@/lib/session-privacy.js";
import fetch, {
  setActiveCollege,
  currentCollegePortalHref,
} from "@/lib/college-fetch.js";
import InitialPasswordChange from "./InitialPasswordChange";
import GroupDiscussion from "./GroupDiscussion";
export default function DiscussionGuestWorkspace({ user, college }) {
  const [ended,setEnded]=useState(false);
  useEffect(()=>watchSessionEnd(()=>setEnded(true)),[]);
  setActiveCollege(college?.id);
  const signOut = async () => {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (response.ok)
      window.location.assign(currentCollegePortalHref("/gamer/dashboard"));
  };
  if(ended)return <main className="panel"><h1>Discussion session ended</h1><button className="btn" onClick={()=>window.location.assign(currentCollegePortalHref("/gamer/dashboard"))}>Sign in again</button></main>;
  if (user.mustChangePassword)
    return (
      <InitialPasswordChange
        user={user}
        college={college}
        onSignOut={signOut}
      />
    );
  return (
    <main className="page">
      <header className="panel">
        <h1>Lecturer group discussion</h1>
        <p>
          {user.name} · {college?.name || "Your college"}
        </p>
        <p>Your access covers only groups assigned by CC.</p>
        <button className="btn" onClick={signOut}>
          Sign out
        </button>
      </header>
      <GroupDiscussion user={user} />
    </main>
  );
}
