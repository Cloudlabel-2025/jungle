import { teamInitialFiles } from "./team-lab-project.js";

// A separate project document: never reset or replace the existing team laboratory.
export function academyStarter() {
  const files = { ...teamInitialFiles };
  files["camp.html"] =
    '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Camp Hub prototype</title></head><body><header><h1>Camp Hub</h1><p>Build the five crew features here before converting them to React.</p></header><main id="features"><!-- Level 3: semantic HTML and Bootstrap. Level 4: vanilla JavaScript interactions. --></main><script type="module" src="/src/camp.js"></script></body></html>\n';
  files["src/camp.js"] =
    "import 'bootstrap/dist/css/bootstrap.min.css';\nimport './camp.css';\n// Level 4: add event listeners and local records to your plain HTML prototype.\n";
  files["src/camp.css"] =
    "/* Level 3: write your own accessible styles, then use Bootstrap utilities. */\nbody{padding:24px;color:#173b2a;background:#f5f6f0}\n";
  files["package.json"] =
    JSON.stringify(
      {
        name: "camp-hub",
        version: "1.0.0",
        private: true,
        type: "module",
        scripts: {
          dev: "vite --host 0.0.0.0",
          api: "node server/index.js",
          build: "vite build",
          test: "node --test tests/ledger.test.js",
        },
        dependencies: {
          react: "19.2.0",
          "react-dom": "19.2.0",
          vite: "6.4.6",
          bootstrap: "5.3.8",
          express: "5.1.0",
          mongodb: "6.20.0",
        },
      },
      null,
      2,
    ) + "\n";
  files["src/main.jsx"] =
    "import React from 'react';\nimport {createRoot} from 'react-dom/client';\nimport 'bootstrap/dist/css/bootstrap.min.css';\nimport './styles.css';\nimport App from './App.jsx';\ncreateRoot(document.getElementById('root')).render(<App />);\n";
  files["src/App.jsx"] = `import React, {useState} from 'react';
// Levels 3–5: replace this scaffold with your five accessible feature components.
export default function App(){
 const [active,setActive]=useState('Announcements');
 return <main className="container py-4"><h1>Camp Hub</h1><p>The expedition's shared application.</p>
  <nav aria-label="Features">{['Announcements','Requests','Resources','Events','Notes'].map(name=><button key={name} className="btn btn-outline-success me-2 mb-2" onClick={()=>setActive(name)}>{name}</button>)}</nav>
  <section aria-live="polite"><h2>{active}</h2><p>Build this feature with your crew. Begin with its semantic HTML and responsive Bootstrap layout.</p></section>
 </main>;
}
`;
  files["src/styles.css"] =
    "/* Your camp identity: readable contrast, visible focus, responsive spacing. */\nbody { background:#f5f6f0;color:#183b2b; }\nbutton:focus-visible { outline:3px solid #2a674a;outline-offset:3px; }\n";
  files["vite.config.js"] =
    "import {defineConfig} from 'vite';\nexport default defineConfig({server:{proxy:{'/api':'http://127.0.0.1:3001'}}});\n";
  files["server/app.js"] = `import express from 'express';
export function createApp(){
 const app=express();
 app.use(express.json({limit:'32kb'}));
 app.get('/api/health',(req,res)=>res.json({ok:true}));
 // Level 6: implement feature routes with validation; Level 7: connect MongoDB.
 // Level 8: authenticate requests and enforce ownership on every database operation.
 app.use((req,res)=>res.status(404).json({error:'Route not found'}));
 app.use((error,req,res,next)=>{res.status(error.status||500).json({error:'Request failed'});});
 return app;
}
`;
  files["server/index.js"] =
    "import {createApp} from './app.js';\ntry{process.loadEnvFile?.();}catch(error){if(error.code!=='ENOENT')throw error;}\nconst port=Number(process.env.PORT||3001);\ncreateApp().listen(port,'0.0.0.0',()=>console.log('Camp API listening on '+port));\n";
  files["server/database.js"] = `import {MongoClient} from 'mongodb';
let client;
export async function database(){
 if(!process.env.MONGODB_URI)throw new Error('Set MONGODB_URI in your private environment');
 if(!client){client=new MongoClient(process.env.MONGODB_URI);try{await client.connect();}catch(error){client=undefined;throw error;}}
 return client.db(process.env.MONGODB_DB||'camp_hub');
}
`;
  files["tests/ledger.test.js"] = `import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.js';
test('API health endpoint is reachable',async()=>{
 const server=createApp().listen(0,'127.0.0.1');
 try{await new Promise(resolve=>server.once('listening',resolve));const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/health');assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});}finally{await new Promise(resolve=>server.close(resolve));}
});
// Add your own feature, validation, persistence and ownership tests as you learn.
`;
  files[".env.example"] =
    "PORT=3001\nMONGODB_URI=YOUR_PRIVATE_CONNECTION_URI\nMONGODB_DB=camp_hub\nSESSION_SECRET=GENERATE_A_PRIVATE_RANDOM_SECRET\n";
  files[".gitignore"] = "node_modules/\ndist/\n.env\n.env.local\n";
  files["README.md"] =
    "# Camp Hub · Full-stack expedition\n\nUse Node.js 22.15 or later. Run npm install, npm run api in one terminal and npm run dev in another. npm test runs the starter health check; expand the tests for your feature. npm run build builds the frontend.\n\nLearn HTML/CSS, Bootstrap, JavaScript, React, Node.js, Express and MongoDB in order. Each of five team features must eventually work across the UI, API, database, tests and deployment. The starter does not complete your missions.\n\nFor MongoDB, download your project and create a private .env locally based on .env.example. Never upload or commit credentials. The browser Node runtime can run Express and previews; use a local environment for database networking if the browser runtime cannot reach your database. Document deployment environment variable names and configure their values privately on your host.\n\nRecord real test output, repository and deployment evidence in the learning journey. Passing the starter health test alone does not qualify a feature or certificate.\n";
  return files;
}
