// Server-only. Learner JavaScript runs inside QuickJS/Wasm, never Node eval/vm.
// There are no host callbacks, real network, filesystem, environment or DB handles.
import {
  newQuickJSWASMModule,
  newVariant,
  RELEASE_SYNC,
} from "quickjs-emscripten";
import Babel from "@babel/standalone";

// Bound the Wasm heap itself as well as QuickJS allocations. The prebuilt
// default permits growth up to 2GB, which is inappropriate for a practice check.
const createRuntimeModule = () =>
  newQuickJSWASMModule(
    newVariant(RELEASE_SYNC, {
      wasmMemory: new WebAssembly.Memory({ initial: 256, maximum: 512 }),
    }),
  );
let QuickJS = await createRuntimeModule();
let recovering;
function recoverRuntimeModule() {
  // Some interpreter OOM paths can fail during disposal. Retire that entire
  // bounded Wasm heap rather than retaining it for the next player's check.
  QuickJS = null;
  recovering ||= createRuntimeModule()
    .then((module) => {
      QuickJS = module;
    })
    .finally(() => {
      recovering = null;
    });
  recovering.catch(() => {});
}
const engine = `
let hooks=[],cursor=0,effects=[],cleanups=[],tree=null,component,props={},mounted=true,lateWrites=0;
export function createElement(type,props,...children){return {type,props:props||{},children:children.flat(Infinity)};}
export function useState(initial){const i=cursor++;if(!(i in hooks))hooks[i]=typeof initial==='function'?initial():initial;return [hooks[i],v=>{if(!mounted){lateWrites++;return;}hooks[i]=typeof v==='function'?v(hooks[i]):v;}];}
export function useReducer(reducer,initial){const [s,set]=useState(initial);return [s,event=>set(old=>reducer(old,event))];}
export function useEffect(fn,deps){const i=cursor++;const previous=hooks[i];if(!previous||!deps||deps.some((v,n)=>v!==previous[n])){hooks[i]=deps||[];effects.push(fn);}}
export const useLayoutEffect=useEffect;
export function useRef(value){const [ref]=useState(()=>({current:value}));return ref;}
export function useMemo(fn,deps){const i=cursor++;if(!hooks[i]||!deps||deps.some((v,n)=>v!==hooks[i].deps[n]))hooks[i]={deps:deps||[],value:fn()};return hooks[i].value;}
export const useCallback=(fn,deps)=>useMemo(()=>fn,deps);
export const createContext=value=>({_value:value});
export const useContext=context=>context._value;
export const Fragment='fragment';
export function render(){cursor=0;tree=component(props);return tree;}
export function mount(fn,p={}){hooks=[];cursor=0;effects=[];cleanups=[];mounted=true;lateWrites=0;component=fn;props=p;render();for(const effect of effects.splice(0)){const cleanup=effect();if(typeof cleanup==='function')cleanups.push(cleanup);}return tree;}
export function unmount(){mounted=false;for(const cleanup of cleanups.splice(0))cleanup();}
export function late(){return lateWrites;}
export function nodes(node=tree){if(!node||typeof node!=='object')return [];if(typeof node.type==='function')return nodes(node.type({...node.props,children:node.children}));return [node,...(node.children||[]).flatMap(nodes)];}
export function text(node=tree){if(node==null||typeof node==='boolean')return '';if(typeof node!=='object')return String(node);return (node.children||[]).map(text).join('');}
export function find(type){return nodes().find(node=>node.type===type);}
export async function flush(){for(let i=0;i<12;i++)await Promise.resolve();render();}
`;
const express = `
export function Router(){
 const layers=[];const router={};
 for(const method of ['get','post','put','patch','delete'])router[method]=(path,...handlers)=>{layers.push({method:method.toUpperCase(),path,handlers});return router;};
 router.use=(...handlers)=>{if(typeof handlers[0]==='string')handlers.shift();layers.push({handlers});return router;};
 router.__request=async function(input){
  const [path,query='']=input.path.split('?'),params={},headers=input.headers||{};
  const req={params,query:Object.fromEntries(query.split('&').filter(Boolean).map(x=>{const [k,v='']=x.split('=');return [decodeURIComponent(k),decodeURIComponent(v.replace(/\\+/g,' '))];})),body:input.body||{},headers,get:name=>headers[name.toLowerCase()],header:name=>headers[name.toLowerCase()]};
  let status=200,body,sent=false,problem;
  const res=new Proxy({status(n){status=n;return this;},json(value){body=value;sent=true;return this;},send(value){body=value;sent=true;return this;},end(){sent=true;return this;}},{get(target,key){
    if(typeof key==='string'&&!(key in target)){const correct=Object.keys(target).find(name=>name.toLowerCase()===key.toLowerCase());if(correct)throw TypeError('res.'+key+' is not a function. Response method names are case-sensitive; use res.'+correct+'(...).');}
    return Reflect.get(target,key);
  }});
  for(const layer of layers){
   if(sent)break;
   if(layer.method){if(layer.method!==input.method)continue;const a=layer.path.split('/'),b=path.split('/');if(a.length!==b.length||a.some((s,i)=>!s.startsWith(':')&&s!==b[i]))continue;for(let i=0;i<a.length;i++)if(a[i].startsWith(':'))params[a[i].slice(1)]=decodeURIComponent(b[i]);}
   for(const handler of layer.handlers){if(sent)break;if(Boolean(problem)!==(handler.length===4))continue;let continued=false;const next=e=>{continued=true;problem=e;};try{await (problem?handler(problem,req,res,next):handler(req,res,next));}catch(e){problem=e;continued=true;}if(!continued&&!sent)return {status,body:null,sent:false};}
  }
  if(problem&&!sent)throw problem;
  return {status,body:body===undefined?null:body,sent};
 };return router;
}
export default {Router,json:()=>((req,res,next)=>next())};
`;
const mongoose = `
const models={};
class Schema{constructor(fields){this.fields=fields;}}
function model(name,schema){class Model{constructor(input){this.input=input;}validateSync(){for(const [key,definition] of Object.entries(schema.fields)){const d=typeof definition==='function'?{type:definition}:definition;let value=this.input[key];if(d.required&&(value==null||value===''))return Error('Required');if(value==null)continue;if(d.type===Number){value=Number(value);if(!Number.isFinite(value)||(d.min!=null&&value<d.min)||(d.max!=null&&value>d.max))return Error('Number constraint');}}return undefined;}}models[name]=Model;return Model;}
export {Schema,model,models};export default {Schema,model,models};
`;
const events = `export class EventEmitter{constructor(){this.listeners={};}on(name,fn){(this.listeners[name]||=[]).push({fn,once:false});return this;}once(name,fn){(this.listeners[name]||=[]).push({fn,once:true});return this;}off(name,fn){this.listeners[name]=(this.listeners[name]||[]).filter(x=>x.fn!==fn);return this;}emit(name,...args){for(const row of [...(this.listeners[name]||[])]){if(row.once)this.off(name,row.fn);row.fn(...args);}return true;}}export default EventEmitter;`;
const setup = `
globalThis.structuredClone=value=>JSON.parse(JSON.stringify(value));
globalThis.console=Object.freeze({log(){},info(){},warn(){},error(){},debug(){}});
globalThis.process=Object.freeze({env:Object.freeze({VOW_PRACTICE_PORT:''})});
globalThis.URL=class URL{constructor(path,base){this.href=String(path);this.base=base;}toString(){return this.href;}};
globalThis.AbortController=class {constructor(){this.signal={aborted:false};}abort(){this.signal.aborted=true;}};
globalThis.fetch=async (path,options)=>{if(path!=='/api/learning')throw Error('Only the fictional practice API is available');return {ok:true,json:async()=>({message:'Express connected'})};};
// Do not let a task change the test's comparison/serialization primitives.
for(const value of [Object,Array,String,Number,Boolean,RegExp,JSON,Promise,Reflect,Function,Set,Map,Date,Error,TypeError,Math]){if(value.prototype)Object.freeze(value.prototype);Object.freeze(value);}
Object.freeze(globalThis);
`;

function compile(source) {
  return Babel.transform(source, {
    sourceType: "module",
    presets: [["react", { runtime: "classic" }]],
    plugins: [
      () => ({
        visitor: {
          MetaProperty(path) {
            if (
              path.node.meta.name === "import" &&
              path.node.property.name === "meta"
            ) {
              const t = Babel.packages.types;
              path.replaceWith(
                t.objectExpression([
                  t.objectProperty(
                    t.identifier("url"),
                    t.stringLiteral("vow://practice/task.js"),
                  ),
                ]),
              );
            }
          },
        },
      }),
    ],
  }).code;
}

// Every run has a fresh context and no promises/callbacks surviving disposal.
export function runFoundationSandbox(source, harness, options = {}, budgetMs = 150) {
  if (!QuickJS)
    throw Error(
      "The practice checker is recovering. Keep your code and try Check solution again shortly.",
    );
  const compiled = compile(source),
    runtime = QuickJS.newRuntime();
  runtime.setMemoryLimit(12 * 1024 * 1024);
  runtime.setMaxStackSize(256 * 1024);
  const deadline = Date.now() + budgetMs;
  let interrupts = 0;
  runtime.setInterruptHandler(
    () => ++interrupts > 10000 || Date.now() > deadline,
  );
  const vm = runtime.newContext();
  let promise;
  const modules = {
    learner: compiled,
    engine,
    react: `import {createElement,useState,useReducer,useEffect,useLayoutEffect,useRef,useMemo,useCallback,createContext,useContext,Fragment} from 'engine';export {createElement,useState,useReducer,useEffect,useLayoutEffect,useRef,useMemo,useCallback,createContext,useContext,Fragment};export default {createElement,useState,useReducer,useEffect,useLayoutEffect,useRef,useMemo,useCallback,createContext,useContext,Fragment};`,
    express,
    mongoose,
    "node:events": events,
    "node:fs/promises": `export async function readFile(path,encoding){if(!String(path).endsWith('/fixtures/config.json')||(encoding!==undefined&&encoding!=='utf8'&&encoding!=='utf-8'))throw Error('Only the supplied fictional config file is readable');return ${JSON.stringify(JSON.stringify({ limit: options.fixtureLimit ?? 25 }))};}export default {readFile};`,
    "../../utilities.js": `export const normalize=value=>String(value).trim();`,
  };
  runtime.setModuleLoader(
    (name) => {
      if (!Object.hasOwn(modules, name))
        throw Error("Unavailable practice module: " + name);
      return modules[name];
    },
    (base, name) => {
      const allowed =
        base === "learner"
          ? [
              "react",
              "express",
              "mongoose",
              "node:events",
              "node:fs/promises",
              "../../utilities.js",
            ]
          : base === "react"
            ? ["engine"]
            : ["learner", "engine"];
      if (!allowed.includes(name))
        throw Error("Import is not available in this practice task: " + name);
      return name;
    },
  );
  function value(result) {
    if (result.error) {
      const detail = vm.dump(result.error);
      result.error.dispose();
      throw Error(detail?.message || "Practice runtime failed");
    }
    return result.value;
  }
  try {
    const configured = setup
      .replace(
        "VOW_PRACTICE_PORT:''",
        `VOW_PRACTICE_PORT:${JSON.stringify(options.practicePort || "")}`,
      )
      .replace(
        "ok:true,json:async()=>({message:'Express connected'})",
        `ok:${options.fetchOk !== false},json:async()=>({message:${JSON.stringify(options.fetchMessage || "Express connected")}})`,
      );
    value(vm.evalCode(configured, "setup.js")).dispose();
    promise = value(
      vm.evalCode(
        `(async()=>{const stringify=JSON.stringify;const before=Reflect.ownKeys(globalThis).map(String).join('|');const {default:solve}=await import('learner');${harness}\nif(Reflect.ownKeys(globalThis).map(String).join('|')!==before)throw Error('Keep changes inside your module; do not modify global state');const result=stringify(report);if(result.length>32768)throw Error('The result is too large');return result;})()`,
        "grader.js",
      ),
    );
    for (let jobs = 0; jobs < 512; jobs++) {
      const state = vm.getPromiseState(promise);
      if (state.type === "fulfilled") {
        try {
          return JSON.parse(vm.getString(state.value));
        } finally {
          state.value.dispose();
        }
      }
      if (state.type === "rejected") {
        try {
          throw Error(
            vm.dump(state.error)?.message || "Practice runtime rejected",
          );
        } finally {
          state.error.dispose();
        }
      }
      const executed = runtime.executePendingJobs(1);
      if (executed.error) {
        const detail = vm.dump(executed.error);
        executed.error.dispose();
        throw Error(detail?.message || "Practice job failed");
      }
      if (executed.value === 0)
        throw Error("The task did not finish its asynchronous work");
    }
    throw Error("The task exceeded the practice job limit");
  } finally {
    try {
      promise?.dispose();
      vm.dispose();
      runtime.dispose();
    } catch {
      recoverRuntimeModule();
    }
  }
}
