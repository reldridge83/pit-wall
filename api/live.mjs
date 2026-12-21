/* Pit Wall v1.2 - private, demand-driven OpenF1 REST adapter.
   No dependency, no client-accessible provider credentials, and no public cache. */
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import Circuit from '../circuit.js';
const API='https://api.openf1.org';
const COOKIE='pitwall_live';
const MIN=60_000;
const config=()=>({username:process.env.OPENF1_USERNAME||'',password:process.env.OPENF1_PASSWORD||'',key:process.env.PITWALL_ACCESS_KEY||''});
const configured=c=>Boolean(c.username&&c.password&&c.key.length>=16);
const clock=x=>typeof x==='string'?Date.parse(x):NaN;
const num=x=>typeof x==='number'&&Number.isFinite(x);
const stamp=()=>new Date().toISOString();
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','Vercel-CDN-Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
function reply(body,status=200,more={}){return new Response(JSON.stringify(body),{status,headers:{...headers,...more}})}
class FeedError extends Error{constructor(message,status=503,retryAfter=60){super(message);this.status=status;this.retryAfter=retryAfter}}
function eq(a,b){return timingSafeEqual(createHash('sha256').update(String(a)).digest(),createHash('sha256').update(String(b)).digest())}
function sign(key,expiry){return createHmac('sha256',key).update('pitwall-display:'+expiry).digest('base64url')}
function cookieValue(key,now=Date.now()){let expires=Math.floor(now/1000)+30*24*3600;return expires+'.'+sign(key,expires)}
function unlocked(req,c,now=Date.now()){
 if(!configured(c))return false;
 const match=(req.headers.get('cookie')||'').match(/(?:^|;\s*)pitwall_live=([0-9]+)\.([A-Za-z0-9_-]+)(?:;|$)/);
 return !!(match&&Number(match[1])>Math.floor(now/1000)&&eq(match[2],sign(c.key,match[1])));
}
function cookie(value,maxAge){return COOKIE+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+maxAge}
let token=null,tokenUntil=0,tokenPending=null,gate=Promise.resolve(),lastStart=0,requests=[],cooldownUntil=0;
const cache=new Map(),pending=new Map();
let framePending=null,frameCache=null,frameAt=0;
let unlockFailures=[];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function reserve(){
 const wait=gate.then(async()=>{
  const now=Date.now();if(cooldownUntil>now)throw new FeedError('OpenF1 rate limit; waiting before retry.',429,Math.ceil((cooldownUntil-now)/1000));
  requests=requests.filter(t=>now-t<MIN);
  if(requests.length>=48)throw new FeedError('Local request budget reached; waiting before retry.',429,Math.ceil((MIN-(now-requests[0]))/1000));
  const delay=Math.max(0,280-(now-lastStart));if(delay)await pause(delay);
  lastStart=Date.now();requests.push(lastStart);
 });
 gate=wait.catch(()=>{});return wait;
}
async function outbound(url,opts={}){
 await reserve();let res;
 try{res=await fetch(url,{...opts,signal:AbortSignal.timeout(10000)})}catch{throw new FeedError('OpenF1 connection timed out or is unavailable.')}
 if(res.status===429){const raw=res.headers.get('retry-after'),seconds=Number(raw),parsed=Date.parse(raw||'');const wait=raw&&Number.isFinite(seconds)&&seconds>0?seconds:Number.isFinite(parsed)?Math.max(1,Math.ceil((parsed-Date.now())/1000)):60;cooldownUntil=Date.now()+Math.max(15,wait)*1000;throw new FeedError('OpenF1 rate limit; waiting before retry.',429,Math.max(15,wait))}
 return res;
}
async function getToken(c){
 if(token&&Date.now()<tokenUntil)return token;
 if(tokenPending)return tokenPending;
 tokenPending=(async()=>{
  const response=await outbound(API+'/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:c.username,password:c.password})});
  if(!response.ok)throw new FeedError(response.status===400||response.status===401||response.status===403?'OpenF1 rejected the account credentials or access. Check your subscription and Vercel environment variables.':'OpenF1 authentication is unavailable.',response.status===400||response.status===401||response.status===403?502:503,60);
  const value=await response.json();if(!value.access_token)throw new FeedError('OpenF1 did not return an access token.');
  token=String(value.access_token);tokenUntil=Date.now()+Math.max(30,(Number(value.expires_in)||3600)-90)*1000;return token;
 })();
 try{return await tokenPending}finally{tokenPending=null}
}
async function apiGet(endpoint,params,c,auth=true,retry=true){
 let h={accept:'application/json'};if(auth)h.Authorization='Bearer '+await getToken(c);
 const url=new URL(API+'/v1/'+endpoint);
 for(const [k,v] of Object.entries(params))url.searchParams.append(k,String(v));
 const r=await outbound(url,{headers:h});
 if(r.status===401&&auth&&retry){token=null;tokenUntil=0;return apiGet(endpoint,params,c,true,false)}
 if(r.status===404&&['drivers','position','intervals','laps','stints','pit','weather','race_control','location'].includes(endpoint))return [];
 if(!r.ok)throw new FeedError(r.status===401||r.status===403?'OpenF1 has not authorised live data. Check your account subscription.':'OpenF1 '+endpoint+' returned HTTP '+r.status+'.',r.status===401||r.status===403?502:503,60)
 const j=await r.json();if(!Array.isArray(j))throw new FeedError('Unexpected response from OpenF1 '+endpoint+'.');return j;
}
async function cached(key,ttl,fn){
 const now=Date.now(),v=cache.get(key);if(v&&now-v.at<ttl)return v.value;
 if(pending.has(key))return pending.get(key);
 const p=Promise.resolve().then(fn).then(value=>{cache.set(key,{value,at:Date.now()});if(cache.size>100){const first=cache.keys().next().value;cache.delete(first)}return value}).finally(()=>pending.delete(key));
 pending.set(key,p);return p;
}
export function sessionInfo(s){if(!s)return null;return {id:s.session_key,name:s.session_name||s.session_type||'Session',type:s.session_type||s.session_name||'',country:s.country_name||'',circuit:s.circuit_short_name||s.location||'',start:s.date_start,end:s.date_end,year:s.year||new Date(s.date_start).getUTCFullYear()}}
const validSession=s=>s&&!s.is_cancelled&&Number.isFinite(clock(s.date_start))&&Number.isFinite(clock(s.date_end))&&s.session_key!=null;
export function selectSession(sessions,now=Date.now()){
 const a=sessions.filter(validSession).sort((x,y)=>clock(x.date_start)-clock(y.date_start));
 const started=a.filter(x=>clock(x.date_start)<=now&&clock(x.date_end)+90*MIN>=now).at(-1);
 const imminent=a.find(x=>clock(x.date_start)>now&&clock(x.date_start)-now<=10*MIN);
 const candidate=started||imminent||null;
 const next=a.find(x=>clock(x.date_start)>now&&x.session_key!==candidate?.session_key)||(!candidate?a.find(x=>clock(x.date_start)>now):null);
 return {candidate,next};
}
const chronological=(a,key='date')=>[...(a||[])].filter(x=>Number.isFinite(clock(x[key]))).sort((x,y)=>clock(x[key])-clock(y[key]));
const latestByDriver=(a,key='date')=>new Map(chronological(a,key).map(x=>[Number(x.driver_number),x]));
const elapsed=(iso,start)=>Math.max(0,Math.round((clock(iso)-start)/1000));
export function sessionStatus(session,control,now=Date.now()){
 const start=clock(session.start),scheduledEnd=clock(session.end),type=String(session.name+' '+session.type).toLowerCase(),qual=type.includes('qualifying')||type.includes('shootout');
 const all=chronological(control).filter(x=>clock(x.date)<=now);let flag='UNKNOWN',started=false,aborted=false,finishedAt=null,phase=null,phaseStart=null,phaseFinished=false;const yellowSectors=new Set();
 for(const e of all){
  const msg=String(e.message||'').toUpperCase(),cat=String(e.category||''),scope=String(e.scope||''),f=String(e.flag||'').toUpperCase(),p=Number(e.qualifying_phase);
  if(qual&&[1,2,3].includes(p)&&p!==phase){phase=p;phaseStart=null;phaseFinished=false}
  if(cat==='SessionStatus'){
   if(/SESSION (?:STARTED|RESUMED|ABORTED|SUSPENDED|FINISHED|ENDED)/.test(msg))yellowSectors.clear();
   if(msg.includes('SESSION STARTED')||msg.includes('SESSION RESUMED')){started=true;aborted=false;finishedAt=null;phaseFinished=false;if(qual&&phase&&!phaseStart)phaseStart=clock(e.date);if(flag==='RED'||flag==='CHEQUERED')flag='GREEN'}
   if(msg.includes('SESSION ABORTED')||msg.includes('SESSION SUSPENDED')){aborted=true;flag='RED'}
   if(msg.includes('SESSION FINISHED')||msg.includes('SESSION ENDED')){
    const complete=!qual||phase===3||(!phase&&now>=scheduledEnd);
    if(complete){finishedAt=clock(e.date);flag='CHEQUERED'}
    else{phaseFinished=true;flag='CHEQUERED'}
   }
  }
  if(cat==='SafetyCar'&&msg.includes('DEPLOYED'))flag=msg.includes('VIRTUAL')||/\bVSC\b/.test(msg)?'VSC':'SC';
  if(cat==='Flag'&&scope==='Sector'){
   const sector=e.sector??msg.match(/TRACK SECTOR\s+(\d+)/)?.[1];
   if(sector!=null){if(f==='YELLOW'||f==='DOUBLE YELLOW')yellowSectors.add(String(sector));else if(f==='CLEAR'||f==='GREEN')yellowSectors.delete(String(sector))}
  }
  if(cat==='Flag'&&scope==='Track'){
   if(['RED','CHEQUERED','GREEN','CLEAR'].includes(f))yellowSectors.clear();
   if(f==='RED'){flag='RED';aborted=true}
   else if(f==='YELLOW'||f==='DOUBLE YELLOW'){if(!['SC','VSC','RED'].includes(flag))flag='YELLOW'}
   else if(f==='CHEQUERED'){flag='CHEQUERED'}
   else if(f==='GREEN'||f==='CLEAR'){if(!aborted)flag='GREEN'}
  }
 }
 return {flag,displayFlag:flag==='GREEN'&&yellowSectors.size?'YELLOW':flag,started,aborted,finishedAt,phase,phaseStart,phaseFinished,qual};
}
function bestLap(laps,phaseStart,now){
 return laps.filter(x=>num(x.lap_duration)&&x.lap_duration>0&&!x.is_pit_out_lap&&Number.isFinite(clock(x.date_start))&&clock(x.date_start)+x.lap_duration*1000<=now&&(!phaseStart||clock(x.date_start)>=phaseStart)).reduce((best,x)=>best===null||x.lap_duration<best?x.lap_duration:best,null);
}
function classifyKind(session){return /race|sprint/i.test(session.name+' '+session.type)&&!/qualifying|shootout/i.test(session.name+' '+session.type)?'race':'timed'}
export function buildFrame(session,sets,now=Date.now()){
 const {drivers=[],position=[],intervals=[],laps=[],stints=[],pit=[],weather=[],race_control=[]}=sets;
 const start=clock(session.start),status=sessionStatus(session,race_control,now),kind=classifyKind(session);
 const positions=latestByDriver(position),interval=latestByDriver(intervals),lapMap=new Map();
 for(const x of laps){const n=Number(x.driver_number);if(!lapMap.has(n))lapMap.set(n,[]);lapMap.get(n).push(x)}
 const raw=drivers.map(d=>{
  const n=Number(d.driver_number),ls=lapMap.get(n)||[],lap=ls.reduce((m,x)=>Math.max(m,Number(x.lap_number)||0),0),best=bestLap(ls,kind==='timed'&&status.qual?status.phaseStart:null,now);
  const p=positions.get(n),i=interval.get(n);const s=stints.filter(x=>Number(x.driver_number)===n&&Number(x.lap_start)<=Math.max(1,lap)).sort((a,b)=>Number(a.lap_start)-Number(b.lap_start)).at(-1);
  const color=/^[0-9a-f]{6}$/i.test(d.team_colour||'')?'#'+d.team_colour:'#a5a8ad';
  return {n,code:String(d.name_acronym||d.broadcast_name||n).slice(0,8),name:d.full_name||'',team:d.team_name||'',color,position:num(p?.position)&&p.position>0?p.position:null,lap:lap||null,best,gap:kind==='race'?(i?.gap_to_leader??null):null,interval:i?.interval??null,st:s?[Number(s.lap_start)||1,Number(s.lap_end)||null,s.compound||'',Number(s.tyre_age_at_start)||0]:null,pit:Array.isArray(sets.pit)?pit.filter(x=>Number(x.driver_number)===n).length:null,status:null};
 });
 const ranked=raw.filter(x=>num(x.best)).sort((a,b)=>a.best-b.best),best=ranked[0]?.best??null;
 if(kind==='timed'){
  // A phase timing reconstruction; do not claim official qualifying classification.
  raw.sort((a,b)=>(a.best??Infinity)-(b.best??Infinity)||a.n-b.n);
  raw.forEach((x,i)=>{x.position=num(x.best)?i+1:null;x.gap=num(x.best)&&num(best)?Math.max(0,x.best-best):null});
 }else raw.sort((a,b)=>(a.position??Infinity)-(b.position??Infinity)||a.n-b.n);
 const weatherLast=chronological(weather).at(-1);
 const control=chronological(race_control).filter(x=>clock(x.date)<=now);
 const maxDate=Math.max(...[...position,...intervals,...weather,...race_control].map(x=>clock(x.date)).filter(Number.isFinite),...laps.map(x=>clock(x.date_start)).filter(Number.isFinite),0);
 let state='waiting';
 const evidence=status.started||status.aborted||raw.some(x=>num(x.best)||x.lap>0)||control.some(x=>clock(x.date)>=start&&String(x.message||'').includes('SAFETY CAR DEPLOYED'));
 if(status.finishedAt!==null)state=now-status.finishedAt>45_000?'ended':'finishing';
 else if(evidence&&now>=start-2*MIN)state='active';
 // Timed phases can end independently; phase 1/2 is not the end of qualifying.
 const trackFlag=state==='active'?status.flag:state==='finishing'||state==='ended'?'CHEQUERED':'UNKNOWN';
 return {state,session,kind,phase:status.phase,phaseFinished:status.phaseFinished,flag:trackFlag,displayFlag:state==='active'?status.displayFlag:trackFlag,lap:Math.max(0,...raw.map(x=>x.lap||0))||null,rows:raw,fastest:ranked[0]||null,timingBenchmark:kind==='timed'&&(!status.qual||status.phase&&status.phaseStart)?ranked[0]||null:null,
  elapsed:Math.max(0,Math.floor((now-start)/1000)),weather:weatherLast?[elapsed(weatherLast.date,start),weatherLast.air_temperature,weatherLast.track_temperature,weatherLast.rainfall,weatherLast.humidity]:null,
  events:control.slice(-12).map(x=>[elapsed(x.date,start),String(x.message||''),x.category||'',x.flag||null,x.lap_number??null]),
  controlEvents:control.filter(x=>{
   const msg=String(x.message||'').toUpperCase(),cat=x.category;
   if(cat==='Flag')return ['RED','CHEQUERED','BLACK','BLACK AND WHITE'].includes(x.flag)||/BLACK FLAG|WARNING/.test(msg);
   if(cat==='Drs'||/OVERTAKE (?:ENABLED|DISABLED)|TRACK SECTOR|GRIP CONDITIONS|PASS HOLDERS|PIT EXIT OPEN|ORDER FOR RESTART|AWNINGS MAY|PUSH CARS/.test(msg))return false;
   if(kind==='race'&&/TIME .*\b(?:DELETED|REINSTATED)\b/.test(msg))return false;
   return true;
  }).slice(-40).map(x=>[elapsed(x.date,start),String(x.message||''),x.category||'',x.flag||null,x.lap_number??null]),lastDataAt:maxDate>0?new Date(maxDate).toISOString():null,checkedAt:new Date(now).toISOString()};
}
async function calendar(c,now){
 const year=new Date(now).getUTCFullYear();
 let a=await cached('schedule:'+year,10*MIN,()=>apiGet('sessions',{year},c,false));
 if(!a.some(s=>validSession(s)&&clock(s.date_start)>now+10*MIN)){
  try{a=a.concat(await cached('schedule:'+(year+1),10*MIN,()=>apiGet('sessions',{year:year+1},c,false)))}catch(e){if(!a.length)throw e}
 }
 return a;
}
async function liveSnapshot(c){
 const now=Date.now(),schedule=await calendar(c,now);
 let {candidate,next}=selectSession(schedule,now);
 if(!candidate)return {state:'idle',session:null,next:sessionInfo(next),checkedAt:stamp(),pollAfter:60};
 const s=sessionInfo(candidate),key=s.id;
 const read=(ep,seconds,params={})=>cached('session:'+key+':'+ep,seconds*1000,()=>apiGet(ep,{session_key:key,...params},c,true));
 const control=await read('race_control',12);
 const status=sessionStatus(s,control,now);
 if(status.finishedAt&&now-status.finishedAt>45_000){
  // A recently finished candidate should not hide an imminent next session.
  const upcoming=schedule.filter(validSession).filter(x=>clock(x.date_start)>now&&x.session_key!==key).sort((a,b)=>clock(a.date_start)-clock(b.date_start))[0];
  if(upcoming&&clock(upcoming.date_start)-now<=10*MIN){candidate=upcoming;next=schedule.filter(validSession).filter(x=>clock(x.date_start)>clock(upcoming.date_start)).sort((a,b)=>clock(a.date_start)-clock(b.date_start))[0];return await fetchSession(candidate,next,c,now)}
  return {state:'idle',session:s,next:sessionInfo(upcoming||next),checkedAt:stamp(),pollAfter:60};
 }
 return fetchSession(candidate,next,c,now,control)
}
// Same-session geometry, cached after a verified closed lap. Failures are
// optional: normal timing never fails just because location is missing.
const circuitTraces=new Map(),traceRetries=new Map();
async function liveCircuit(s,laps,c,now){
 const key=s.id;
 try{
  let trace=circuitTraces.get(key);
  if(!trace&&now>=(traceRetries.get(key)||0)){
   const candidates=(laps||[]).map(l=>({driver:Number(l.driver_number),lo:clock(l.date_start),duration:l.lap_duration,pit:l.is_pit_out_lap})).filter(l=>num(l.duration)&&l.duration>=45&&l.duration<=220&&!l.pit&&num(l.lo)&&l.lo+l.duration*1000<=now&&l.lo>=clock(s.start)).sort((a,b)=>a.duration-b.duration);
   if(candidates.length){
    // Try one reference lap per cooldown, and prefer a different lap if
    // the fastest trace was invalid. Never request unbounded telemetry.
    const state=traceRetries.get(key+':attempt')||0,lap=candidates[state%candidates.length];
    traceRetries.set(key,now+60000);traceRetries.set(key+':attempt',state+1);
    const hi=lap.lo+lap.duration*1000;
    const rows=await apiGet('location',{session_key:key,driver_number:lap.driver,'date>':new Date(lap.lo-500).toISOString(),'date<':new Date(hi+500).toISOString()},c,true);
    trace=Circuit.traceFromRecords(rows,lap.driver,lap.lo,hi);
    if(trace){circuitTraces.set(key,trace);if(circuitTraces.size>12){const old=circuitTraces.keys().next().value;circuitTraces.delete(old);traceRetries.delete(old);traceRetries.delete(old+':attempt')}}
   }
  }
  if(!trace)return {status:'AWAITING MAP LAP'};
  const rows=await cached('circuit:'+key+':points',12000,()=>apiGet('location',{session_key:key,'date>':new Date(now-20000).toISOString(),'date<':new Date(now).toISOString()},c,true));
  const points=Circuit.snapshot(Circuit.indexRecords(rows,0),now,20000);
  return {trace,points,status:'READY',sampledAt:new Date(now).toISOString()};
 }catch(e){return {trace:circuitTraces.get(key)||null,points:[],status:'POSITIONS UNAVAILABLE'}}
}
async function fetchSession(candidate,next,c,now,control){
 const s=sessionInfo(candidate),key=s.id,kind=classifyKind(s);
 const read=(ep,seconds,params={})=>cached('session:'+key+':'+ep,seconds*1000,()=>apiGet(ep,{session_key:key,...params},c,true));
 const race_control=control||await read('race_control',12);
 const status=sessionStatus(s,race_control,now);
 const before=now<clock(s.start);
 if(before&&!status.started&&!status.aborted)return {...buildFrame(s,{race_control},now),next:sessionInfo(next),pollAfter:15};
 const essential=await Promise.all([read('drivers',300),read('position',12),read('laps',25)]);
 const sets={drivers:essential[0],position:essential[1],laps:essential[2],race_control};
 const optional=[
 ['weather',55,{}],['stints',40,{}],['pit',40,{}]
 ];
 if(kind==='race')optional.push(['intervals',12,{'date>':new Date(now-120_000).toISOString()}]);
 const aux=await Promise.allSettled(optional.map(([ep,sec,params])=>read(ep,sec,params)));
 aux.forEach((r,i)=>{if(r.status==='fulfilled')sets[optional[i][0]]=r.value});
 // Flag partial feed explicitly instead of inventing values.
 const missing=optional.filter((_,i)=>aux[i].status==='rejected').map(x=>x[0]);
 const frame=buildFrame(s,sets,Date.now());
 const circuit=['active','finishing'].includes(frame.state)?await liveCircuit(s,essential[2],c,Date.now()):{status:'AWAITING MAP LAP'};
 return {...frame,circuit,next:sessionInfo(next),missing,pollAfter:frame.state==='ended'?60:15};
}
async function loadFrame(c){
 if(frameCache&&Date.now()-frameAt<12000)return frameCache;
 if(framePending)return framePending;
 framePending=liveSnapshot(c).then(f=>{frameCache=f;frameAt=Date.now();return f}).finally(()=>{framePending=null});
 return framePending;
}
function err(e){return reply({error:e instanceof FeedError?e.message:'Live timing temporarily unavailable.',retryAfter:e instanceof FeedError?e.retryAfter:60},e instanceof FeedError?e.status:503)}
export async function GET(req){
 const c=config(),op=new URL(req.url).searchParams.get('op')||'status';
 if(op==='status')return reply({configured:configured(c),unlocked:unlocked(req,c),provider:'OpenF1',pollSeconds:15});
 if(op==='frame')return reply({error:'Use POST for private timing snapshots.'},405,{'Allow':'POST'});
 return reply({error:'Unknown operation.'},404);
}
export async function POST(req){
 const c=config(),op=new URL(req.url).searchParams.get('op')||'';
 const origin=req.headers.get('origin');
 if(origin&&origin!==new URL(req.url).origin)return reply({error:'Cross-origin requests are not allowed.'},403);
 if(op==='lock')return reply({unlocked:false},200,{'Set-Cookie':cookie('',0)});
 if(!configured(c))return reply({error:'Live provider is not configured.'},503);
 if(op==='unlock'){
  unlockFailures=unlockFailures.filter(t=>Date.now()-t<MIN);
  if(unlockFailures.length>=10)return reply({error:'Too many incorrect attempts. Wait a minute.',retryAfter:60},429);
  let b;try{const txt=await req.text();if(txt.length>4096)return reply({error:'Request too large.'},413);b=JSON.parse(txt)}catch{return reply({error:'Enter your private display access key.'},400)}
  if(typeof b?.accessKey!=='string'||b.accessKey.length>256||!eq(b.accessKey,c.key)){unlockFailures.push(Date.now());return reply({error:'Incorrect display access key.'},401)}
  return reply({unlocked:true},200,{'Set-Cookie':cookie(cookieValue(c.key),30*24*3600)});
 }
 if(!unlocked(req,c))return reply({error:'Unlock this display first.'},401);
 if(op==='frame'){try{return reply(await loadFrame(c))}catch(e){return err(e)}}
 if(op==='test'){
  try{await getToken(c);const r=await apiGet('sessions',{session_key:9947},c,true);if(!r.length)throw new FeedError('Historic verification session was unavailable.');return reply({ok:true,message:'OpenF1 authentication and an authenticated historical request succeeded. Live entitlement still needs testing during an actual session.'})}catch(e){return err(e)}
 }
 return reply({error:'Unknown operation.'},404)
}
