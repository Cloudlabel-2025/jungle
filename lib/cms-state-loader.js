export const cmsNeedsSnapshot = screen => !["college-management", "attendance", "calendar", "ide", "monitor", "messages"].includes(screen);

// One in-flight read per mounted college. Replaced/unmounted responses cannot paint.
export function createCmsStateLoader({load,onData,onError,now=Date.now}) {
  let pending=null,controller=null,generation=0,lastLoaded=null;
  return {
    refresh(force=false){
      if(pending&&!force)return pending;
      if(!force&&lastLoaded!==null&&now()-lastLoaded<10000)return Promise.resolve();
      controller?.abort();controller=new AbortController();
      const active=controller,revision=++generation;
      const timeout=setTimeout(()=>active.abort(new Error("Loading took too long. Please try again.")),20000);
      pending=(async()=>{
        await Promise.resolve();
        try{const data=await load(active.signal);if(revision!==generation||active.signal.aborted)return;lastLoaded=now();onData(data);}
        catch(error){if(revision===generation&&(!active.signal.aborted||active.signal.reason?.message?.startsWith("Loading took")))onError(active.signal.aborted?active.signal.reason:error);}
        finally{clearTimeout(timeout);if(revision===generation)pending=null;}
      })();return pending;
    },
    cancel(){generation++;controller?.abort();pending=null;},
  };
}
