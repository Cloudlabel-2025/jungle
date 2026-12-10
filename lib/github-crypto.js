import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
const fail=()=>{throw Object.assign(Error('GitHub connection could not be verified. Connect GitHub again.'),{status:400});};
function key(){if(!process.env.SESSION_SECRET||process.env.SESSION_SECRET.length<32)throw Object.assign(Error('Configure SESSION_SECRET before connecting GitHub.'),{status:503});return createHash('sha256').update('github-oauth-v1:'+process.env.SESSION_SECRET).digest();}
export const githubHash=value=>createHash('sha256').update(value).digest('hex');
export function sealGithub(value){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv),data=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]).toString('base64url');return {iv:iv.toString('base64url'),data,tag:cipher.getAuthTag().toString('base64url')};}
export function openGithub(value){try{const cipher=createDecipheriv('aes-256-gcm',key(),Buffer.from(value.iv,'base64url'));cipher.setAuthTag(Buffer.from(value.tag,'base64url'));return Buffer.concat([cipher.update(Buffer.from(value.data,'base64url')),cipher.final()]).toString('utf8');}catch{fail();}}
export function githubState(origin,now=Date.now()){
 const url=new URL(origin);if(url.origin!==origin||!['https:','http:'].includes(url.protocol))fail();
 const data=Buffer.from(JSON.stringify({nonce:randomBytes(32).toString('base64url'),origin,exp:now+600000})).toString('base64url');
 return data+'.'+createHmac('sha256',key()).update(data).digest('base64url');
}
export function readGithubState(value,now=Date.now()){
 try{if(typeof value!=='string'||value.length>2000)fail();const [data,sig,...rest]=value.split('.'),actual=Buffer.from(sig||'','base64url'),expected=createHmac('sha256',key()).update(data).digest();if(rest.length||actual.length!==expected.length||!timingSafeEqual(actual,expected))fail();const parsed=JSON.parse(Buffer.from(data,'base64url'));if(parsed.exp<=now||parsed.exp>now+600000||new URL(parsed.origin).origin!==parsed.origin)fail();return parsed;}catch{fail();}
}
