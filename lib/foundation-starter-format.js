import {foundationFiles,foundationReference} from './academy-foundation-project.js';
import {formatCode} from './code-format.js';
const cache=new Map();
export async function formattedFoundationStarter(work){
 if(work.projectFiles)return work.projectFiles;
 const files=foundationFiles(work),path=foundationReference(work).task?.file;
 if(!path||typeof files[path]!=='string')return files;
 const key=path+'\n'+files[path];
 try{
  if(!cache.has(key)){if(cache.size>=256)cache.delete(cache.keys().next().value);cache.set(key,await formatCode(path,files[path]));}
  return {...files,[path]:cache.get(key)};
 }catch{return files;} // Syntax faults stay intact; formatting must never repair a task.
}
