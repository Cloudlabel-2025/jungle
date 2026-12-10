import LabBrowser from './LabBrowser';
const examples={
 'semantic-camp':'<main><h1>Camp desk</h1><label for="reference-name">Crew name</label><input id="reference-name" name="referenceName" required><output aria-live="polite">Ready</output></main>',
 'camp-layout':'<main class="reference-grid"><article>Tent</article><article>Water</article><article>Food</article></main><button>Tab here to inspect focus</button>',
 'bootstrap-cards':'<main class="reference-grid supplies"><article>Tent</article><article>Water</article></main>',
};
export function referenceDocument(id){return examples[id]?`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:24px;font:16px/1.5 system-ui;color:#222;background:white}h1{margin-top:0;font-size:28px}label,input,output{display:block}input{padding:9px;margin:8px 0 16px;border:1px solid #999;border-radius:4px}button{margin-top:16px;padding:10px}button:focus-visible,input:focus-visible{outline:3px solid #b4d989;outline-offset:3px}.reference-grid{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}article{padding:20px;border:1px solid #ccc;border-radius:5px}.supplies{grid-template-columns:1fr}@media(min-width:768px){.supplies{grid-template-columns:1fr 1fr}}</style></head><body>${examples[id]}</body></html>`:null;}
export function ResultValue({value}){
 if(Array.isArray(value))return <ul className="lab-result-list">{value.map((item,i)=><li key={i}><ResultValue value={item}/></li>)}</ul>;
 if(value&&typeof value==='object')return <dl className="lab-result-record">{Object.entries(value).map(([key,item])=><div key={key}><dt>{key}</dt><dd><ResultValue value={item}/></dd></div>)}</dl>;
 return <span className="lab-result-value">{value===undefined?'No returned value':value===null?'null':String(value)}</span>;
}
export default function RequiredResult({output}){
 if(!output)return null;
 if(!Object.hasOwn(output,'expected'))return <p><code>POST / GET {output.route}</code> · {output.metric}: {output.minimum}–{output.maximum}</p>;
 const example=referenceDocument(output.referenceId),http=Boolean(output.status||output.input?.method);
 return <div className="lab-required-result">
  {example&&<><p>Reference layout · follow the behaviour and responsive rules below.</p><div className="lab-reference-browser"><LabBrowser title="Required visual result" srcDoc={example}/></div></>}
  {http?<><p className="lab-http-contract"><strong>{output.input?.method||'HTTP'}</strong> <code>{output.input?.path||output.route}</code>{output.status&&<span>Expected status: {output.status}</span>}</p>{output.input?.body&&<><strong>Request body</strong><pre>{JSON.stringify(output.input.body,null,2)}</pre></>}<strong>Expected response body</strong><pre className="lab-json-response">{JSON.stringify(output.expected,null,2)}</pre></>:<>
   {output.input!==undefined&&<section><h5>Example input</h5><ResultValue value={output.input}/></section>}
   <section><h5>{example||['react','html','css'].includes(output.kind)?'Required behaviour':'Required result'}</h5><ResultValue value={output.expected}/></section>
  </>}
 </div>;
}
