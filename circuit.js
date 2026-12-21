/* Genuine OpenF1 location data. Geometry and timestamps are session-specific.
   Shared by the browser and the private Node live adapter. */
(function(root){
'use strict';
const finite=Number.isFinite;
const good=(x,y)=>finite(x)&&finite(y)&&(x!==0||y!==0);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const bounds=points=>{
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const [x,y] of points){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
 return {x0,y0,x1,y1,w:x1-x0,h:y1-y0};
};
function traceFromRecords(records,driver,lo,hi){
 const ordered=(records||[]).filter(r=>Number(r.driver_number)===Number(driver)&&good(r.x,r.y)&&Date.parse(r.date)>=lo-500&&Date.parse(r.date)<=hi+500).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
 const xy=ordered.map(r=>[r.x,r.y]);
 if(xy.length<45)return null;
 const b=bounds(xy),diag=Math.hypot(b.w,b.h);
 if(!diag||dist(xy[0],xy.at(-1))>.12*diag)return null;
 if(xy.some((p,i)=>i>0&&dist(p,xy[i-1])>.16*diag))return null;
 const stride=Math.max(1,Math.floor(xy.length/220));
 return [...xy.filter((_,i)=>i%stride===0),xy.at(-1)];
}
function referenceLaps(d){
 const start=Date.parse(d.start),c=[];
 if(!finite(start))return c;
 for(const [n,laps] of Object.entries(d.laps||{}))for(const l of laps||[]){
  if(!finite(l[0])||!finite(l[2])||l[2]<45||l[2]>220||l[6]||l[0]<1||l[0]+l[2]>d.duration)continue;
  c.push({driver:Number(n),lo:start+l[0]*1000,hi:start+(l[0]+l[2])*1000,duration:l[2]});
 }
 return c.sort((a,b)=>a.duration-b.duration);
}
function indexRecords(records,start){
 const buckets=new Map();
 for(const r of records||[]){
  const n=Number(r.driver_number),t=Date.parse(r.date)-start;
  if(!Number.isInteger(n)||!finite(t)||!good(r.x,r.y))continue;
  const m=buckets.get(n)||new Map(),key=Math.floor(t/1000),old=m.get(key);
  if(!old||t>old[0])m.set(key,[t,r.x,r.y]);buckets.set(n,m);
 }
 return Object.fromEntries([...buckets].map(([n,m])=>[n,[...m.values()].sort((a,b)=>a[0]-b[0])]));
}
function latestAt(list,t){
 let a=0,b=list?.length||0;while(a<b){const i=(a+b)>>1;if(list[i][0]<=t)a=i+1;else b=i}
 return a?list[a-1]:null;
}
function snapshot(index,t,maxAge=3000){
 const points=[];for(const [n,list] of Object.entries(index||{})){const p=latestAt(list,t);if(p&&t-p[0]<=maxAge&&good(p[1],p[2]))points.push([Number(n),p[1],p[2]])}
 return points;
}
function validTrace(trace){return Array.isArray(trace)&&trace.length>=45&&trace.every(p=>Array.isArray(p)&&p.length===2&&p.every(finite))&&bounds(trace).w>0&&bounds(trace).h>0}
// Preserve aspect ratio and coordinate alignment, rotating by 90° if needed.
// Invert Y for screen coordinates. Car markers use exactly the same transform.
function projection(trace,box){
 if(!validTrace(trace))return null;
 const base=bounds(trace),rotate=base.h>base.w,transform=([x,y])=>rotate?[y,-x]:[x,y];
 const path=trace.map(transform),b=bounds(path),scale=Math.min((box.w-1)/b.w,(box.h-1)/b.h);
 const left=box.x+(box.w-1-b.w*scale)/2,top=box.y+(box.h-1-b.h*scale)/2;
 function project(p){const [x,y]=transform(p);return [Math.round(left+(x-b.x0)*scale),Math.round(top+(b.y1-y)*scale)]}
 return {project,path:trace.map(project)};
}
const states=new Map(),BUNDLED=new Set([9947,9943,11326,9636]),WINDOW=300000;
const iso=t=>new Date(t).toISOString();
function stateFor(d){
 let s=states.get(d.sessionKey);
 if(!s){s={trace:null,full:null,chunks:new Map(),busy:false,attempt:0,retryAt:0,status:'LOADING MAP',bundle:BUNDLED.has(d.sessionKey)};states.set(d.sessionKey,s);if(states.size>4)states.delete(states.keys().next().value)}
 return s;
}
async function prepare(d,s){
 if(s.busy||Date.now()<s.retryAt)return;
 s.busy=true;
 try{
  if(s.bundle){
   s.bundle=false;
   try{
    const r=await root.fetch('data/circuits/'+d.sessionKey+'.json');
    if(!r.ok)throw Error('Map file unavailable');
    const v=await r.json();
    if(v.sessionKey!==d.sessionKey||Date.parse(v.start)!==Date.parse(d.start)||!validTrace(v.trace)||!v.positions)throw Error('Incorrect circuit file');
    s.trace=v.trace;s.full=v.positions;s.status='READY';return;
   }catch{} // A missing optional bundle must not prevent online maps.
  }
  const c=referenceLaps(d);
  if(!c.length){s.status='NO REFERENCE LAP';s.retryAt=Infinity;return}
  for(let tries=0;tries<2&&s.attempt<c.length;tries++){
   const lap=c[s.attempt++];
   let rows;
   try{rows=await root.PitWallArchive.location(d.sessionKey,{'driver_number':lap.driver,'date>':iso(lap.lo-500),'date<':iso(lap.hi+500)});}
   catch(e){s.attempt--;throw e}
   const trace=traceFromRecords(rows,lap.driver,lap.lo,lap.hi);
   if(trace){s.trace=trace;s.status='READY';return}
  }
  s.status=s.attempt>=c.length?'NO VALID LAP':'MAP RETRY';s.retryAt=s.attempt>=c.length?Infinity:Date.now()+10000;
 }catch(e){s.status='MAP UNAVAILABLE';s.retryAt=Date.now()+60000}
 finally{s.busy=false}
}
async function loadChunk(d,s,k){
 if(s.busy||Date.now()<s.retryAt)return;
 s.busy=true;s.status='LOADING POSITIONS';
 const start=Date.parse(d.start),lo=Math.max(0,k*WINDOW-3000),hi=Math.min((d.duration+1)*1000,(k+1)*WINDOW+1000);
 try{
  const rows=await root.PitWallArchive.location(d.sessionKey,{'date>':iso(start+lo),'date<':iso(start+hi)});
  s.chunks.set(k,indexRecords(rows,start));while(s.chunks.size>5)s.chunks.delete(s.chunks.keys().next().value);s.status='READY';s.retryAt=0;
 }catch(e){s.status='POSITIONS UNAVAILABLE';s.retryAt=Date.now()+60000}
 finally{s.busy=false}
}
function replay(d,t){
 if(!d||!Number.isInteger(d.sessionKey)||!finite(Date.parse(d.start))||!finite(t))return {status:'MAP UNAVAILABLE'};
 const s=stateFor(d),now=Math.max(0,Math.min(d.duration,t))*1000;
 if(!s.trace){void prepare(d,s);return {status:s.status}}
 if(s.full)return {trace:s.trace,points:snapshot(s.full,now),status:'READY'};
 const k=Math.floor(now/WINDOW),chunk=s.chunks.get(k);
 if(!chunk){void loadChunk(d,s,k);return {trace:s.trace,points:[],status:s.status==='READY'?'LOADING POSITIONS':s.status}}
 // Prefetch only the adjacent window when the current one is nearly exhausted.
 if(now%WINDOW>WINDOW-90000&&!s.chunks.has(k+1)&&(k+1)*WINDOW<d.duration*1000)void loadChunk(d,s,k+1);
 return {trace:s.trace,points:snapshot(chunk,now),status:'READY'};
}
const api={traceFromRecords,referenceLaps,indexRecords,snapshot,validTrace,projection,replay};
root.PitWallCircuit=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
