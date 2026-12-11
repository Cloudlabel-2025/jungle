// Instrumentation for the owned Phase 19 child server only; no request content.
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Server } from 'node:http';
const file=process.env.P19_METRICS_FILE;
if(file && process.env.P19_DISPOSABLE==='yes'){
 const delay=monitorEventLoopDelay({resolution:20});delay.enable();
 let operations=0,reads=0,writes=0,peakRss=0,peakHeap=0;
 const routes={},context=new AsyncLocalStorage();
 const queryExec=mongoose.Query.prototype.exec;
 mongoose.Query.prototype.exec=async function(...args){
  const row=stats(),key=`${this.model?.collection?.name||'unknown'}.${this.op}`,start=performance.now();
  try{return await queryExec.apply(this,args);}
  finally{
   const duration=performance.now()-start;
   const timing=(row.queryTimings||={})[key]||=((row.queryTimings[key])={count:0,totalMs:0,maxMs:0,samples:[]});
   timing.count++;timing.totalMs+=Math.round(duration);timing.maxMs=Math.max(timing.maxMs,Math.round(duration));
   if(timing.samples.length<2000)timing.samples.push(Math.round(duration));
  }
 };
 const stats=()=>{const key=context.getStore()||'background';return routes[key]||=( {operations:0,transactions:0,attempts:0,transactionMs:0,commands:{}} );};
 const emit=Server.prototype.emit;
 Server.prototype.emit=function(event,...args){if(event==='request'){const req=args[0],path=req.url?.split('?')[0];if(['/api/state','/api/messages','/api/question-quest'].includes(path))return context.run(`${req.method} ${path}`,()=>emit.call(this,event,...args));}return emit.call(this,event,...args);};
 const withTransaction=mongoose.mongo.ClientSession.prototype.withTransaction;
 mongoose.mongo.ClientSession.prototype.withTransaction=function(fn,...args){const row=stats(),start=performance.now();row.transactions++;return withTransaction.call(this,(session)=>{row.attempts++;return fn(session);},...args).finally(()=>{row.transactionMs+=Math.round(performance.now()-start);});};
 mongoose.set('debug',(collection,method)=>{operations++;if(/^(find|count|aggregate|distinct)/.test(method))reads++;else writes++;const row=stats();row.operations++;const key=`${collection}.${method}`;row.commands[key]=(row.commands[key]||0)+1;});
 setInterval(()=>{
  const m=process.memoryUsage();peakRss=Math.max(peakRss,m.rss);peakHeap=Math.max(peakHeap,m.heapUsed);
  writeFileSync(file,JSON.stringify({pid:process.pid,operations,reads,writes,cpu:process.cpuUsage(),rss:m.rss,peakRss,peakHeap,eventLoopP95Ms:delay.percentile(95)/1e6,eventLoopMaxMs:delay.max/1e6,routes}));
 },500).unref();
}
