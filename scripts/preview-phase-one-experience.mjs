// Preview/export only. Reads game assets; never connects to the database.
import fs from "node:fs/promises";
import {resolve} from "node:path";
import vm from "node:vm";
import sharp from "sharp";
import {createGameAudio} from "../lib/game-audio.js";

const output=resolve("artifacts/phase-one-preview");
await fs.mkdir(output,{recursive:true});
const images={};
for(const expression of ["welcoming","guiding","concerned","celebrating"]){
  images[expression]="data:image/webp;base64,"+(await sharp(`public/images/pip/pip-${expression}.webp`).resize(300).webp({quality:80}).toBuffer()).toString("base64");
}
images.helicopter="data:image/webp;base64,"+(await sharp("public/images/flight-helicopter-right.png").resize(500).webp({quality:82}).toBuffer()).toString("base64");
const ground="data:image/webp;base64,"+(await sharp("public/images/flight-mission-ground-v2.png").resize(1000).webp({quality:74}).toBuffer()).toString("base64");
const audioSource=(await fs.readFile("lib/game-audio.js","utf8")).replaceAll("export ","");
const styles=(await fs.readFile("app/flight-experience.css","utf8"))+(await fs.readFile("app/reward-transitions.css","utf8"));
const font=(await fs.readFile("node_modules/@fontsource/rajdhani/files/rajdhani-latin-600-normal.woff2")).toString("base64");
const htmlPath=resolve(output,"phase-one-animations.html");
let html=await fs.readFile(htmlPath,"utf8");
// A second run refreshes audio and images while preserving the literal fragment.
if(html.includes("/* AUDIO_SOURCE */")) {
  html=html.replace("/* AUDIO_SOURCE */",audioSource)
    .replace("/* ASSET_DATA */{}",JSON.stringify(images))
    .replace("/* GAME_CSS */",styles.replaceAll("body[data-flight-experience]","#phase-one-preview")+`\n@font-face{font-family:Rajdhani;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:600}`)
    .replaceAll("__GROUND__",ground).replaceAll("__HELICOPTER__",images.helicopter).replaceAll("__KIKO__",images.welcoming);
  await fs.writeFile(htmlPath,html);
}
if(Buffer.byteLength(html)>1000000)throw Error("Preview exceeds inline size budget");
if(/__(GROUND|HELICOPTER|KIKO)__/.test(html))throw Error("Unresolved preview assets");
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script);

// Small offline Web Audio renderer. The real engine supplies all source nodes,
// frequencies, scheduled envelopes, connections, noise and filter parameters.
class Param {
  value=1;inputs=[];events=[];
  setValueAtTime(value,time){this.events.push({type:"set",value,time});}
  linearRampToValueAtTime(value,time){this.events.push({type:"linear",value,time});}
  exponentialRampToValueAtTime(value,time){this.events.push({type:"exponential",value,time});}
  setTargetAtTime(value,time,tau){this.events.push({type:"target",value,time,tau});}
  cancelScheduledValues(time){this.events=this.events.filter(event=>event.time<time);}
  at(time){
    let value=this.value,at=0,target=null;
    const settle=t=>target?target.value+(value-target.value)*Math.exp(-(t-at)/target.tau):value;
    for(const event of this.events){
      if(time<event.time){
        if(event.type==="linear"||event.type==="exponential"){
          const fraction=Math.max(0,Math.min(1,(time-at)/(event.time-at)));
          return event.type==="linear"?value+(event.value-value)*fraction:value*Math.pow(event.value/value,fraction);
        }
        return settle(time);
      }
      value=settle(event.time);at=event.time;
      if(event.type==="target")target=event;
      else {value=event.value;target=null;}
    }
    return settle(time);
  }
}
class Node {
  constructor(kind){this.kind=kind;this.inputs=[];this.gain=new Param();this.frequency=new Param();this.frequency.value=440;this.startAt=Infinity;this.stopAt=Infinity;this.cacheIndex=-1;this.history=[0,0,0,0];}
  connect(target){target.inputs.push(this);}
  disconnect(){}
  start(at=0){this.startAt=at;}
  stop(at=0){this.stopAt=at;}
  sample(index,time,rate){
    if(this.cacheIndex===index)return this.cache;
    let value=0;
    const incoming=()=>this.inputs.reduce((sum,node)=>sum+node.sample(index,time,rate),0);
    if(this.kind==="oscillator"&&time>=this.startAt&&time<this.stopAt)value=Math.sin(2*Math.PI*this.frequency.at(time)*(time-this.startAt));
    if(this.kind==="buffer"&&time>=this.startAt&&time<this.stopAt){const samples=this.buffer.getChannelData(0),n=Math.round((time-this.startAt)*rate);value=this.loop?samples[n%samples.length]:samples[n]||0;}
    if(this.kind==="gain")value=incoming()*(this.gain.at(time)+this.gain.inputs.reduce((sum,node)=>sum+node.sample(index,time,rate),0));
    if(this.kind==="destination")value=incoming();
    if(this.kind==="filter"){
      const omega=2*Math.PI*this.frequency.at(time)/rate,cos=Math.cos(omega),alpha=Math.sin(omega)/2,a0=1+alpha;
      const b0=(1-cos)/2/a0,b1=(1-cos)/a0,b2=b0,a1=-2*cos/a0,a2=(1-alpha)/a0;
      const [x1,x2,y1,y2]=this.history,x=incoming();value=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;this.history=[x,x1,value,y1];
    }
    this.cacheIndex=index;this.cache=value;return value;
  }
}
let recording;
class RecordingContext {
  currentTime=0;sampleRate=48000;state="suspended";destination=new Node("destination");
  constructor(){recording=this;}
  createGain(){return new Node("gain");}createOscillator(){return new Node("oscillator");}createBufferSource(){return new Node("buffer");}createBiquadFilter(){return new Node("filter");}
  createBuffer(channels,length){const data=new Float32Array(length);return {getChannelData:()=>data};}
  async resume(){this.state="running";}async close(){this.state="closed";}
}
globalThis.AudioContext=RecordingContext;
async function sample(name){
  const engine=createGameAudio();engine.configure({muted:false,effects:true,kiko:true,ambience:false,volume:.35});await engine.unlock();
  const context=recording;context.currentTime=.2;
  if(name==="helicopter"){engine.travel(true);context.currentTime=3.2;engine.travel(false);}
  else if(name==="button"){for(const time of [.2,.55,.9]){context.currentTime=time;engine.cue("click");}}
  else engine.cue(name,name==="arrival"?"kiko":"effects");
  const duration=name==="helicopter"?3.5:name==="button"?1.1:1;
  // Render warmup too so the low-pass and envelopes have the correct histories.
  const values=new Float32Array(Math.ceil((duration+.2)*context.sampleRate));
  let peak=0;
  for(let index=0;index<values.length;index++){const value=context.destination.sample(index,index/context.sampleRate,context.sampleRate);if(!Number.isFinite(value))throw Error("Invalid audio sample");values[index]=value;if(index>=.2*context.sampleRate)peak=Math.max(peak,Math.abs(value));}
  if(peak<1e-7)throw Error("Silent exported cue: "+name);
  const trimmed=values.subarray(.2*context.sampleRate),wav=Buffer.alloc(44+trimmed.length*2);
  wav.write("RIFF");wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(context.sampleRate,24);wav.writeUInt32LE(context.sampleRate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(trimmed.length*2,40);
  // Preview files are normalized for easy listening; the inline widget keeps
  // the actual default game volume. This changes loudness, never pitch/timing.
  const scale=.32/peak;
  for(let index=0;index<trimmed.length;index++)wav.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(trimmed[index]*scale*32767))),44+index*2);
  await fs.writeFile(resolve(output,`${name}.wav`),wav);engine.dispose();
  return {name,duration,peak,bytes:wav.length};
}
const sounds=[];for(const name of ["helicopter","button","reward","arrival","energy","life"])sounds.push(await sample(name));
await fs.writeFile(resolve(output,"preview-manifest.json"),JSON.stringify({htmlBytes:Buffer.byteLength(html),sounds,audio:"Recorded from game synthesis parameters; WAV listening samples normalized to -10 dBFS peak. Widget uses original volume.",visuals:"Interactive, representative game-effect previews. Not production screenshots. No database or progress changes."},null,2));
console.log(JSON.stringify({html:htmlPath,bytes:Buffer.byteLength(html),sounds:sounds.map(({name,duration})=>({name,duration}))}));
