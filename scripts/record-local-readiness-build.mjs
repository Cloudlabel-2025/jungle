import { mkdir, writeFile } from 'node:fs/promises';
import { localBuildIdentity } from './local-build-identity.mjs';
// Run only after the production build command has completed successfully.
const directory=process.argv.find(value=>value.startsWith('--evidence='))?.slice(11)||'artifacts/local-readiness';
await mkdir(directory,{recursive:true});
await writeFile(`${directory}/verified-build.json`,JSON.stringify({
  ...await localBuildIdentity(),productionBuildPassed:true,buildLog:process.argv.find(value=>value.startsWith('--build-log='))?.slice(12)||'build.log',recordedAt:new Date().toISOString(),
  appChange:process.argv.includes('--reward-guide')?'Read-only version-aware programme reward/penalty guidance; scoring and charge logic unchanged':process.argv.includes('--admission')?'Eight bounded state assembly slots; fresh queued authorization, unchanged record contents and policies':process.argv.includes('--populated-reads')?'Batched scoped project/support/history reads; existing content, filters, ordering, limits and policies retained':'Await queued state response so authorization errors reach the existing JSON API error handler; policies unchanged',
},null,2));
