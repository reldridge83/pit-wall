/* Public historical OpenF1 data. No live credentials or tokens. */
(function(root){
'use strict';
const endpoints=['drivers','session_result','race_control','laps','position','intervals','stints','pit','weather'];
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const ms=x=>typeof x==='string'?Date.parse(x):NaN;
const round=x=>Math.round(x*1000)/1000;
const makeDriver=x=>({n:x.driver_number,code:x.name_acronym||'#'+x.driver_number,name:x.full_name||'Driver '+x.driver_number,team:x.team_name||'',color:/^[0-9a-f]{6}$/i.test(x.team_colour||'')?'#'+x.team_colour:'#A5A8AD'});
function normalize(meta,raw){
 for(const e of endpoints)if(!Array.isArray(raw[e]))throw Error('Invalid '+e+' records.');
 const control=raw.race_control.slice().sort((a,b)=>ms(a.date)-ms(b.date));
 const starts=control.filter(x=>x.message==='SESSION STARTED'&&Number.isFinite(ms(x.date)));
 const finishes=control.filter(x=>x.message==='SESSION FINISHED'&&Number.isFinite(ms(x.date)));
 if(!raw.drivers.length||!raw.session_result.length||!raw.laps.length||!raw.position.length||!starts.length||!finishes.length)throw Error('OpenF1 has no complete recorded race for this session.');
 const start=ms(starts[0].date),finish=ms(finishes.at(-1).date),t=x=>round((ms(x)-start)/1000);
 const gather=(rows,fn)=>{const out={};for(const x of rows){const val=fn(x);if(val&&finite(val[0]))(out[x.driver_number]??=[]).push(val)}for(const values of Object.values(out))values.sort((a,b)=>a[0]-b[0]);return out};
 const statuses=[];
 for(const x of control){let f;const message=x.message||'',at=t(x.date);if(!finite(at))continue;
  if(x.category==='SafetyCar'){if(/VIRTUAL SAFETY CAR|\bVSC\b/i.test(message))f='VSC';else if(/SAFETY CAR/i.test(message))f='SC'}
  else if(x.category==='Flag'&&x.scope==='Track')f={GREEN:'GREEN',CLEAR:'GREEN',RED:'RED',YELLOW:'YELLOW','DOUBLE YELLOW':'YELLOW',CHEQUERED:'CHEQUERED'}[x.flag];
  if(f)statuses.push([at,f]);
 }
 const driverMap=new Map(raw.drivers.filter(x=>x.driver_number!=null).map(x=>[x.driver_number,makeDriver(x)]));
 for(const x of raw.session_result)if(!driverMap.has(x.driver_number))driverMap.set(x.driver_number,makeDriver(x));
 const results=raw.session_result.map(x=>Object.fromEntries(['driver_number','position','number_of_laps','duration','gap_to_leader','dnf','dns','dsq','points'].map(k=>[k,x[k]??null])));
 const laps=gather(raw.laps,x=>x.date_start?[t(x.date_start),x.lap_number,x.lap_duration??null,x.duration_sector_1??null,x.duration_sector_2??null,x.duration_sector_3??null,!!x.is_pit_out_lap]:null);
 const totalLaps=Math.max(0,...results.map(x=>x.number_of_laps||0));
 const lastLap=Math.max(0,...Object.values(laps).flatMap(l=>l.map(x=>finite(x[2])?x[0]+x[2]:0)));
 const end=Math.round((finish-start)/1000),duration=Math.round(Math.max(end,lastLap));
 if(!totalLaps||!finite(duration)||duration<=0)throw Error('Missing race duration or classification.');
 // Keep every driver's position/interval changes; no invented data or final-result leakage during playback.
 return {type:'race',sessionKey:meta.id,meta,officialStart:meta.date,start:new Date(start).toISOString(),duration,finish:end,totalLaps,drivers:[...driverMap.values()],results,laps,status:statuses,phases:[],events:control.filter(x=>finite(t(x.date))&&t(x.date)>=0).map(x=>[t(x.date),x.message,x.category,x.flag??null,x.lap_number??null]),weather:raw.weather.map(x=>[t(x.date),x.air_temperature??null,x.track_temperature??null,x.rainfall??null,x.humidity??null]).filter(x=>finite(x[0])).sort((a,b)=>a[0]-b[0]),positions:gather(raw.position,x=>[t(x.date),x.position]),intervals:gather(raw.intervals,x=>[t(x.date),x.gap_to_leader??null,x.interval??null]),stints:gather(raw.stints,x=>[x.lap_start,x.lap_end,x.compound??null,x.tyre_age_at_start??null]),pits:gather(raw.pit,x=>[t(x.date),x.lap_number,x.stop_duration??null]),missing:['intervals','stints','weather'].filter(k=>!raw[k].length)};
}
const memory=new Map();let dbPromise;const starts=[];let nextStart=0;
function db(){if(!root.indexedDB)return Promise.resolve(null);if(!dbPromise)dbPromise=new Promise(resolve=>{try{const req=root.indexedDB.open('pit-wall-historical-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('races');req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);req.onblocked=()=>resolve(null)}catch{resolve(null)}});return dbPromise}
async function stored(id,value){const database=await db();if(!database)return null;return new Promise(resolve=>{try{const tx=database.transaction('races',value?'readwrite':'readonly');const store=tx.objectStore('races'),req=value?store.put(value,String(id)):store.get(String(id));let result=null;req.onsuccess=()=>{result=value?true:req.result||null};tx.oncomplete=()=>resolve(result);tx.onabort=tx.onerror=()=>resolve(null)}catch{resolve(null)}})}
const abort=signal=>{if(signal?.aborted)throw new Error('Race download cancelled.');};
async function permit(signal,progress){
 // No more than three starts per second, 28 per rolling minute in this tab. Two workers share this queue.
 while(true){abort(signal);let now=Date.now();while(starts.length&&now-starts[0]>=60000)starts.shift();let due=Math.max(nextStart,starts.length>=28?starts[0]+60050:0);if(due<=now){starts.push(now);nextStart=now+400;return}if(due-now>2000)progress?.('Waiting for OpenF1 rate limit…');await new Promise(resolve=>setTimeout(resolve,Math.min(500,due-now)))}
}
async function request(meta,endpoint,signal,progress){await permit(signal,progress);const response=await root.fetch('https://api.openf1.org/v1/'+endpoint+'?session_key='+encodeURIComponent(meta.id),{signal,credentials:'omit'});if(response.status===429)throw Error('OpenF1 rate limit reached. Wait a minute, then retry.');if(response.status===404&&['intervals','stints','pit','weather'].includes(endpoint))return [];if(!response.ok)throw Error('OpenF1 '+endpoint+' unavailable ('+response.status+'). Try again online.');const data=await response.json();if(!Array.isArray(data))throw Error('Invalid '+endpoint+' response.');return data}
function keep(id,d){memory.set(id,d);if(memory.size>4)memory.delete(memory.keys().next().value);return d}
async function load(meta,{signal,progress}={}){
 if(!meta||!Number.isInteger(meta.id))throw Error('Select an available historical race.');const id=meta.id;abort(signal);
 if(memory.has(id))return memory.get(id);
 if(meta.file){progress?.('Loading bundled replay…');const r=await root.fetch(meta.file,{signal});if(!r.ok)throw Error('Bundled race file unavailable ('+r.status+').');const d=await r.json();abort(signal);if(d.sessionKey!==id||!d.drivers?.length||!d.duration||meta.lapArchive&&(!d.lapArchive||d.lapRows?.length!==d.totalLaps+1||d.duration!==d.totalLaps+1))throw Error('Incorrect bundled replay file. Check the GitHub data folder.');return keep(id,{...d,meta})}
 const saved=await stored(id);abort(signal);if(saved?.sessionKey===id)return keep(id,{...saved,meta});
 progress?.('Downloading recorded timing from OpenF1…');
 const raw={};let completed=0,index=0,failed=false;async function worker(){while(index<endpoints.length&&!failed){abort(signal);const e=endpoints[index++];try{raw[e]=await request(meta,e,signal,progress);progress?.('Downloading '+(++completed)+' / '+endpoints.length+' timing datasets…')}catch(err){failed=true;throw err}}}
 await Promise.all([worker(),worker()]);abort(signal);progress?.('Preparing race replay…');const d=normalize(meta,raw);await stored(id,d);abort(signal);return keep(id,d);
}
// Location requests share the historical download budget, not a second
// independent rate limiter. Keep explicit bounded date windows.
async function location(id,params,signal){
 if(!Number.isInteger(id)||!params?.['date>']||!params?.['date<'])throw Error('Invalid location window');
 await permit(signal);const u=new URL('https://api.openf1.org/v1/location');
 u.searchParams.set('session_key',String(id));for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));
 const r=await root.fetch(u.toString(),{signal,credentials:'omit'});
 if(!r.ok)throw Error('OpenF1 location unavailable ('+r.status+').');
 const j=await r.json();if(!Array.isArray(j))throw Error('Invalid location data');return j;
}
async function publicRows(endpoint,params,signal){
 if(!['sessions','drivers','session_result','championship_drivers','championship_teams'].includes(endpoint))throw Error('Unsupported public endpoint');
 await permit(signal);
 const query=Object.entries(params).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
 const r=await root.fetch('https://api.openf1.org/v1/'+endpoint+'?'+query,{credentials:'omit',signal});
 if(!r.ok)throw Error('OpenF1 '+endpoint+' unavailable ('+r.status+')');
 const j=await r.json();if(!Array.isArray(j))throw Error('Invalid '+endpoint+' response');return j;
}
const api={normalize,load,endpoints,location,publicRows};root.PitWallArchive=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
