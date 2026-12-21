import {createHash,timingSafeEqual} from 'node:crypto';
import Shared from '../remote-shared.js';
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'}});
const hash=x=>createHash('sha256').update(x).digest();
const eq=(x,y)=>timingSafeEqual(hash(x),hash(y));
const now=()=>new Date().toISOString();
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const safeLabel=(x,n)=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,n):'';
function heartbeat(x,revision){
 if(!plain(x))return null;
 return {seenAt:now(),appliedRevision:Number.isSafeInteger(x.appliedRevision)?Math.max(0,Math.min(revision,x.appliedRevision)):0,mode:safeLabel(x.mode,25),page:safeLabel(x.page,40),display:x.display===true,brightness:Number.isInteger(x.brightness)?Math.max(0,Math.min(100,x.brightness)):null,roster:Shared.roster(x.roster)};
}
function publicState(s){return s?{revision:s.revision,settings:Shared.snapshot(s.settings),updatedAt:s.updatedAt,display:s.display||null}:null}
export function fileStore(path){
 let gate=Promise.resolve();
 const read=async()=>{try{return await readFile(path,'utf8')}catch(e){if(e.code==='ENOENT')return null;throw e}};
 return {get:read,cas(old,value){
  const p=gate.then(async()=>{if(await read()!==old)return false;await mkdir(dirname(path),{recursive:true,mode:0o700});const tmp=path+'.tmp';await writeFile(tmp,value,{mode:0o600});await rename(tmp,path);return true});
  gate=p.catch(()=>{});return p;
 }};
}
export function redisStore(url,token,namespace){
 const key='pitwall:remote:v1:'+createHash('sha256').update(namespace).digest('hex').slice(0,24);
 const command=async args=>{
  const res=await fetch(url.replace(/\/$/,''),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(8000),cache:'no-store'});
  if(!res.ok)throw Error('Storage request failed');
  const result=await res.json();if(result.error)throw Error('Storage request failed');return result.result;
 };
 // CAS is atomic even when Vercel executes requests in different instances.
 const lua="local v=redis.call('GET',KEYS[1]); if ((not v and ARGV[1]=='0') or (v and ARGV[1]=='1' and v==ARGV[2])) then redis.call('SET',KEYS[1],ARGV[3]); return 1 else return 0 end";
 return {get:()=>command(['GET',key]),cas:async(old,value)=>Number(await command(['EVAL',lua,1,key,old===null?'0':'1',old??'',value]))===1};
}
export function createRemoteHandler({key,store,local=false}){
 const configured=typeof key==='string'&&key.length>=24&&key.length<=256&&!!store;
 let failures=[];
 return async req=>{
  const origin=req.headers.get('origin'),op=new URL(req.url).searchParams.get('op')||'status';
  if(origin&&origin!==new URL(req.url).origin)return reply({error:'Cross-origin requests are not allowed.'},403);
  if(req.method==='GET'&&op==='status'||req.method==='POST'&&op==='status')return reply({configured,local,pollSeconds:local?4:12});
  if(req.method!=='POST')return reply({error:'Use POST.'},405);
  if(!configured)return reply({error:'Phone remote is not configured. Use the included local server or configure secure shared storage on Vercel.'},503);
  const auth=req.headers.get('authorization')||'';
  if(auth.length>280||!auth.startsWith('Bearer ')||!eq(auth.slice(7),key)){
   failures=failures.filter(x=>Date.now()-x<60000);
   if(failures.length>=10)return reply({error:'Too many incorrect keys. Wait one minute.'},429);
   failures.push(Date.now());return reply({error:'Incorrect pairing key.'},401);
  }
  let body;try{const raw=await req.text();if(raw.length>24000)return reply({error:'Request too large.'},413);body=JSON.parse(raw||'{}');if(!plain(body))throw Error()}catch{return reply({error:'Invalid request.'},400)}
  if(!['read','link','sync','patch'].includes(op))return reply({error:'Unknown operation.'},404);
  try{
   for(let tries=0;tries<6;tries++){
    const old=await store.get(),state=old===null?null:JSON.parse(old);
    if(op==='read')return reply({state:publicState(state),pollSeconds:local?4:12});
    if(!state&&op!=='link')return reply({error:'Link the display first using its Settings → Phone remote section.'},409);
    let s=state?{...state,settings:Shared.snapshot(state.settings)}:{revision:1,settings:null,updatedAt:now(),display:null};
    if(op==='link'&&!state){
     try{const p=Shared.patch(body.settings);if(Shared.keys.some(k=>k!=='timingAlerts'&&!Object.hasOwn(p,k)))throw Error('Incomplete settings.');s.settings=Shared.check(Shared.snapshot(p))}catch(e){return reply({error:e.message},400)}
    }
    if(op==='patch'||op==='sync'){
     if(op==='patch'&&body.expectedRevision!==s.revision)return reply({error:'Settings changed on another device. Review and save again.',state:publicState(s)},409);
     let p;try{p=Shared.patch(body.patch||{});const merged=Shared.check({...s.settings,...p,...(p.rotationSeconds?{rotationSeconds:{...s.settings.rotationSeconds,...p.rotationSeconds}}:{})});if(Object.keys(Shared.diff(s.settings,merged)).length){s={...s,settings:merged,revision:s.revision+1,updatedAt:now()}}}catch(e){return reply({error:e.message},400)}
    }
    if(op==='sync'||op==='link')s={...s,display:heartbeat(body.display,s.revision)||s.display};
    if(await store.cas(old,JSON.stringify(s)))return reply({state:publicState(s),pollSeconds:local?4:12});
   }
   return reply({error:'Display is busy. Try again shortly.'},409);
  }catch{return reply({error:'Shared settings storage is unavailable. Local display settings are unchanged.'},503)}
 };
}
