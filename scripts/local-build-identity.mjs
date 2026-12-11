import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
export async function localBuildIdentity() {
  const fingerprint=createHash('sha256');
  async function tree(directory) {
    for(const item of (await readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))) {
      const path=`${directory}/${item.name}`;
      if(item.isDirectory())await tree(path);else{fingerprint.update(path);fingerprint.update(await readFile(path));}
    }
  }
  for(const path of ['app','lib','components'])await tree(path);
  for(const path of ['package.json','package-lock.json','next.config.mjs']){fingerprint.update(path);fingerprint.update(await readFile(path));}
  return {buildId:(await readFile('.next/BUILD_ID','utf8')).trim(),appSourceSha256:fingerprint.digest('hex'),
    head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim()};
}
