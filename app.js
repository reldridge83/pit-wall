const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const last=(a,t)=>{let l=0,r=a?.length??0;while(l<r){const m=(l+r)>>1;if(a[m][0]<=t)l=m+1;else r=m}return l?a[l-1]:null};
const time=s=>{s=Math.max(0,Math.floor(s));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':')};
const lapTime=s=>finite(s)?Math.floor(s/60)+':'+(s%60).toFixed(3).padStart(6,'0'):'—';
const gap=v=>typeof v==='string'?v:finite(v)?(v===0?'0.000':'+'+Math.abs(v).toFixed(3)):'—';
const actualDate=x=>new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}).format(new Date(x));
const rotationDefaults=Object.freeze({leaderboard:20,team:10,strategy:8,weather:5,control:10,map:15,countdown:15,weekend:20,drivers:15,teams:15,favourites:15,podium:10,results:15,clock:15});
const rotationOptions=[0,5,8,10,15,20,30,45,60];
const defaults={rows:'10',team:'McLaren',brightness:100,delay:0,keepAwake:false,autoScroll:false,display:false,displayStyle:'led',displayRows:'5',displayAuto:true,rotationSeconds:rotationDefaults,raceAlerts:true,timingAlerts:true,nightDimming:true,nightStart:'22:00',nightEnd:'07:00',nightBrightness:35,nightSleep:false,lastMode:'race',raceId:9947,followMode:'favourite',followTeam:'',followDrivers:[]};
let settings={...defaults};try{settings={...settings,...JSON.parse(localStorage.getItem('pitwall-v1-settings')||'{}')}}catch{}
if(settings.rows==='20')settings.rows='30';
let ledAlert=null,ledAlertQuietUntil=0,ledControlClock={key:"",start:0};
let displayPage='leaderboard',displayRotated=Date.now(),alertExpires=0,alertPriority=0,lastPositionAlert=0;
let mode='race',seasonPage='drivers',data={},run={race:{t:0,playing:false,speed:20},qual:{t:0,playing:false,speed:20}},wakeLock=null,loading=0,seasonRotated=Date.now();
const speedList=[1,2,5,10,20,30,60];
const compounds={SOFT:['S','#ff5e65'],MEDIUM:['M','#ffd252'],HARD:['H','#f4f5f7'],INTERMEDIATE:['I','#54e2a1'],WET:['W','#58aaff']};
const teamColor=t=>/^#[0-9a-f]{6}$/i.test(t)?t:'#a5a8ad';
const tire=(s,lap)=>{if(!s)return '<span class="muted">—</span>';const [letter,color]=compounds[s[2]]||['?','#a5a8ad'];return '<span class="tyre" style="--tyre:'+color+'">'+letter+'</span><span class="tyre-age" title="Tyre age (laps)">'+(Math.max(0,lap-s[0]+1)+(s[3]||0))+'</span>'};
const teamLine=d=>'<span class="team-line" style="--team:'+teamColor(d.color)+'"></span>';
const driverCell=d=>'<div class="driver">'+teamLine(d)+'<span class="code" style="--team:'+teamColor(d.color)+'">'+esc(d.code)+'</span><span class="team-name">'+esc(d.team)+'</span></div>';
const fmtFlag={GREEN:['GREEN FLAG','green'],YELLOW:['YELLOW FLAG','yellow'],RED:['RED FLAG','red'],SC:['SAFETY CAR','sc'],VSC:['VIRTUAL SC','sc'],CHEQUERED:['CHEQUERED','chequered']};
/* Persistent whole-track status theme. Sector-only yellow messages remain separate alerts. */
function trackAppearance(status,finished=false){return finished?'neutral':status==='RED'?'red':['SC','VSC','YELLOW'].includes(status)?'amber':'neutral'}
function setTrackAppearance(status,finished=false){const next=trackAppearance(status,finished);if(document.body.dataset.trackState!==next)document.body.dataset.trackState=next}

const isFav=d=>settings.team!=='none'&&d.team===settings.team;
const originalRace={id:9947,year:2025,title:'British Grand Prix',circuit:'Silverstone',country:'United Kingdom',date:'2025-07-06T14:00:00Z',group:'Selected classics',file:'data/race.json'};
/* Built-in race catalogue generated from data/archive.json. It must not require a separate HTTP request. */
const bundledRaceCatalog=[{"id":11234,"year":2026,"title":"Australian Grand Prix","circuit":"Melbourne","country":"Australia","date":"2026-03-08T04:00:00+00:00","group":"2026 season"},{"id":11245,"year":2026,"title":"Chinese Grand Prix","circuit":"Shanghai","country":"China","date":"2026-03-15T07:00:00+00:00","group":"2026 season"},{"id":11253,"year":2026,"title":"Japanese Grand Prix","circuit":"Suzuka","country":"Japan","date":"2026-03-29T05:00:00+00:00","group":"2026 season"},{"id":11280,"year":2026,"title":"Miami Grand Prix","circuit":"Miami","country":"United States","date":"2026-05-03T17:00:00+00:00","group":"2026 season"},{"id":11291,"year":2026,"title":"Canadian Grand Prix","circuit":"Montreal","country":"Canada","date":"2026-05-24T20:00:00+00:00","group":"2026 season"},{"id":11299,"year":2026,"title":"Monaco Grand Prix","circuit":"Monte Carlo","country":"Monaco","date":"2026-06-07T13:00:00+00:00","group":"2026 season"},{"id":11307,"year":2026,"title":"Barcelona Grand Prix","circuit":"Catalunya","country":"Spain","date":"2026-06-14T13:00:00+00:00","group":"2026 season"},{"id":11315,"year":2026,"title":"Austrian Grand Prix","circuit":"Spielberg","country":"Austria","date":"2026-06-28T13:00:00+00:00","group":"2026 season"},{"id":11326,"year":2026,"title":"British Grand Prix","circuit":"Silverstone","country":"United Kingdom","date":"2026-07-05T14:00:00+00:00","group":"2026 season","file":"data/replays/11326.json"},{"id":11334,"year":2026,"title":"Belgian Grand Prix","circuit":"Spa-Francorchamps","country":"Belgium","date":"2026-07-19T13:00:00+00:00","group":"2026 season"},{"id":11342,"year":2026,"title":"Hungarian Grand Prix","circuit":"Hungaroring","country":"Hungary","date":"2026-07-26T13:00:00+00:00","group":"2026 season"},{"id":11353,"year":2026,"title":"Dutch Grand Prix","circuit":"Zandvoort","country":"Netherlands","date":"2026-08-23T13:00:00+00:00","group":"2026 season"},{"id":11361,"year":2026,"title":"Italian Grand Prix","circuit":"Monza","country":"Italy","date":"2026-09-06T13:00:00+00:00","group":"2026 season"},{"id":11369,"year":2026,"title":"Spanish Grand Prix","circuit":"Madring","country":"Spain","date":"2026-09-13T13:00:00+00:00","group":"2026 season"},{"id":11377,"year":2026,"title":"Azerbaijan Grand Prix","circuit":"Baku","country":"Azerbaijan","date":"2026-09-26T11:00:00+00:00","group":"2026 season"},{"id":11731,"year":2026,"title":"Bahrain Grand Prix (Malaysia)","circuit":"Kuala Lumpur","country":"Bahrain","date":"2026-10-04T07:00:00+00:00","group":"2026 season"},{"id":11388,"year":2026,"title":"Singapore Grand Prix","circuit":"Singapore","country":"Singapore","date":"2026-10-11T12:00:00+00:00","group":"2026 season"},{"id":11396,"year":2026,"title":"United States Grand Prix","circuit":"Austin","country":"United States","date":"2026-10-25T20:00:00+00:00","group":"2026 season"},{"id":11404,"year":2026,"title":"Mexico City Grand Prix","circuit":"Mexico City","country":"Mexico","date":"2026-11-01T20:00:00+00:00","group":"2026 season"},{"id":11412,"year":2026,"title":"São Paulo Grand Prix","circuit":"Interlagos","country":"Brazil","date":"2026-11-08T17:00:00+00:00","group":"2026 season"},{"id":11420,"year":2026,"title":"Las Vegas Grand Prix","circuit":"Las Vegas","country":"United States","date":"2026-11-22T04:00:00+00:00","group":"2026 season"},{"id":11428,"year":2026,"title":"Qatar Grand Prix","circuit":"Lusail","country":"Qatar","date":"2026-11-29T16:00:00+00:00","group":"2026 season"},{"id":11436,"year":2026,"title":"Abu Dhabi Grand Prix","circuit":"Yas Marina Circuit","country":"United Arab Emirates","date":"2026-12-06T13:00:00+00:00","group":"2026 season"},{"id":9165,"year":2023,"title":"Singapore Grand Prix","circuit":"Singapore","country":"Singapore","date":"2023-09-17T12:00:00+00:00","group":"Selected classics"},{"id":9507,"year":2024,"title":"Miami Grand Prix","circuit":"Miami","country":"United States","date":"2024-05-05T20:00:00+00:00","group":"Selected classics"},{"id":9558,"year":2024,"title":"British Grand Prix","circuit":"Silverstone","country":"United Kingdom","date":"2024-07-07T14:00:00+00:00","group":"Selected classics"},{"id":9636,"year":2024,"title":"São Paulo Grand Prix","circuit":"Interlagos","country":"Brazil","date":"2024-11-03T15:30:00+00:00","group":"Selected classics","file":"data/replays/9636.json"},{"id":9693,"year":2025,"title":"Australian Grand Prix","circuit":"Melbourne","country":"Australia","date":"2025-03-16T04:00:00+00:00","group":"Selected classics"},{"id":9947,"year":2025,"title":"British Grand Prix","circuit":"Silverstone","country":"United Kingdom","date":"2025-07-06T14:00:00+00:00","group":"Selected classics","file":"data/race.json"},{"id":9839,"year":2025,"title":"Abu Dhabi Grand Prix","circuit":"Yas Marina Circuit","country":"United Arab Emirates","date":"2025-12-07T13:00:00+00:00","group":"Selected classics"},{"id":199303,"year":1993,"title":"European Grand Prix","circuit":"Donington Park","country":"United Kingdom","date":"1993-04-11","group":"Historic legends","file":"data/replays/classic-1993-3.json","lapArchive":true,"timed":false},{"id":199607,"year":1996,"title":"Spanish Grand Prix","circuit":"Catalunya","country":"Spain","date":"1996-06-02","group":"Historic legends","file":"data/replays/classic-1996-7.json","lapArchive":true,"timed":true},{"id":200016,"year":2000,"title":"Japanese Grand Prix","circuit":"Suzuka","country":"Japan","date":"2000-10-08","group":"Historic legends","file":"data/replays/classic-2000-16.json","lapArchive":true,"timed":true},{"id":200818,"year":2008,"title":"Brazilian Grand Prix","circuit":"Interlagos","country":"Brazil","date":"2008-11-02T17:00:00Z","group":"Historic legends","file":"data/replays/classic-2008-18.json","lapArchive":true,"timed":true},{"id":201107,"year":2011,"title":"Canadian Grand Prix","circuit":"Montreal","country":"Canada","date":"2011-06-12T17:00:00Z","group":"Historic legends","file":"data/replays/classic-2011-7.json","lapArchive":true,"timed":true},{"id":202122,"year":2021,"title":"Abu Dhabi Grand Prix","circuit":"Yas Marina","country":"United Arab Emirates","date":"2021-12-12T13:00:00Z","group":"Historic legends","file":"data/replays/classic-2021-22.json","lapArchive":true,"timed":true}];
let raceLoadController=null;
function raceCatalog(){return bundledRaceCatalog}
function selectedRace(){return raceCatalog().find(x=>x.id===Number(settings.raceId))||originalRace}
function replayMeta(d){return d?.meta||{...originalRace,date:d?.officialStart||originalRace.date}}
function replayDate(meta){return new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(meta.date)).toUpperCase()}
function archivePicker(id,label){const choices=raceCatalog();return '<label class="archive-picker" for="'+id+'"><span>'+esc(label)+'</span><select id="'+id+'" aria-label="'+esc(label)+'">'+['2026 season','Selected classics','Historic legends'].filter(g=>id!=='demoPicker'||g!=='Historic legends').map(g=>'<optgroup label="'+g+'">'+choices.filter(m=>m.group===g).map(m=>'<option value="'+m.id+'" '+(m.id===selectedRace().id?'selected':'')+'>'+esc(m.year+' · '+m.title+(m.lapArchive?(m.timed?' · Lap replay':' · Position chart'):m.file?' · Offline':''))+'</option>').join('')+'</optgroup>').join('')+'</select>'+'</label>'}
function bindArchivePicker(id,onchange){const el=$(id);if(el){el.value=String(id==='demoPicker'&&selectedRace().lapArchive?originalRace.id:selectedRace().id);el.onchange=()=>{const m=raceCatalog().find(x=>x.id===Number(el.value));if(m&&m.id!==selectedRace().id){settings.raceId=m.id;persistSettings();if(data.race?.sessionKey!==m.id){delete data.race;run.race={t:0,playing:false,speed:run.race.speed}}onchange?.()}}}}
function abortRaceLoad(){raceLoadController?.abort();raceLoadController=null}
async function getData(kind,options={}){
 if(kind==='race'){const m=selectedRace();if(data.race?.sessionKey===m.id)return data.race;if(data.race){run.race={t:0,playing:false,speed:run.race.speed};delete data.race;}const d=await PitWallArchive.load(m,options);if(!options.signal?.aborted&&selectedRace().id===m.id)data.race=d;return d}
 if(data[kind])return data[kind];let r=await fetch('data/'+kind+'.json');if(!r.ok)throw Error('Data file unavailable ('+r.status+')');const loaded=await r.json();return data[kind]=kind==='season'?restoreSeason(loaded):loaded}
const seasonCacheKey='pitwall-season-v18';let nextSeasonCheck=0,seasonChecking=false,lastWeekendRefresh=0;
function restoreSeason(bundled){
 try{const cached=JSON.parse(localStorage.getItem(seasonCacheKey)||'null');if(cached&&Array.isArray(cached.calendar)&&cached.calendar.length&&cached.drivers?.length&&cached.teams?.length&&cached.lastResults?.length&&cached.standingsDate>=bundled.standingsDate&&Date.parse(cached.calendarChecked||cached.asOf)>=Date.parse(bundled.calendarChecked||bundled.asOf))return cached}catch{}
 return bundled;
}
async function refreshSeasonIfDue(){
 if(!data.season||!['season','auto'].includes(mode)||mode==='auto'&&(autoHasSession()||autoState.demo||autoState.demoLoading)||navigator.onLine!==true||seasonChecking||Date.now()<nextSeasonCheck)return;
 seasonChecking=true;nextSeasonCheck=Date.now()+6*3600000;
 try{
  const previous=data.season,updated=await PitWallSeason.refresh(previous,(e,p)=>PitWallArchive.publicRows(e,p,typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(20000):undefined));
  if(updated!==previous){data.season=updated;try{localStorage.setItem(seasonCacheKey,JSON.stringify(updated))}catch{};if(mode==='season')renderSeason();else if(mode==='auto'&&!autoHasSession())renderAuto()}
 }catch{}finally{seasonChecking=false}
}
function loadCatalog(){if(!raceCatalog().some(x=>x.id===Number(settings.raceId))){settings.raceId=9947;persistSettings()}}

function persistSettings(){try{localStorage.setItem('pitwall-v1-settings',JSON.stringify(settings))}catch{};recordRemoteChanges()}
function save(){persistSettings();applyBrightness();if(ledAlert&&!alertEnabled(ledAlert))clearAlert();if(mode==='auto'){selectAutoFrame(true);renderAuto()}else if(settings.display){ensureDisplayPage();renderDisplay()}else if(mode==='season')renderSeason();else if(data[mode])renderReplay();syncWake()}
function clockMinutes(value){const m=/^(\d{2}):(\d{2})$/.exec(value||'');return m&&Number(m[1])<24&&Number(m[2])<60?Number(m[1])*60+Number(m[2]):null}
function isNightAt(date,opts=settings){const a=clockMinutes(opts.nightStart),b=clockMinutes(opts.nightEnd);if(!opts.nightDimming||a===null||b===null||a===b)return false;const n=date.getHours()*60+date.getMinutes();return a<b?n>=a&&n<b:n>=a||n<b}
function effectiveBrightness(date=new Date(),opts=settings){const manual=Math.max(15,Math.min(100,Number(opts.brightness)||100));return isNightAt(date,opts)?Math.min(manual,Math.max(15,Math.min(100,Number(opts.nightBrightness)||35))):manual}
function nightSleeping(date=new Date(),opts=settings){return !!(opts.display&&opts.nightSleep&&isNightAt(date,opts))}
function applyBrightness(){const night=isNightAt(new Date()),level=effectiveBrightness(),asleep=nightSleeping();document.body.dataset.nightSleep=String(asleep);$('dim').style.opacity=(100-level)/100;$('brightnessStatus').textContent=asleep?'Night schedule active · display blank':(night?'Night schedule active':'Day brightness')+' · '+level+'% effective'}

async function syncWake(){try{if(settings.keepAwake&&'wakeLock'in navigator&&document.visibilityState==='visible'&&!wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>wakeLock=null)}else if(!settings.keepAwake&&wakeLock){await wakeLock.release();wakeLock=null}}catch{}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncWake()});
function panel(title,helper,body,klass=''){return '<section class="panel '+klass+'"><div class="panel-heading"><h2>'+title+'</h2><span class="helper">'+helper+'</span></div>'+body+'</section>'}
const lapArchive=d=>!!d?.lapArchive;
const replayDelay=d=>lapArchive(d)?0:Number(settings.delay||0);
const replayMax=d=>d.duration+replayDelay(d);
const stepLabel=(d,t)=>t>=d.duration?'RESULT':Math.floor(t)===0?'GRID':'LAP '+Math.floor(t);
const replayLabel=(d,t)=>lapArchive(d)?stepLabel(d,t):time(t);
const replaySpeeds=d=>lapArchive(d)?[5,3,2,1]:speedList;
function speedOptions(d){return replaySpeeds(d).map(v=>'<option value="'+v+'">'+(lapArchive(d)?v+' sec/lap':v+'×')+'</option>').join('')}
function classicRows(d,t){
 const i=Math.max(0,Math.min(d.totalLaps,Math.floor(t))),final=t>=d.duration;
 const driverMap=new Map(d.drivers.map(x=>[x.n,x])),lastRows=d.lapRows[i]||[];
 let rows;
 if(final){
  rows=d.results.map(x=>{const n=x.driver_number,history=d.lapRows[Math.min(d.totalLaps,x.number_of_laps)]?.find(r=>r[0]===n);return {...driverMap.get(n),position:x.position,lap:x.number_of_laps,gap:x.gap_to_leader,best:finite(x.best)?x.best/1000:history?.[4]??null,pit:history?.[5]??null,status:x.dsq?'DSQ':x.dns?'DNS':x.dnf?'DNF':null}})
 }else rows=lastRows.map(([n,position,lapTime,gap,best,pit])=>({...driverMap.get(n),position,lap:i,lapTime,gap,best,pit,status:null}));
 let fastest=null;
 for(let n=1;n<=i;n++)for(const [driver,position,lapTime] of d.lapRows[n])if(finite(lapTime)&&(!fastest||lapTime<fastest.best))fastest={...driverMap.get(driver),best:lapTime};
 if(final){const official=rows.filter(x=>finite(x.best)).sort((a,b)=>a.best-b.best)[0];if(official&&(!fastest||official.best<fastest.best))fastest=official}
 return {rows,lap:i,final,fastest};
}
function replayLayout(){
 const qual=mode==='qual',meta=replayMeta(data[mode]),classic=lapArchive(data[mode]);
 $('main').innerHTML=(qual?'':archivePicker('racePicker','Historical race'))+'<section class="session"><div><p class="eyebrow">'+esc(meta.circuit.toUpperCase()+' · '+replayDate(meta)+(classic?' · LAP ARCHIVE':' · RECORDED TIMING'))+'</p><h1>'+esc(meta.title)+'</h1><div class="subline">'+(qual?'Qualifying replay':classic?'Lap-by-lap replay':'Race replay')+(classic?' · '+esc(data[mode].source)+' · '+(data[mode].timed?'Recorded lap crossings':'Positions only'):' · Actual historical feed')+(data[mode].missing?.length?' · Missing '+esc(data[mode].missing.join(', ')):'')+'</div></div><div class="session-status"><div class="lap-block"><p class="eyebrow">'+(qual?'QUALIFYING PHASE':'RACE PROGRESS')+'</p><div id="lap" class="lap-number">—</div></div><span id="flag" class="flag">WAITING</span></div></section><div class="progress-bar"><span id="progress" style="width:0%"></span></div><div class="board-grid"><section class="panel"><div class="panel-heading"><h2 id="leaderTitle">'+(qual?'Qualifying classification':'Running order')+'</h2><span class="helper" id="leaderNote">Recorded data</span></div><div id="board" class="grid-scroll" tabindex="0" role="region" aria-label="Full running order, scroll to view all drivers"></div></section><aside class="side" id="side"></aside></div><section class="replay-controls" aria-label="Replay controls"><button id="play" class="primary">▶ Play</button><button class="secondary" id="restart" title="Restart replay">↺ Restart</button><button class="secondary" id="skipBack" title="Back">'+(classic?'−1 lap':'−30s')+'</button><button class="secondary" id="skipForward" title="Forward">'+(classic?'+1 lap':'+30s')+'</button><select id="speed" class="speed" aria-label="Replay speed">'+speedOptions(data[mode])+'</select><div class="timeline"><div class="replay-time"><strong id="elapsed">00:00:00</strong> / <span id="total">00:00:00</span></div><input id="seek" type="range" min="0" value="0" step="1" aria-label="Replay timeline"></div></section>';
 bindReplayControls();if(!qual)bindArchivePicker('racePicker',()=>changeMode('race'));
}
function bindReplayControls(){
 const state=run[mode],d=data[mode],classic=lapArchive(d);$('speed').value=String(classic?state.lapSpeed||2:state.speed);
 $('play').onclick=()=>{if(state.t>=replayMax(d)){state.t=0;clearAlert(true)};state.playing=!state.playing;lastTick=performance.now();renderReplay()};
 if($('restart'))$('restart').onclick=()=>{state.t=0;state.playing=false;clearAlert(true);renderReplay()};
 if($('skipBack'))$('skipBack').onclick=()=>{state.t=Math.max(0,state.t-(classic?1:30));clearAlert(true);renderReplay()};
 if($('skipForward'))$('skipForward').onclick=()=>{state.t=Math.min(replayMax(d),state.t+(classic?1:30));clearAlert(true);renderReplay()};
 $('speed').onchange=e=>{if(classic)state.lapSpeed=Number(e.target.value);else state.speed=Number(e.target.value);lastTick=performance.now()};
 $('seek').oninput=e=>{state.t=Number(e.target.value);clearAlert(true);renderReplay()};
 $('seek').max=String(replayMax(d));
}
function raceRows(d,t){
 if(lapArchive(d))return classicRows(d,t);
 const final=t>=d.duration;
 let maxlap=1;const rows=d.drivers.map(driver=>{
  const n=driver.n, p=last(d.positions[n],t), i=last(d.intervals[n],t), l=last(d.laps[n],t), lap=l?.[1]||1;maxlap=Math.max(maxlap,lap);
  const st=last(d.stints[n],lap),pit=(d.pits[n]||[]).filter(p=>p[0]<=t).length;
  const completed=(d.laps[n]||[]).filter(a=>finite(a[2])&&a[2]>0&&a[0]+a[2]<=t&&!a[6]);
  let best=completed.reduce((m,a)=>!m||a[2]<m[2]?a:m,null);
  const result=final?d.results.find(x=>x.driver_number===n):null;
  return {...driver,position:result?.position??p?.[1]??99,lap,st,pit,gap:result?.gap_to_leader??((i&&i[0]>=0)?i[1]:null),interval:(i&&i[0]>=0)?i[2]:null,best:best?.[2]??null,status:result?.dsq?'DSQ':result?.dns?'DNS':result?.dnf?'DNF':null};
 });
 rows.sort((a,b)=>a.position-b.position||a.n-b.n);const fastest=rows.filter(x=>finite(x.best)).sort((a,b)=>a.best-b.best)[0];
 return {rows,lap:Math.min(maxlap,d.totalLaps),fastest,final};
}
function qualRows(d,t){
 const final=t>=d.duration;let phase=d.phases.filter(p=>p[1]<=t).at(-1)||d.phases[0];const q=phase?.[0]||1;
 const phaseEnd=q===3?d.duration:(d.phases.find(p=>p[0]===q+1)?.[1]??d.duration);
 const resultMap=new Map(d.results.map(x=>[x.driver_number,x]));
 let rows=d.drivers.map(driver=>{
  const n=driver.n, r=resultMap.get(n);
  // Restrict later phases by published progression; order in those phases comes only from laps completed by replay time.
  const eligible=q===1||((r?.position??99)<=(q===2?15:10));
  const complete=(d.laps[n]||[]).filter(a=>finite(a[2])&&a[2]>0&&a[0]>=phase[1]&&a[0]<phaseEnd&&a[0]+a[2]<=t&&!a[6]);
  const best=complete.reduce((m,a)=>!m||a[2]<m[2]?a:m,null);
  const f=final?r?.duration?.filter(finite).at(-1):null;
  return {...driver,eligible,best:final?(f??null):(best?.[2]??null),sectors:best?.slice(3,6)||[],position:final?(r?.position??99):99,status:final&&r?.dsq?'DSQ':null};
 });
 if(final){rows.sort((a,b)=>a.position-b.position)}else{rows=rows.filter(x=>x.eligible).sort((a,b)=>(a.best??Infinity)-(b.best??Infinity)||a.n-b.n);rows.forEach((x,i)=>x.position=finite(x.best)?i+1:null)}
 const fastest=(final?rows.filter(x=>x.position<=10):rows).filter(x=>finite(x.best)).sort((a,b)=>a.best-b.best)[0];rows.forEach(x=>{const r=resultMap.get(x.n);x.gap=final?r?.gap_to_leader?.filter(v=>finite(v)||typeof v==='string').at(-1):(finite(x.best)&&fastest?x.best-fastest.best:null)});
 return {rows,phase:q,fastest,final};
}
function fastestLapContent(fastest){
 return '<div class="fastest-content"><span>'+esc(fastest?.code||'No completed lap')+'</span><strong>'+lapTime(fastest?.best)+'</strong></div>';
}
/* Dashboard focus is independent of the global favourite team (alerts and dedicated Display). */
function followMode(){return ['favourite','team','drivers'].includes(settings.followMode)?settings.followMode:'favourite'}
function followTeam(){return followMode()==='team'?settings.followTeam:settings.team}
function followDrivers(){return Array.isArray(settings.followDrivers)?[...new Set(settings.followDrivers.filter(x=>typeof x==='string'&&x))].slice(0,2):[]}
function isDashboardFollowed(row){return followMode()==='drivers'?followDrivers().includes(row.code):!!followTeam()&&followTeam()!=='none'&&row.team===followTeam()}
function hasFollowFocus(){return followMode()==='drivers'?followDrivers().length>0:!!followTeam()&&followTeam()!=='none'}
function followingTitle(){return followMode()==='drivers'?followDrivers().join(' + ')||'Driver focus':hasFollowFocus()?followTeam():'Fastest lap'}
function followingEntries(rows){
 return followMode()==='drivers'?followDrivers().map(code=>rows.find(row=>row.code===code)||{code,unavailable:true}):rows.filter(isDashboardFollowed).slice(0,2);
}
function followButton(){return '<button type="button" id="followPicker" class="follow-button" aria-label="Choose drivers or team to follow" aria-haspopup="dialog">Follow ▾</button>'}

function followRoster(){return (mode==='auto'?(autoState.frame?.rows?.length?autoState.frame.rows:data.season?.drivers):data[mode]?.drivers)||[]}
function optionList(items,selected,emptyLabel){
 const options=items.slice();
 if(selected&&!options.some(x=>x.value===selected))options.unshift({value:selected,label:selected+' (not in this session)'});
 return (emptyLabel?'<option value="">'+esc(emptyLabel)+'</option>':'')+options.map(x=>'<option value="'+esc(x.value)+'"'+(x.value===selected?' selected':'')+'>'+esc(x.label)+'</option>').join('');
}
function openFollowDialog(){
 const roster=followRoster(),teams=[...new Set(roster.map(x=>x.team).filter(Boolean))].sort().map(t=>({value:t,label:t}));
 const drivers=[...new Map(roster.filter(x=>x.code).map(x=>[x.code,x])).values()].sort((a,b)=>(a.name||a.code).localeCompare(b.name||b.code)).map(x=>({value:x.code,label:(x.name||x.code)+' · '+x.team}));
 const selectedTeam=settings.followTeam||(teams.some(x=>x.value===settings.team)?settings.team:teams[0]?.value)||'';
 const [d1='',d2='']=followDrivers();
 $('followMode').innerHTML='<option value="favourite">Favourite team'+(settings.team!=='none'?' ('+esc(settings.team)+')':' (none)')+'</option><option value="team">Choose a team</option><option value="drivers">Choose individual drivers</option>';
 $('followMode').value=followMode();
 $('followTeam').innerHTML=optionList(teams,selectedTeam,'Select a team');$('followTeam').value=selectedTeam;
 $('followDriver1').innerHTML=optionList(drivers,d1,'Select a driver');$('followDriver1').value=d1;
 $('followDriver2').innerHTML=optionList(drivers,d2,'None');$('followDriver2').value=d2;
 $('followError').textContent='';updateFollowFields();$('followDialog').showModal();
}
function updateFollowFields(){
 const mode=$('followMode').value;
 $('followTeamField').hidden=mode!=='team';$('followDriversField').hidden=mode!=='drivers';
 $('followError').textContent='';
}
function applyFollowSelection(){
 const selected=$('followMode').value,team=$('followTeam').value,drivers=[$('followDriver1').value,$('followDriver2').value].filter(Boolean);
 if(!['favourite','team','drivers'].includes(selected))return;
 if(selected==='team'&&!team){$('followError').textContent='Select a team to follow.';return;}
 if(selected==='drivers'&&(!drivers.length||new Set(drivers).size!==drivers.length)){$('followError').textContent=!drivers.length?'Select at least one driver.':'Choose two different drivers, or leave the second selection empty.';return;}
 settings.followMode=selected;
 if(selected==='team')settings.followTeam=team;
 if(selected==='drivers')settings.followDrivers=drivers;
 displayRotated=Date.now();$('followDialog').close();save();$('followPicker')?.focus?.({preventScroll:true});
}
function focusDriverCard(x,qual){
 return '<div class="focus-driver"><div class="name" style="--team:'+teamColor(x.color)+'">'+esc(x.code)+' <span class="driver-number">#'+esc(x.n)+'</span></div><div class="focus-position">'+(x.position&&x.position<99?'P'+x.position:'—')+'</div><div class="focus-gap">'+esc(qual?lapTime(x.best):x.status|| (x.position===1?'LEADER':gap(x.gap)))+'</div><div class="focus-extra">'+(qual?'Best lap':(x.st?esc(x.st[2])+' · ':'')+(x.pit??'—')+' pit '+(x.pit===1?'stop':'stops'))+'</div></div>';
}
function missingFocusDriver(code){return '<div class="focus-driver"><div class="name">'+esc(code)+'</div><div class="focus-position">—</div><div class="focus-extra">No timing in this phase</div></div>'}
function timingSummaryPanel(rows,qual,fastest,fastestTitle='Fastest completed lap'){
 const fast=fastestLapContent(fastest),type=followMode(),team=followTeam(),codes=followDrivers();
 const button=followButton();
 if(type!=='drivers'&&(!team||team==='none'))return panel(esc(fastestTitle),button,fast,'timing-summary');
 let cards,title,description;
 if(type==='drivers'){
  cards=codes.map(code=>{const row=rows.find(x=>x.code===code);return row?focusDriverCard(row,qual):missingFocusDriver(code)});
  title=codes.length?codes.join(' + '):'Driver focus';description='Selected drivers';
 }else{
  cards=rows.filter(isDashboardFollowed).slice(0,2).map(row=>focusDriverCard(row,qual));
  title=team;description=type==='favourite'?'Favourite team':'Selected team';
 }
 const focus='<div class="follow-caption">'+esc(description)+'</div>'+(cards.length?'<div class="focus-content">'+cards.join('')+'</div>':'<div class="empty">No drivers available in this phase.</div>');
 return panel(esc(title),button,focus+'<div class="focus-fastest"><div class="focus-fastest-label">'+esc(fastestTitle)+'</div>'+fast+'</div>','focus-card timing-summary');
}
function bindFollowPicker(restoreFocus=false){
 const picker=$('followPicker');if(picker){picker.onclick=openFollowDialog;if(restoreFocus)picker.focus?.({preventScroll:true})}
}
function weatherLabel(w){
 const condition=PitWallLED.conditionLabel(w);
 return condition==='RAIN'?'Rain':condition==='DRY'?'Dry':'Unknown';
}
function weatherPanel(w,helper){
 const metric=(label,value,small=false)=>'<div class="metric"><div class="label">'+label+'</div><div class="value '+(small?'small':'')+'">'+esc(value)+'</div></div>';
 return panel('Track conditions',helper,'<div class="track-content">'+metric('Air',w&&finite(w[1])?Math.round(w[1])+'°C':'—')+metric('Track',w&&finite(w[2])?Math.round(w[2])+'°C':'—')+metric('Conditions',weatherLabel(w),true)+'</div>','weather-panel');
}
function renderReplay(){
 if(settings.display){renderDisplay();return}
 if(!data[mode]||!$('board'))return;
 const d=data[mode],r=run[mode],qual=mode==='qual',t=replayTime(d,r),classic=lapArchive(d),f=classic?'UNKNOWN':last(d.status,t)?.[1]||'GREEN';
 const {rows,lap,fastest,phase,final}=qual?qualRows(d,t):raceRows(d,t);
 setTrackAppearance(f,final);const flag=classic?[final?'RESULT':'LAP ARCHIVE','']:fmtFlag[f]||['TIMING',''];$('flag').className='flag '+flag[1];$('flag').textContent=flag[0];
 $('lap').innerHTML=qual?'Q'+phase+' <small>/ 3</small>':classic&&lap===0?'GRID':lap+' <small>/ '+d.totalLaps+'</small>';
 $('progress').style.width=(qual?t/d.duration:lap/d.totalLaps)*100+'%';
 $('leaderTitle').textContent=final?'Final classification':qual?'Q'+phase+' timing':classic?(lap===0?'Starting grid':'End of lap '+lap):'Running order';
 $('leaderNote').textContent=(final?'Published result':qual?'Completed laps':classic?(d.timed?'Gaps from recorded lap crossings':'Position chart · gaps unavailable'):'Recorded gaps')+' · '+rows.length+' drivers'+(rows.length>10?' · scroll for full field':'');
 let heads=classic?'<th>POS</th><th>DRIVER</th><th>GAP / RESULT</th><th>LAST LAP</th><th>BEST LAP</th><th>PITS</th>':qual?'<th>POS</th><th>DRIVER</th><th>BEST LAP</th><th>GAP</th>':'<th>POS</th><th>DRIVER</th><th>GAP</th><th class="interval-col">INT.</th><th>TYRE</th><th>PITS</th>';
 let rowHtml=rows.map((x,i)=>{
  let classes=[isDashboardFollowed(x)?'fav':'',qual&&!final&&((phase===1&&i===15)||(phase===2&&i===10))?'elimination':''].join(' ');
  let cells=classic?'<td>'+esc(x.status||(x.position===1?(lap===0?'POLE':final?'WINNER':'LEADER'):gap(x.gap)))+'</td><td>'+lapTime(x.lapTime)+'</td><td>'+lapTime(x.best)+'</td><td>'+esc(x.pit??'—')+'</td>':qual?'<td class="'+(fastest?.n===x.n?'best':'')+'">'+lapTime(x.best)+'</td><td>'+ esc(i===0&&finite(x.best)?'—':gap(x.gap))+'</td>':'<td>'+esc(x.status||(x.position===1?'LEADER':gap(x.gap)))+'</td><td class="interval-col muted">'+(x.position===1||final?'—':esc(gap(x.interval)))+'</td><td>'+tire(x.st,x.lap)+'</td><td>'+x.pit+'</td>';
  return '<tr class="'+classes+'"><td class="pos">'+(x.position&&x.position<99?x.position:'—')+'</td><td>'+driverCell(x)+'</td>'+cells+'</tr>';
 }).join('');
 const scroll=$('board').scrollTop||0;$('board').innerHTML='<table class="leaderboard"><thead><tr>'+heads+'</tr></thead><tbody>'+rowHtml+'</tbody></table>';$('board').scrollTop=scroll;
 const track=classic?panel('Archive coverage',d.timed?'LAP TIMING':'POSITIONS ONLY','<div class="empty">Lap snapshots, not continuous timing. Drivers without a record for that completed lap are omitted until the final classification. '+(d.timed?'Gaps use recorded lap crossings.':'Intermediate lap times and gaps are unavailable.')+'</div>'):weatherPanel(last(d.weather,t),'AT '+time(t));
 const summary=timingSummaryPanel(rows,qual,fastest,qual?'Fastest in Q'+phase:'Fastest completed lap');
 let events=d.events.filter(x=>x[0]<=t).slice(-4).reverse();
 const control=classic?panel('Unavailable in this archive','', '<div class="empty">Track flags, live race-control messages, weather, tyre compounds and GPS were not imported. '+(d.pitAvailable?'Pit stop counts are recorded.':'Pit stop data unavailable.')+'</div>'):panel('Race control','LATEST MESSAGES',events.length?'<ul class="control-list">'+events.map(x=>'<li><time>'+time(x[0]).slice(3)+'</time><span class="notice-text">'+esc(x[1])+'</span></li>').join('')+'</ul>':'<div class="empty">Awaiting race-control messages.</div>','race-control');
 const restoreFollowFocus=document.activeElement?.id==='followPicker';$('side').innerHTML=summary+track+control;bindFollowPicker(restoreFollowFocus);
 $('play').textContent=r.playing?'Ⅱ Pause':r.t>=replayMax(d)?'↺ Replay':'▶ Play';$('seek').max=replayMax(d);$('seek').value=Math.floor(r.t);$('elapsed').textContent=replayLabel(d,t);$('total').textContent=classic?'LAP '+d.totalLaps:time(d.duration);
}
function seasonLayout(){
 $('main').innerHTML='<section class="session"><div><p class="eyebrow">SEASON OVERVIEW</p><h1>Between races</h1><div class="subline">Race weekends, championship and latest results · OpenF1 historical data</div></div><div class="session-status"><span class="flag">BETWEEN RACES</span></div></section><div class="season-layout"><section><div id="countdownPanel" class="panel countdown-panel"></div><div class="panel"><div class="panel-heading"><h2>Upcoming Grands Prix</h2><span class="helper">UK LOCAL TIME</span></div><div id="calendar"></div></div><div class="panel season-extra" id="seasonWeekend"></div></section><section class="panel"><div class="panel-heading"><div><h2 id="seasonTitle">Championship</h2><div class="subline" id="seasonDate"></div></div></div><div class="panel-heading season-nav"><button data-page="drivers">Drivers</button><button data-page="teams">Constructors</button><button data-page="results">Last race</button><button data-page="favourites">Following</button><button data-page="podium">Podium</button></div><div id="seasonTable"></div></section></div><div class="season-note" id="seasonNote"></div>';
 document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{seasonPage=b.dataset.page;seasonRotated=Date.now();renderSeason()})
}
function renderCountdown(){
 if(settings.display)return;
 if(mode!=='season'||!data.season||!$('countdownPanel'))return;
 const now=Date.now();const future=data.season.calendar.filter(x=>new Date(x.date).getTime()>now);
 const next=future[0];
 if(!next){$('calendar').innerHTML='';$('countdownPanel').innerHTML='<p class="eyebrow">NEXT GRAND PRIX</p><h2>Calendar update required</h2><p class="muted">No future races in this saved snapshot.</p>';return}
 const s=Math.max(0,Math.floor((new Date(next.date).getTime()-now)/1000));
 const units=[[Math.floor(s/86400),'Days'],[Math.floor(s/3600)%24,'Hours'],[Math.floor(s/60)%60,'Minutes'],[s%60,'Seconds']];
 $('countdownPanel').innerHTML='<p class="eyebrow">NEXT GRAND PRIX · '+next.year+'</p><h2>'+esc(next.country)+'</h2><div class="subline">'+esc(next.circuit)+' · '+esc(actualDate(next.date))+' UK</div><div class="countdown">'+units.map(([n,u])=>'<div><div class="num">'+String(n).padStart(2,'0')+'</div><div class="unit">'+u+'</div></div>').join('')+'</div><span class="pill">RACE START COUNTDOWN</span>';
 $('calendar').innerHTML=future.slice(0,5).map(x=>'<div class="schedule-item"><div><strong>'+esc(x.country)+'</strong><small>'+esc(x.circuit)+'</small></div><div class="schedule-date">'+esc(actualDate(x.date))+'</div></div>').join('');
}
function renderSeason(){
 setTrackAppearance('NEUTRAL');
 if(settings.display){renderDisplay();return}
 if(mode!=='season'||!data.season||!$('seasonTable'))return;
 const d=data.season;renderCountdown();$('seasonDate').textContent='As of '+d.standingsDate+' · '+d.standingsEvent;
 $('seasonWeekend').innerHTML=seasonScreen(d,'weekend');
 $('seasonNote').textContent='Calendar checked '+String(d.calendarChecked||d.asOf).slice(0,10)+' · Results as of '+d.standingsDate+' · Scheduled times can change. No live session connected.';
 if(['favourites','podium'].includes(seasonPage)){$('seasonTitle').textContent=displayLabels[seasonPage];$('seasonTable').innerHTML=seasonScreen(d,seasonPage);bindFollowPicker();document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===seasonPage));return}
 document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===seasonPage));
 const arr=(seasonPage==='teams'?d.teams:seasonPage==='results'?d.lastResults:d.drivers).slice().sort((a,b)=>(a.pos??Infinity)-(b.pos??Infinity)).slice(0,Number(settings.rows));
 let final=seasonPage==='results',teams=seasonPage==='teams';
 $('seasonTitle').textContent=teams?'Constructors’ championship':final?'Latest completed race':'Drivers’ championship';
 $('seasonTable').innerHTML='<table class="leaderboard"><thead><tr><th>POS</th><th>'+(teams?'TEAM':'DRIVER')+'</th><th>'+(final?'RESULT':'POINTS')+'</th></tr></thead><tbody>'+arr.map(x=>'<tr class="'+(isFav(x)||teams&&settings.team===x.name?'fav':'')+'"><td class="pos">'+x.pos+'</td><td>'+(teams?'<strong>'+esc(x.name)+'</strong>':driverCell(x))+'</td><td>'+(final?esc(x.dsq?'DSQ':x.dns?'DNS':x.dnf?'DNF':x.pos===1?'WINNER':gap(x.gap)):esc(x.points))+'</td></tr>').join('')+'</tbody></table>';
}
/* Dedicated display: views rotate within the currently selected context. */
const displayLabels={weather:'Track conditions',leaderboard:'Leaderboard',team:'Following',strategy:'Tyre strategy',control:'Race control',map:'Circuit map',countdown:'Next Grand Prix',weekend:'Weekend schedule',drivers:'Drivers’ standings',teams:'Constructors’ standings',favourites:'Favourite team & drivers',podium:'Last race podium',results:'Latest race',clock:'Clock & date'};
function replayTime(d,r){return Math.max(0,Math.min(d.duration,r.t-replayDelay(d)))}
const isLED=()=>settings.display&&settings.displayStyle!=='classic';
/* The archive track status is whole-track only. Sector flags remain active
   until their matching clear; VSC abbreviations in old archives are recognised. */
function ledReplayFlag(d,t){
 const status=last(d.status,t),base=status?.[1]||'GREEN';let flag=base;const sectors=new Set();
 for(const e of d.events||[]){
  if(e[0]>t)break;
  const msg=String(e[1]||'').toUpperCase(),cat=e[2],f=e[3],sector=msg.match(/TRACK SECTOR\s+(\d+)/);
  if(cat==='SafetyCar'&&/DEPLOYED/.test(msg)&&e[0]>=(status?.[0]??-Infinity)){
   if(/VIRTUAL|\bVSC\b/.test(msg))flag='VSC';else if(/SAFETY CAR/.test(msg))flag='SC';
  }
  if(cat==='SessionStatus'&&/SESSION (?:STARTED|RESUMED|ABORTED|SUSPENDED|FINISHED|ENDED)/.test(msg)||cat==='Flag'&&/^(?:TRACK CLEAR|GREEN FLAG|RED FLAG|CHEQUERED FLAG)$/.test(msg))sectors.clear();
  if(cat==='Flag'&&sector){if(f==='YELLOW'||f==='DOUBLE YELLOW')sectors.add(sector[1]);else if(f==='CLEAR'||f==='GREEN')sectors.delete(sector[1])}
 }
 return (flag==='GREEN'&&sectors.size)?'YELLOW':flag;
}
function ledStatusAlert(before,after){
 if(before===after||!fmtFlag[after]||after==='YELLOW'||before==='YELLOW'&&after==='GREEN')return null;
 const f=fmtFlag[after];
 return {title:f[0],detail:after==='GREEN'?'TRACK STATUS CLEAR':after==='YELLOW'?'CAUTION ON TRACK':'TRACK STATUS CHANGED',style:f[1],priority:3,expectedFlag:after};
}
function ledControlState(events,qual,source){
 const plan=PitWallLED.controlPlan(events,qual);
 const key=source+'|'+displayPage+'|'+plan.messages.map(m=>m.e[0]+':'+m.e[1]).join('|');
 if(key!==ledControlClock.key)ledControlClock={key,start:Date.now()};
 ledControlClock.minDwell=(plan.pages[0]?.parts||1)*7000;
 return {controlPlan:plan,controlAge:Math.max(0,Date.now()-ledControlClock.start)};
}
function ledAlertActive(){return isLED()&&!!ledAlert&&Date.now()<alertExpires;}
function rotationDuration(page){
 const n=Number(settings.rotationSeconds?.[page]??rotationDefaults[page]);
 return rotationOptions.includes(n)?n:(rotationDefaults[page]||15);
}
function rotationPages(){
 const pages=displayPages(),enabled=pages.filter(p=>rotationDuration(p)>0);
 return enabled.length?enabled:[pages[0]];
}
function displayRotationDue(){
 const pages=rotationPages();
 if(!pages.includes(displayPage))return true;
 if(pages.length===1)return false;
 const dwell=(rotationDuration(displayPage)||rotationDefaults[displayPage])*1000;
 return Date.now()-displayRotated>=Math.max(dwell,isLED()&&displayPage==='control'?(ledControlClock.minDwell||0):0);
}

const seasonPages=['countdown','weekend','drivers','teams','favourites','podium','results','clock'];
function displayPages(){
 if(mode==='race'&&lapArchive(data.race))return ['leaderboard',...(hasFollowFocus()?['team']:[])];
 const race=mode==='auto'?autoState.frame?.kind==='race':mode==='race';
 const timing=['leaderboard',...(hasFollowFocus()?['team',...(race?['strategy']:[])]:[]),...(isLED()?['weather']:[]),'control','map'];
 if(mode==='auto')return autoState.frame?.state==='waiting'?['leaderboard']:autoHasSession()?timing:seasonPages;
 if(mode==='season')return seasonPages;
 return timing;
}
function ledRow(x,qual){
 return {...x,followed:isDashboardFollowed(x),value:x.unavailable?'NO DATA':qual?lapTime(x.best):x.status||(x.position===1?'LEADER':gap(x.gap)),shortValue:x.unavailable?'-':qual&&finite(x.best)?lapTime(x.best).slice(0,-2):x.status||(x.position===1?'LEAD':finite(x.gap)?'+'+Math.abs(x.gap).toFixed(1):gap(x.gap)),tyre:x.st?.[2]?.slice(0,1)||null};
}
function ledTiming({rows=[],qual=false,flag,final=false,fastest,weather,events=[],title,readout,source,stale=false,waiting=false,circuit=null,classic=null}){
 return {page:displayPage,lapArchive:classic,rows:rows.map(x=>ledRow(x,qual)),follow:followingEntries(rows).map(x=>ledRow(x,qual)),followTitle:hasFollowFocus()?followingTitle():'FASTEST LAP',qual,flag:classic?null:stale?null:final?'CHEQUERED':flag,fastest:fastest?{code:fastest.code,value:lapTime(fastest.best)}:null,weather,events,title,readout,source,stale,waiting,circuit,alert:ledAlertActive()?ledAlert:null,alerts:!!ledAlert&&alertEnabled(ledAlert),limit:Number(settings.displayRows),...ledControlState(events,qual,source)};
}
function ledSeason(d,c,source='SAVED'){
 const teams=displayPage==='teams',final=displayPage==='results',rows=(teams?d.teams:final||displayPage==='podium'?d.lastResults:d.drivers)||[];
 const year=String(d.standingsDate).slice(0,4),event=d.standingsEvent.replace(/^\d{4} /,'').replace(/ Grand Prix$/,'');
 return {page:displayPage,source,next:c?.next,weekend:PitWallSeason.weekend(d),clock:PitWallSeason.clock(Date.now()),focus:PitWallSeason.focus(d,settings),year,event,limit:Number(settings.displayRows),rows:rows.slice().sort((a,b)=>(a.pos??Infinity)-(b.pos??Infinity)).map(x=>({position:x.pos,code:teams?x.name:x.code,color:x.color,followed:teams?settings.team===x.name:isFav(x),value:final?(x.dsq?'DSQ':x.dns?'DNS':x.dnf?'DNF':x.pos===1?'WINNER':gap(x.gap)):x.points}))};
}
function paintLED(stageId,m){
 const stage=$(stageId),b=PitWallLED.frame(m);stage.classList.toggle("circuit-stage",m.page==="map");
 if(!stage.innerHTML.includes('id="ledCanvas"'))stage.innerHTML='<div class="led-bezel"><canvas id="ledCanvas" class="led-pixels" width="768" height="384" role="img" aria-label="128 by 64 LED preview"></canvas><div class="led-bezel-caption"><span>128 × 64 RGB</span><span>2.5 MM PITCH · 32 × 16 CM</span></div></div>';
 const canvas=$('ledCanvas');canvas.setAttribute('aria-label',b.entries.join(' · '));
 PitWallLED.draw(canvas,b.pixels);
}
function refreshDisplayAppearance(){
 updateDisplayToggle();ensureDisplayPage();
 if(settings.display&&data[mode]){if(mode==='auto')autoLayout();else displayLayout()}
}
function ensureDisplayPage(){const pages=displayPages();if(!pages.includes(displayPage)){displayPage=pages[0];displayRotated=Date.now()}return pages}
function updateDisplayToggle(){
 document.body.classList.toggle('display-mode',!!settings.display);
 document.body.classList.toggle('led-mode',isLED());
 $('display').textContent=settings.display?'Dashboard':'Display';
 $('display').setAttribute('aria-pressed',String(!!settings.display));
 $('display').title=settings.display?'Return to detailed dashboard':'Switch to dedicated display mode';
}
function toggleDisplay(){
 settings.display=!settings.display;clearAlert(true);persistSettings();updateDisplayToggle();applyBrightness();
 displayRotated=Date.now();ensureDisplayPage();
 if(!data[mode]){if(mode==='race')changeMode('race');return;}
 if(mode==='auto'){autoLayout();renderAuto();return}
 if(settings.display){displayLayout();renderDisplay()}
 else if(mode==='season'){seasonLayout();renderSeason()}
 else{replayLayout();renderReplay()}
}
function advanceDisplay(dir=1,automatic=false){
 ensureDisplayPage();
 const pages=automatic?rotationPages():displayPages(),current=pages.indexOf(displayPage);
 displayPage=current<0?pages[0]:pages[(current+dir+pages.length)%pages.length];
 displayRotated=Date.now();if(isLED()){clearAlert();ledControlClock={key:'',start:0}}renderDisplay();
}
function displayLayout(){
 const season=mode==='season',qual=mode==='qual';
 const playback=season?'':'<div class="display-playback"><button id="play" class="primary">▶ Play</button><button id="restart" class="display-small" aria-label="Restart replay" title="Restart replay">↺</button><select id="speed" aria-label="Replay speed">'+speedOptions(data[mode])+'</select><div class="display-timeline"><input id="seek" type="range" min="0" value="0" step="1" aria-label="Replay timeline"><div class="replay-time"><strong id="elapsed">00:00:00</strong> / <span id="total">00:00:00</span></div></div></div>';
 $('main').innerHTML='<section class="display-shell" aria-label="Dedicated display"><div class="display-header"><div class="display-title-group"><div class="display-kicker" id="displayMeta">'+(season?'SAVED SEASON DATA':'RECORDED TIMING')+'</div><h1 id="displayTitle">'+(season?'Season overview':esc(replayMeta(data[mode]).title))+'</h1></div><div class="display-header-right"><div class="display-readout"><span id="displayReadoutLabel">'+(season?'SEASON':qual?'PHASE':'LAP')+'</span><strong id="displayReadout">—</strong></div><span class="flag display-flag" id="displayFlag">'+(season?'SAVED DATA':'WAITING')+'</span></div></div><div class="display-progress"><span id="displayProgress"></span></div><div id="displayStage" class="display-stage"></div><div class="display-bar"><div class="display-view-controls"><button id="displayPrev" class="display-small" title="Previous display" aria-label="Previous display">‹</button><div class="display-page" id="displayPageLabel"></div><button id="displayNext" class="display-small" title="Next display" aria-label="Next display">›</button><button id="displayRotate" class="display-small" aria-pressed="true" title="Toggle automatic rotation">Auto</button>'+(isLED()||season?followButton():'')+'</div>'+playback+'</div></section>';
 $('displayPrev').onclick=()=>advanceDisplay(-1);$('displayNext').onclick=()=>advanceDisplay(1);
 $('displayRotate').onclick=()=>{settings.displayAuto=!settings.displayAuto;displayRotated=Date.now();persistSettings();renderDisplay()};
 if(!season)bindReplayControls();
 if(isLED()||season)bindFollowPicker();
}
function displayPos(x){return x.position&&x.position<99?x.position:'—'}
function compactFollowLine(x,qual){
 const position=displayPos(x),value=x.unavailable?'No timing':qual?lapTime(x.best):x.status||(x.position===1?'LEADER':gap(x.gap));
 return '<div class="display-follow-line"><span class="display-follow-code" style="--team:'+teamColor(x.color)+'">'+esc(x.code)+'</span><b>'+(position==='—'?'—':'P'+position)+'</b><span class="display-follow-value">'+esc(value)+'</span></div>';
}
function displaySidePanels(rows,qual,d,t,fastest){
 const w=last(d.weather,t),temperature=i=>w&&finite(w[i])?Math.round(w[i])+'°C':'—',condition=weatherLabel(w);
 const f=followingEntries(rows),fastestCode=fastest?.code||'—';
 const heading=(title,extra='')=>'<div class="display-side-heading"><span class="display-side-title">'+esc(title)+'</span>'+extra+'</div>';
 const focus=hasFollowFocus()?(f.length?'<div class="display-follow-lines">'+f.map(x=>compactFollowLine(x,qual)).join('')+'</div>':'<div class="display-side-empty">No timing in this phase</div>'):'';
 const top='<section class="display-metric display-follow-panel">'+heading(hasFollowFocus()?followingTitle():'Timing',followButton())+focus+'<div class="display-fastest-line"><span>Fastest lap · '+esc(fastestCode)+'</span><b>'+lapTime(fastest?.best)+'</b></div></section>';
 const middle='<section class="display-metric display-weather-panel">'+heading('Track conditions')+'<div class="display-weather-grid"><div><span>Air</span><b>'+temperature(1)+'</b></div><div><span>Track</span><b>'+temperature(2)+'</b></div></div><div class="display-weather-condition"><span>Conditions</span><b>'+condition+'</b></div></section>';
 const events=(d.events||[]).filter(x=>x[0]<=t).slice(-2).reverse();
 const bottom='<section class="display-metric display-race-control-panel">'+heading('Race control')+'<div class="display-compact-events">'+(events.length?events.map(x=>'<div class="display-compact-event"><time>'+time(x[0]).slice(3)+'</time><span title="'+esc(x[1])+'">'+esc(x[1])+'</span></div>').join(''):'<div class="display-side-empty">Awaiting updates</div>')+'</div></section>';
 return '<aside class="display-metric-stack display-sidebar" aria-label="Following, track conditions and race control">'+top+middle+bottom+'</aside>';
}
function displayTyre(s,lap){return s?tire(s,lap):'<span class="muted">—</span>'}
function displayReplayBoard(rows,qual,final,fastest,d,t){
 const limit=[5,8,10].includes(Number(settings.displayRows))?Number(settings.displayRows):5;
 const chosen=rows.slice(0,limit);
 const table='<div class="display-order '+(limit>5?'dense':'')+'" style="--rows:'+limit+'"><div class="display-order-head"><span>POS</span><span>DRIVER</span><span>'+(qual?'BEST LAP':'GAP')+'</span><span>'+(qual?'GAP':'TYRE')+'</span></div>'+chosen.map(x=>'<div class="display-order-row '+(isDashboardFollowed(x)?'display-fav':'')+'"><span class="display-position">'+displayPos(x)+'</span><span class="display-driver" style="--team:'+teamColor(x.color)+'"><i></i>'+esc(x.code)+'</span><span class="display-value '+(qual&&fastest?.n===x.n?'best':'')+'">'+esc(qual?lapTime(x.best):x.status||(x.position===1?'LEADER':gap(x.gap)))+'</span><span class="display-tyre-value">'+(qual?esc(x.position===1?'—':gap(x.gap)):displayTyre(x.st,x.lap))+'</span></div>').join('')+'</div>';
 return '<div class="display-leader-grid">'+table+displaySidePanels(rows,qual,d,t,fastest)+'</div>';
}
function displayFocus(rows,qual,d,t){
 const f=followingEntries(rows);
 const header='<div class="display-view-heading"><span>'+esc(followingTitle())+'</span><div class="display-focus-actions"><span>'+ (qual?'QUALIFYING':'FOLLOWING')+'</span>'+followButton()+'</div></div>';
 if(!f.length)return '<div class="display-team-view">'+header+'<div class="display-empty"><strong>No drivers in this phase</strong><p>Choose another team or driver using Follow.</p></div></div>';
 const cards=f.map(x=>{
  const pos=displayPos(x);
  if(x.unavailable)return '<article class="display-driver-card" style="--team:#a5a8ad"><div class="display-driver-name"><span>'+esc(x.code)+'</span></div><div class="display-big-position">—</div><div class="display-focus-gap">No timing</div><div class="display-focus-details">Not in this phase or session</div></article>';
  return '<article class="display-driver-card" style="--team:'+teamColor(x.color)+'"><div class="display-driver-name"><span>'+esc(x.code)+'</span><small>#'+esc(x.n)+'</small></div><div class="display-big-position">'+(pos==='—'?'—':'P'+pos)+'</div><div class="display-focus-gap">'+esc(qual?lapTime(x.best):x.status||(x.position===1?'LEADER':gap(x.gap)))+'</div><div class="display-focus-details">'+(qual?'<span>BEST LAP</span>':'<div>'+displayTyre(x.st,x.lap)+' <span>'+esc(x.st?.[2]||'TYRE')+'</span></div><div><strong>'+(x.pit??'—')+'</strong><span>'+(x.pit===1?'PIT STOP':'PIT STOPS')+'</span></div>')+'</div></article>'
 }).join('');
 return '<div class="display-team-view">'+header+'<div class="display-driver-grid'+(f.length===1?' single-follow':'')+'">'+cards+'</div></div>'
}
function displayStrategy(rows){
 const drivers=followingEntries(rows);
 if(!drivers.length)return '<div class="display-empty">No followed drivers</div>';
 const cards=drivers.map(x=>{
  const info=PitWallLED.strategyInfo(x),c=info.hex;
  return '<article class="display-driver-card strategy-card" style="--team:'+teamColor(x.color)+';--compound:'+c+'"><div class="display-driver-name"><span>'+esc(x.code)+'</span></div>'+(x.unavailable?'<div class="strategy-no-data">No timing</div>':'<div class="strategy-wheel"><span>'+esc(info.letter)+'</span></div><div class="strategy-compound">'+esc(info.compound)+'</div><div class="strategy-age">'+(info.age??'—')+' <small>LAPS</small></div><div class="strategy-pits">PIT STOPS '+(info.pit??'—')+'</div>')+'</article>';
 }).join('');
 return '<div class="display-team-view"><div class="display-view-heading"><span>Tyre strategy</span>'+followButton()+'</div><div class="display-driver-grid'+(drivers.length===1?' single-follow':'')+'">'+cards+'</div></div>';
}
function displayControl(d,t,source='RECORDED MESSAGES'){
 const events=d.events.filter(x=>x[0]<=t).slice(-4).reverse();
 return '<div class="display-control"><div class="display-view-heading"><span>Race control</span><span>'+esc(source)+'</span></div>'+(events.length?events.map(x=>'<div class="display-control-row"><time>'+time(x[0]).slice(3)+'</time><span>'+esc(x[1])+'</span></div>').join(''):'<div class="display-empty">Awaiting race control messages</div>')+'</div>';
}
function displayClassicBoard(d,snap){
 const limit=Number(settings.displayRows)||5;
 const rows=snap.rows.slice(0,limit);
 return '<div class="display-leader-grid"><div class="display-order" style="--rows:'+Math.max(1,rows.length)+'"><div class="display-order-head"><span>POS</span><span>DRIVER</span><span>GAP</span><span>LAP</span></div>'+rows.map(x=>'<div class="display-order-row '+(isDashboardFollowed(x)?'display-fav':'')+'"><span class="display-position">'+displayPos(x)+'</span><span class="display-driver" style="--team:'+teamColor(x.color)+'"><i></i>'+esc(x.code)+'</span><span class="display-value">'+esc(x.status||(x.position===1?(snap.lap===0?'POLE':'LEADER'):gap(x.gap)))+'</span><span class="display-tyre-value">'+lapTime(x.lapTime)+'</span></div>').join('')+'</div><aside class="display-metric-stack">'+panel('Archive coverage',d.timed?'Recorded laps':'Positions only','<div class="empty">No flags, weather, tyre or GPS feed. '+(d.pitAvailable?'Recorded pit stops.':'No pit stop data.')+'</div>')+panel('Following',followButton(),followingEntries(snap.rows).map(x=>compactFollowLine(x,false)).join(''))+'</aside></div>';
}
function displaySeasonBoard(d,page){
 const teams=page==='teams',final=page==='results',limit=[5,8,10].includes(Number(settings.displayRows))?Number(settings.displayRows):5;
 const rows=(teams?d.teams:final?d.lastResults:d.drivers).slice().sort((a,b)=>(a.pos??Infinity)-(b.pos??Infinity)).slice(0,limit);
 return '<div class="display-season-order '+(limit>5?'dense':'')+'" style="--rows:'+limit+'"><div class="display-season-head"><span>POS</span><span>'+(teams?'TEAM':'DRIVER')+'</span><span>'+(final?'RESULT':'POINTS')+'</span></div>'+rows.map(x=>'<div class="display-season-row '+((teams?settings.team===x.name:isFav(x))?'display-fav':'')+'"><span class="display-position">'+esc(x.pos??'—')+'</span><span class="display-driver" style="--team:'+teamColor(x.color)+'"><i></i>'+esc(teams?x.name:x.code)+'</span><span class="display-value">'+esc(final?(x.dsq?'DSQ':x.dns?'DNS':x.dnf?'DNF':x.pos===1?'WINNER':gap(x.gap)):x.points)+'</span></div>').join('')+'</div>';
}
function seasonScreen(d,page,withFollow=true){
 if(page==='countdown')return displayCountdown(d).html;
 if(page==='weekend'){
  const w=PitWallSeason.weekend(d);
  if(!w)return '<div class="display-empty">No upcoming race in the saved calendar.</div>';
  return '<div class="season-special"><div class="display-view-heading"><span>'+esc(w.country==='United States'?w.circuit:w.country)+' · '+esc(w.dateLabel)+'</span><span>UK TIME</span></div>'+(w.sessions.length?w.sessions.map(x=>'<div class="weekend-session '+(x.next?'season-next':'')+'"><span>'+esc(x.day)+'</span><strong>'+esc(x.name)+'</strong><b>'+esc(x.time)+'</b><small>'+(x.active?'SCHEDULED NOW':x.past?'SCHEDULED END PASSED':x.next?'NEXT':'')+'</small></div>').join(''):'<div class="display-empty">Session times not yet available</div>')+'</div>';
 }
 if(page==='clock'){
  const c=PitWallSeason.clock(Date.now());return '<div class="season-clock"><span>UK · '+esc(c.zone)+'</span><strong>'+esc(c.time)+'</strong><b>'+esc(c.day+' '+c.date)+'</b></div>';
 }
 if(page==='favourites'){
  const f=PitWallSeason.focus(d,settings);
  return '<div class="season-special"><div class="display-view-heading"><span>'+esc(f.year)+' CHAMPIONSHIP</span>'+(withFollow?followButton():'')+'</div><div class="season-team-summary"><span>'+esc(f.teamName||'No favourite team')+'</span><strong>'+esc(f.team?'P'+f.team.pos+' · '+f.team.points+' pts':'—')+'</strong></div><div class="season-focus-grid">'+(f.drivers.length?f.drivers.map(x=>'<article><strong style="color:'+teamColor(x.color)+'">'+esc(x.code)+'</strong><b>'+esc(x.position?'P'+x.position:'—')+'</b><span>'+esc(x.points!=null?x.points+' pts':'No standings')+'</span><small>Last race · '+esc(x.last)+'</small></article>').join(''):'<div class="display-empty">Choose drivers or a team to follow.</div>')+'</div><small class="season-note">'+esc(d.standingsEvent)+' · '+esc(d.standingsDate)+'</small></div>';
 }
 if(page==='podium'){
  const rows=d.lastResults.filter(x=>x.pos>=1&&x.pos<=3&&!x.dsq&&!x.dns&&!x.dnf).sort((a,b)=>(a.pos??Infinity)-(b.pos??Infinity));
  return '<div class="season-special"><div class="display-view-heading"><span>'+esc(d.standingsEvent)+'</span><span>RACE PODIUM</span></div><div class="season-podium">'+[2,1,3].map(pos=>{const x=rows.find(r=>r.pos===pos);return '<article class="podium-p'+pos+'"><span>P'+pos+'</span><strong style="color:'+teamColor(x?.color)+'">'+esc(x?.code||'—')+'</strong><small>'+esc(x?.team||'')+'</small></article>'}).join('')+'</div></div>';
 }
 return displaySeasonBoard(d,page);
}
function displayCountdown(d,now=Date.now()){
 const future=d.calendar.filter(x=>new Date(x.date).getTime()>now),next=future[0];
 if(!next)return {next:null,html:'<div class="display-empty"><strong>Calendar update required</strong><p>No upcoming race in the saved schedule.</p></div>'};
 const sec=Math.max(0,Math.floor((new Date(next.date).getTime()-now)/1000));
 const units=[[Math.floor(sec/86400),'DAYS'],[Math.floor(sec/3600)%24,'HRS'],[Math.floor(sec/60)%60,'MIN'],[sec%60,'SEC']];
 return {next,html:'<div class="display-countdown"><div class="display-countdown-info"><p>'+esc(next.circuit)+'</p><strong>'+esc(actualDate(next.date))+' UK</strong></div><div class="display-countdown-grid">'+units.map(([v,u])=>'<div><strong>'+String(v).padStart(2,'0')+'</strong><span>'+u+'</span></div>').join('')+'</div><div class="display-countdown-foot">RACE START COUNTDOWN · SAVED CALENDAR</div></div>'}
}
function renderDisplay(){
 if(mode==='auto'){renderAuto();return}
 if(!settings.display||!data[mode]||!$('displayStage'))return;
 const pages=ensureDisplayPage(),d=data[mode],season=mode==='season',qual=mode==='qual';
 $('displayStage').classList.toggle('circuit-stage',displayPage==='map');
 $('displayPageLabel').innerHTML='<strong>'+esc(displayLabels[displayPage])+'</strong><span>'+(pages.indexOf(displayPage)+1)+' / '+pages.length+'</span>';
 $('displayRotate').textContent=settings.displayAuto?'Auto':'Manual';$('displayRotate').classList.toggle('active',!!settings.displayAuto);$('displayRotate').setAttribute('aria-pressed',String(!!settings.displayAuto));
 if(season){
  setTrackAppearance('NEUTRAL');
  $('displayMeta').textContent='SAVED DATA · '+d.standingsDate;
  $('displayReadoutLabel').textContent='MODE';$('displayReadout').textContent='SEASON';$('displayFlag').className='flag display-flag';$('displayFlag').textContent='SNAPSHOT';$('displayProgress').style.width='0%';
  if(displayPage==='countdown'){const c=displayCountdown(d);$('displayTitle').textContent=c.next?c.next.country:'Next Grand Prix';$('displayMeta').textContent='NEXT GRAND PRIX · SAVED CALENDAR';$('displayReadoutLabel').textContent='SEASON';$('displayReadout').textContent=c.next?String(c.next.year):'—';if(isLED())paintLED('displayStage',ledSeason(d,c));else $('displayStage').innerHTML=c.html}
  else{$('displayTitle').textContent=displayLabels[displayPage];$('displayMeta').textContent=d.standingsEvent+' · '+d.standingsDate+' · SAVED DATA';if(isLED())paintLED('displayStage',ledSeason(d));else {$('displayStage').innerHTML=seasonScreen(d,displayPage,false);}}
  return;
 }
 const r=run[mode],t=replayTime(d,r),classic=lapArchive(d),snapshot=qual?qualRows(d,t):raceRows(d,t),f=classic?'UNKNOWN':last(d.status,t)?.[1]||'GREEN',flag=classic?[snapshot.final?'RESULT':'LAP ARCHIVE','']:fmtFlag[f]||['TIMING',''];
 setTrackAppearance(f,snapshot.final);
 const meta=replayMeta(d);$('displayTitle').textContent=meta.title+(snapshot.final?' · Result':'');
 $('displayMeta').textContent=meta.circuit.toUpperCase()+' · '+(classic?'LAP ARCHIVE':qual?'QUALIFYING REPLAY':'RACE REPLAY')+' · '+replayDate(meta);
 $('displayReadoutLabel').textContent=qual?'PHASE':'LAP';
 $('displayReadout').innerHTML=qual?'Q'+snapshot.phase+' <small>/ 3</small>':classic&&snapshot.lap===0?'GRID':snapshot.lap+' <small>/ '+d.totalLaps+'</small>';
 $('displayFlag').className='flag display-flag '+flag[1];$('displayFlag').textContent=flag[0];
 $('displayProgress').style.width=(qual?t/d.duration:snapshot.lap/d.totalLaps)*100+'%';
 const restoreFollowFocus=document.activeElement?.id==='followPicker';
 if(isLED()||displayPage==='map')paintLED('displayStage',ledTiming({circuit:displayPage==='map'?PitWallCircuit.replay(d,t):null,rows:snapshot.rows,qual,flag:classic?null:ledReplayFlag(d,t),final:snapshot.final,classic:classic?{timed:d.timed,pitAvailable:d.pitAvailable,grid:snapshot.lap===0}:null,fastest:snapshot.fastest,weather:last(d.weather,t),events:(d.events||[]).filter(x=>x[0]<=t),title:classic?meta.year+' '+meta.circuit:meta.circuit,readout:qual?'Q'+snapshot.phase+' / 3':classic&&snapshot.final?'RESULT':classic&&snapshot.lap===0?'GRID':'LAP '+snapshot.lap+'/'+d.totalLaps,source:classic?'LAPS':'REPLAY'}));
 else $('displayStage').innerHTML=classic&&displayPage==='leaderboard'?displayClassicBoard(d,snapshot):displayPage==='team'?displayFocus(snapshot.rows,qual,d,t):displayPage==='strategy'?displayStrategy(snapshot.rows):displayPage==='control'?displayControl(d,t):displayReplayBoard(snapshot.rows,qual,snapshot.final,snapshot.fastest,d,t);
 bindFollowPicker(restoreFollowFocus);
 $('play').textContent=r.playing?'Ⅱ Pause':r.t>=replayMax(d)?'↺ Replay':'▶ Play';$('seek').max=replayMax(d);$('seek').value=Math.floor(r.t);$('elapsed').textContent=replayLabel(d,t);$('total').textContent=classic?'LAP '+d.totalLaps:time(d.duration);
}
/* Recorded-event alerts, issued only for ordinary forward playback. */
function detectReplayAlert(d,before,after,kind,favourite){
 if(after<=before)return null;
 let current=last(d.status,before)?.[1]||'GREEN',flagChange=null;
 for(const status of d.status)if(status[0]>before&&status[0]<=after&&status[1]!==current){current=status[1];flagChange=current}
 if(flagChange){const flag=fmtFlag[flagChange];if(flag)return {title:flag[0],detail:flagChange==='GREEN'?'Track status clear':'Recorded race control status',style:flag[1],priority:3}}
 const sector=(d.events||[]).filter(x=>x[0]>before&&x[0]<=after&&x[2]==='Flag'&&['YELLOW','DOUBLE YELLOW'].includes(x[3])&&/SECTOR/i.test(x[1])).at(-1);
 if(sector&&current==='GREEN')return {title:sector[3]+' FLAG',detail:sector[1],style:'yellow',priority:2};
 if(kind!=='race'||!d.positions||current!=='GREEN')return null;
 const changes=d.drivers.map(driver=>{
  const a=last(d.positions[driver.n],before)?.[1],b=last(d.positions[driver.n],after)?.[1];
  return {...driver,a,b}
 }).filter(x=>finite(x.a)&&finite(x.b)&&x.a!==x.b&&x.a>0&&x.b>0&&x.a<30&&x.b<30);
 const fav=changes.filter(x=>x.b!==1&&x.team===favourite).sort((a,b)=>Math.abs(b.a-b.b)-Math.abs(a.a-a.b))[0],top=changes.filter(x=>x.b>1&&x.b<x.a&&x.b<=5).sort((a,b)=>a.b-b.b)[0];
 const x=fav||top;
 if(!x)return null;
 return {title:x.code+' · P'+x.a+' → P'+x.b,detail:x.b===1?'New race leader':'Recorded position change'+(x.team===favourite?' · '+x.team:''),style:'position',priority:1};
}
/* Event alerts compare genuine consecutive timing snapshots, never a seek or a
   newly opened session. A tied/ambiguous P1 is not a confirmed change. */
function uniqueLeader(rows){const leaders=(rows||[]).filter(x=>x.position===1&&x.code);return leaders.length===1?leaders[0]:null}
function leaderAlert(old,now){
 if(!old||!now||old.code===now.code)return null;
 return {type:'timing',key:'leader:'+now.code,style:'leader',priority:1.5,title:'NEW LEADER',detail:now.code+' · P1',driver:now.code,previous:old.code};
}
function fastestAlert(old,now,phase){
 if(!now?.code||!finite(now.best)||now.best<=0)return null;
 // A tie, slower replacement due to a correction, or repeated snapshot is not a new fastest time.
 if(finite(old?.best)&&Math.round(now.best*1000)>=Math.round(old.best*1000))return null;
 return {type:'timing',key:'fastest:'+now.code+':'+Math.round(now.best*1000)+':'+(phase||''),style:'fastest',priority:1.5,title:'FASTEST LAP',detail:now.code+' · '+lapTime(now.best),driver:now.code,value:lapTime(now.best),context:phase||'PRACTICE',improvement:finite(old?.best)?'-'+(old.best-now.best).toFixed(3)+'s':''};
}
// Position records do not all arrive on the same timestamp. Carry the last
// confirmed unique P1 through a brief zero/duplicate-P1 interval rather than
// announcing an ambiguous intermediate order or missing the confirmed change.
const replayLeaderCache=new WeakMap();
function replayLeaderChanges(d){
 if(replayLeaderCache.has(d))return replayLeaderCache.get(d);
 const events=[],out=[],leaders=new Map();let confirmed=null;
 for(const driver of d.drivers||[]){
  let was=false;
  for(const [t,p] of d.positions?.[driver.n]||[]){
   const first=p===1;if(first===was)continue;was=first;
   if(finite(t))events.push({t,driver,first});
  }
 }
 events.sort((a,b)=>a.t-b.t);
 for(let i=0;i<events.length;){
  const t=events[i].t;
  do{const e=events[i++];if(e.first)leaders.set(e.driver.n,e.driver);else leaders.delete(e.driver.n)}while(i<events.length&&events[i].t===t);
  if(leaders.size===1){
   const now=leaders.values().next().value;
   if(confirmed&&confirmed.n!==now.n)out.push([t,confirmed,now]);
   confirmed=now;
  }
 }
 replayLeaderCache.set(d,out);return out;
}
function replayTimingAlert(d,before,after,kind){
 if(after<=before||after>=d.duration)return null;
 if(kind==='race'){
  if(['RED','CHEQUERED','UNKNOWN'].includes(ledReplayFlag(d,after)))return null;
  const e=last(replayLeaderChanges(d),after);return e&&e[0]>before?leaderAlert(e[1],e[2]):null;
 }
 if(kind==='qual'){
  const a=qualRows(d,before),b=qualRows(d,after);
  return fastestAlert(a.phase===b.phase?a.fastest:null,b.fastest,'Q'+b.phase);
 }
 return null;
}
function liveTimingAlert(a,b){
 if(!a||!b||!a.session?.id||a.session.id!==b.session?.id||a.kind!==b.kind||!['active','finishing'].includes(b.state)||!['waiting','active','finishing'].includes(a.state))return null;
 if(finite(a.elapsed)&&finite(b.elapsed)&&b.elapsed<=a.elapsed)return null;
 if(b.kind==='race'){
  if(b.state!=='active'||a.state!=='active'||['RED','CHEQUERED','UNKNOWN'].includes(b.flag))return null;
  return leaderAlert(uniqueLeader(a.rows),uniqueLeader(b.rows));
 }
 if(b.kind!=='timed'||b.flag==='RED')return null;
 // The adapter supplies only completed laps, and no qualifying benchmark
 // until the current phase start has been established.
 const old=Object.hasOwn(a,'timingBenchmark')?a.timingBenchmark:a.fastest;
 const next=Object.hasOwn(b,'timingBenchmark')?b.timingBenchmark:b.fastest;
 const name=b.session.name||'',qual=b.phase||/qualifying|shootout/i.test(name+' '+b.session.type);
 if(qual&&!b.phase)return null;
 const phase=b.phase?'Q'+b.phase:/practice/i.test(name)?name.toUpperCase():'PRACTICE';
 return fastestAlert(a.phase===b.phase?old:null,next,phase);
}
function alertEnabled(candidate){return candidate?.type==='timing'?settings.timingAlerts!==false:!!settings.raceAlerts}
function preferredAlert(flags,timing){return flags?.priority>=2?flags:timing||flags}
function replayAlertCandidate(d,before,after,kind){
 const flags=settings.raceAlerts?(isLED()?ledStatusAlert(ledReplayFlag(d,before),ledReplayFlag(d,after)):detectReplayAlert(d,before,after,kind,settings.team)):null;
 const timing=settings.timingAlerts!==false?replayTimingAlert(d,before,after,kind):null;
 return preferredAlert(flags,timing);
}
function clearAlert(resetCooldown=false){ledAlert=null;alertExpires=0;alertPriority=0;if(resetCooldown){lastPositionAlert=0;ledAlertQuietUntil=0;ledControlClock={key:'',start:0}}const alert=$('raceAlert');alert.hidden=true;alert.innerHTML=''}
function emitTimingAlert(candidate,source='HISTORICAL REPLAY'){
 const now=Date.now();
 if(!candidate||!alertEnabled(candidate)||isLED()&&candidate.priority===1||alertExpires>now&&candidate.priority<alertPriority||candidate.priority===1&&now-lastPositionAlert<5000)return;
 // Alerts share a single bounded popup window. A higher-priority flag may replace the
 // content but never extends the window; the persistent leaderboard badge
 // is independent of the popup cooldown. After a burst allow normal pages
 // at least four seconds on screen.
 const matrix=isLED(),active=!!ledAlert&&alertExpires>now;
 if(!active&&now<ledAlertQuietUntil)return;
 if(active&&((candidate.expectedFlag&&candidate.expectedFlag===ledAlert.expectedFlag)||(candidate.key&&candidate.key===ledAlert.key)))return;
 if(candidate.priority===1)lastPositionAlert=now;
 const alert=$('raceAlert');alert.className='race-alert alert-'+candidate.style;alert.innerHTML='<span class="alert-kicker">'+esc(source)+'</span><strong>'+esc(candidate.title)+'</strong><span class="alert-detail">'+esc(candidate.detail)+'</span>';alert.hidden=false;ledAlert=candidate;alertPriority=candidate.priority;
 if(!active){alertExpires=now+(candidate.type==='timing'?3000:matrix?(candidate.style==='green'?2000:3000):(candidate.priority>=2?5200:4000));ledAlertQuietUntil=alertExpires+4000}

}
function processReplayAlerts(d,before,after,kind){
 if(after<=before)return;if(lapArchive(d)){if(settings.timingAlerts!==false&&Math.floor(after)>Math.floor(before)&&Math.floor(before)>=1&&after<d.duration)emitTimingAlert(leaderAlert(uniqueLeader(classicRows(d,before).rows),uniqueLeader(classicRows(d,after).rows)),'HISTORICAL LAP CHART');return}emitTimingAlert(replayAlertCandidate(d,before,after,kind));
}

/* Auto / Live is an independent, private timing client. The archive player is unchanged. */
let autoEpoch=0;
let autoState={config:null,error:null,queue:[],frame:null,latest:null,lastSuccess:0,nextPoll:0,busy:false,demo:null};
const autoHasSession=()=>!!(autoState.frame&&['waiting','active','finishing'].includes(autoState.frame.state)&&autoState.frame.session);
const autoStale=()=>!autoState.demo&&autoHasSession()&&(!!autoState.error||Date.now()-autoState.lastSuccess>45000||(['active','finishing'].includes(autoState.frame.state)&&(!autoState.frame.lastDataAt||Date.now()-new Date(autoState.frame.lastDataAt).getTime()>Math.max(90000,(Number(settings.delay)||0)*1000+90000))));
function autoLayout(){
 const display=!!settings.display;
 $('main').innerHTML=display?'<section class="display-shell auto-shell"><div class="display-header"><div class="display-title-group"><div class="display-kicker" id="autoMeta">AUTO / LIVE</div><h1 id="autoTitle">Between races</h1></div><div class="display-header-right"><div class="display-readout"><span id="autoReadoutLabel">STATUS</span><strong id="autoReadout">—</strong></div><span id="autoFlag" class="flag display-flag">AUTO</span></div></div><div class="display-progress"><span id="autoProgress"></span></div><div class="display-stage" id="autoStage"></div><div class="display-bar"><div class="display-view-controls"><button id="displayPrev" class="display-small" aria-label="Previous display">‹</button><div class="display-page" id="displayPageLabel"></div><button id="displayNext" class="display-small" aria-label="Next display">›</button><button id="displayRotate" class="display-small" aria-pressed="true">Auto</button>'+(isLED()?followButton():'<button type="button" id="idleFollowPicker" class="follow-button">Follow ▾</button>')+'</div><div class="auto-actions"><button id="autoDemo" class="display-small">Test drive</button><button id="autoSetup" class="display-small">Live setup</button></div></div></section>':
 '<section class="session"><div><p class="eyebrow" id="autoMeta">AUTO / LIVE</p><h1 id="autoTitle">Between races</h1><div class="subline" id="autoSub"></div></div><div class="session-status"><div class="lap-block"><p class="eyebrow" id="autoReadoutLabel">STATUS</p><div id="autoReadout" class="lap-number">—</div></div><span id="autoFlag" class="flag">AUTO</span></div></section><div class="progress-bar"><span id="autoProgress"></span></div><div id="autoNotice" class="auto-notice"></div>'+archivePicker('demoPicker','Test drive race')+'<div id="autoStage" class="auto-stage"></div><div class="auto-dashboard-toolbar"><div class="auto-actions"><button id="autoDemo" class="secondary">Test drive</button><button id="autoSetup" class="primary">Live setup</button></div><span class="muted" id="autoFoot">OpenF1 · Private live access</span></div>';
 $('autoSetup').onclick=()=>{renderLiveSetup();$('liveSetupDialog').showModal();checkConfiguration(false)};
 $('autoDemo').onclick=()=>autoState.demo||autoState.demoLoading?stopDemo():startDemo();if(!display)bindArchivePicker('demoPicker',()=>{if(autoState.demo||autoState.demoLoading)stopDemo();renderAuto()});
 if(display){
  bindFollowPicker();if($('idleFollowPicker'))$('idleFollowPicker').onclick=()=>openFollowDialog();
  $('displayPrev').onclick=()=>advanceDisplay(-1);$('displayNext').onclick=()=>advanceDisplay(1);
  $('displayRotate').onclick=()=>{settings.displayAuto=!settings.displayAuto;displayRotated=Date.now();persistSettings();renderAuto()};
 }
}
async function liveRequest(op,body){
 const options={credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
 if(body!==undefined){options.method='POST';options.headers['Content-Type']='application/json';options.body=JSON.stringify(body)}
 let result;try{result=await fetch('/api/live?op='+encodeURIComponent(op),options)}catch{throw Error('Cannot reach the Pit Wall live server.')}
 let value;try{value=await result.json()}catch{throw Error('Live endpoint unavailable. Check the api folder has been deployed in Vercel.')}
 if(!result.ok){const e=Error(value.error||'Live server returned '+result.status);e.status=result.status;e.retryAfter=value.retryAfter||60;throw e}
 return value;
}
function startAuto(){
 autoEpoch++;autoState={config:null,error:null,queue:[],frame:null,latest:null,lastSuccess:0,nextPoll:0,busy:false,demo:null};
 displayPage='countdown';displayRotated=Date.now();clearAlert(true);renderAuto();checkConfiguration(true);
}
function stopAuto(){autoEpoch++;abortRaceLoad();autoState.demo=null;autoState.demoLoading=false;autoState.busy=false;clearAlert(true)}
async function checkConfiguration(runPoll=true){
 if(mode!=='auto')return;
 const epoch=autoEpoch;
 try{const status=await liveRequest('status');if(epoch!==autoEpoch||mode!=='auto')return;autoState.config=status;if(!autoState.latest||!status.configured||!status.unlocked)autoState.error=null;autoState.nextPoll=Date.now();if(runPoll&&status.configured&&status.unlocked&&!autoState.demo)pollAuto()}
 catch(e){if(epoch!==autoEpoch||mode!=='auto')return;autoState.config=null;autoState.error=e.message;autoState.nextPoll=Date.now()+60000}
 renderLiveSetup();renderAuto();
}
function liveAlertBetween(a,b){
 if(!a||!b||a.session?.id!==b.session?.id||!['active','finishing'].includes(b.state))return null;
 if(b.flag!==a.flag&&fmtFlag[b.flag]){const f=fmtFlag[b.flag];return {title:f[0],detail:'OpenF1 track status',style:f[1],priority:3}}
 const lastEvent=a.events?.at(-1)?.[0]??-1;
 const sector=(b.events||[]).filter(x=>x[0]>lastEvent&&x[2]==='Flag'&&['YELLOW','DOUBLE YELLOW'].includes(x[3])&&/SECTOR/i.test(x[1])).at(-1);
 if(sector&&b.flag==='GREEN')return {title:sector[3]+' FLAG',detail:sector[1],style:'yellow',priority:2};
 if(b.kind!=='race'||b.flag!=='GREEN')return null;
 const old=new Map((a.rows||[]).map(x=>[x.n,x.position]));
 const changes=(b.rows||[]).filter(x=>finite(old.get(x.n))&&finite(x.position)&&old.get(x.n)!==x.position);
 const x=changes.find(x=>x.position!==1&&x.team===settings.team)||changes.find(x=>x.position>1&&x.position<=5&&x.position<old.get(x.n));
 return x?{title:x.code+' · P'+old.get(x.n)+' → P'+x.position,detail:x.position===1?'New race leader':'Recorded position change',style:'position',priority:1}:null;
}
function setAutoFrame(frame,alert=true){
 const previous=autoState.frame,was=autoHasSession(),priorId=previous?.session?.id;autoState.frame=frame;
 const has=autoHasSession();
 if(has!==was||priorId!==frame?.session?.id){displayPage=has?'leaderboard':'countdown';displayRotated=Date.now();clearAlert(true)}
 if(alert&&frame&&!autoStale()){
  const flags=settings.raceAlerts?(isLED()?(previous?.session?.id===frame.session?.id?ledStatusAlert(previous?.displayFlag||previous?.flag,frame.displayFlag||frame.flag):null):liveAlertBetween(previous,frame)):null;
  emitTimingAlert(preferredAlert(flags,settings.timingAlerts!==false?liveTimingAlert(previous,frame):null),'OPENF1 · LIVE TIMING');
 }
}
function selectAutoFrame(suppressAlerts=false){
 if(mode!=='auto'||autoState.demo)return;
 const now=Date.now(),cutoff=now-Number(settings.delay||0)*1000;
 autoState.queue=autoState.queue.filter(x=>now-x.received<240000);
 let selected=autoState.queue.filter(x=>x.received<=cutoff).at(-1);
 if(!selected){if(autoState.frame){autoState.shownReceived=null;setAutoFrame(null,false);clearAlert(true)}return}
 if(selected.frame!==autoState.frame){const forward=autoState.shownReceived==null||selected.received>=autoState.shownReceived;autoState.shownReceived=selected.received;if(!forward)clearAlert(true);setAutoFrame(selected.frame,forward&&!suppressAlerts)}
}
async function pollAuto(){
 if(mode!=='auto'||autoState.busy||autoState.demo||autoState.demoLoading||!autoState.config?.configured||!autoState.config?.unlocked)return;
 const epoch=autoEpoch;autoState.busy=true;
 try{
  const frame=await liveRequest('frame',{});if(epoch!==autoEpoch||mode!=='auto'||autoState.demo)return;
  autoState.lastSuccess=Date.now();autoState.error=null;autoState.latest=frame;autoState.queue.push({received:Date.now(),frame});
  autoState.nextPoll=Date.now()+Math.max(15,Math.min(120,Number(frame.pollAfter)||15))*1000;selectAutoFrame();
 }catch(e){if(epoch!==autoEpoch||mode!=='auto'||autoState.demo)return;autoState.error=e.message;autoState.nextPoll=Date.now()+Math.max(15,Number(e.retryAfter)||60)*1000;if(e.status===401&&autoState.config)autoState.config.unlocked=false;clearAlert(true)}
 finally{if(epoch===autoEpoch){autoState.busy=false;renderAuto();renderLiveSetup()}}
}
async function startDemo(){
 const epoch=++autoEpoch;abortRaceLoad();const controller=new AbortController();raceLoadController=controller;
 autoState.demoLoading=true;autoState.demoProgress='Preparing historical race…';autoState.error=null;autoState.busy=false;autoState.queue=[];autoState.latest=null;setAutoFrame(null,false);clearAlert(true);renderAuto();
 try{const opts={signal:controller.signal,progress:message=>{if(epoch===autoEpoch){autoState.demoProgress=message;renderAuto()}}};const d=selectedRace().lapArchive?await PitWallArchive.load(originalRace,opts):await getData('race',opts);if(epoch!==autoEpoch||mode!=='auto')return;const m=replayMeta(d);autoState.demo={start:performance.now(),before:0,ended:false,d};autoState.demoLoading=false;autoState.error=null;autoState.queue=[];autoState.latest=null;clearAlert(true);setAutoFrame({state:'idle',demo:true,next:{name:'Race',country:m.country,circuit:m.circuit}},false);renderAuto()}
 catch(e){if(epoch===autoEpoch){autoState.demoLoading=false;autoState.error='Historical test drive unavailable: '+e.message;renderAuto()}}
 finally{if(raceLoadController===controller)raceLoadController=null}
}
function stopDemo(){autoEpoch++;abortRaceLoad();autoState.demo=null;autoState.demoLoading=false;autoState.queue=[];autoState.latest=null;autoState.error=null;autoState.busy=false;autoState.nextPoll=0;setAutoFrame(null,false);clearAlert(true);renderAuto();checkConfiguration(true)}
function tickDemo(){
 const demo=autoState.demo;if(!demo)return;
 const elapsedReal=Math.max(0,(performance.now()-demo.start)/1000);
 if(elapsedReal<4||demo.ended)return;
 const t=Math.min(demo.d.duration,(elapsedReal-4)*60),d=demo.d;
 if(t>=d.duration&&elapsedReal>=4+d.duration/60+4){demo.ended=true;setAutoFrame({state:'idle',demo:true,next:null},false);return}
 const snap=raceRows(d,t);const flag=last(d.status,t)?.[1]||'GREEN';
 const m=replayMeta(d);const frame={state:snap.final?'finishing':'active',demo:true,session:{id:m.id,name:'Race',type:'Race',country:m.country,circuit:m.circuit,start:d.start,year:m.year,title:m.title},kind:'race',flag:snap.final?'CHEQUERED':flag,displayFlag:snap.final?'CHEQUERED':ledReplayFlag(d,t),lap:snap.lap,totalLaps:d.totalLaps,rows:snap.rows,fastest:snap.fastest,elapsed:t,weather:last(d.weather,t),events:d.events.filter(x=>x[0]<=t).slice(-12),controlEvents:d.events.filter(x=>x[0]<=t),checkedAt:new Date().toISOString(),next:null};
 setAutoFrame(frame,false);emitTimingAlert(replayAlertCandidate(d,demo.before,t,'race'),'DEMO · HISTORICAL '+m.year);demo.before=t;
}
function tickAuto(){
 if(mode!=='auto')return;
 if(autoState.demo)tickDemo();else if(!autoState.demoLoading){
  if(autoState.config?.configured&&autoState.config?.unlocked&&Date.now()>=autoState.nextPoll&&!autoState.busy)pollAuto();
  selectAutoFrame();
 }
 if(settings.display&&settings.displayAuto&&!ledAlertActive()&&!$('settingsDialog').open&&!$('followDialog').open&&!$('liveSetupDialog').open&&!$('followDialog').open&&displayRotationDue())advanceDisplay(1,true);
 else renderAuto();
}
function liveSetupMessage(text){$('liveSetupFeedback').textContent=text||''}
function renderLiveSetup(){
 const s=autoState.config;
 $('liveSetupStatus').textContent= s?.configured?(s.unlocked?'Live provider configured · this display is unlocked.':'Live provider configured. Enter your private display access key.'):(autoState.error||'Live provider not configured. The saved calendar and historical test drive work without any credentials.');
 $('unlockLive').disabled=!s?.configured||s.unlocked;$('testLive').disabled=!s?.configured||!s.unlocked;$('lockLive').disabled=!s?.unlocked;
}
async function doLiveSetup(op){
 const epoch=autoEpoch;liveSetupMessage(op==='test'?'Testing authentication…':op==='unlock'?'Unlocking display…':'Locking display…');
 const key=$('displayKey').value; $('displayKey').value='';
 try{const result=await liveRequest(op,op==='unlock'?{accessKey:key}:{});if(epoch!==autoEpoch||mode!=='auto')return;
  if(op==='test'){liveSetupMessage(result.message);return}
  if(op==='unlock'){autoState.config={...autoState.config,unlocked:true};autoState.nextPoll=Date.now();liveSetupMessage('Display unlocked. Automatic session detection is on.');if(!autoState.demo)pollAuto()}
  else{autoEpoch++;autoState.busy=false;autoState.config={...autoState.config,unlocked:false};autoState.queue=[];autoState.latest=null;setAutoFrame(null,false);clearAlert(true);liveSetupMessage('Display locked. Live timing is disabled.')}
 }catch(e){liveSetupMessage(e.message)}
 renderLiveSetup();renderAuto();
}
function autoInfo(){
 const f=autoState.frame,config=autoState.config,stale=autoStale();
 if(autoState.demoLoading)return {badge:'DEMO · LOADING',note:autoState.demoProgress||'Preparing historical race…',stale:false};
 if(autoState.demo){return {badge:'DEMO · '+replayMeta(autoState.demo.d).year,note:autoState.demo.ended?'Historical test drive complete · automatically returned to season mode.':f?.state==='idle'?'Historical test drive · waiting for simulated session…':'Historical test drive · accelerated 60× · no live data',stale:false}}
 if(autoState.error)return {badge:stale?'STALE':'OFFLINE',note:autoState.error,stale};
 if(!config?.configured)return {badge:'AUTO · OFFLINE',note:config?'Live access not configured · saved calendar available · use Test drive to try auto switching.':'Checking live server configuration…',stale:false};
 if(!config.unlocked)return {badge:'LOCKED',note:'Open Live setup and enter your private display access key.',stale:false};
 if(!f&&Number(settings.delay)>0&&autoState.queue.length)return {badge:'BUFFERING',note:'Buffering '+settings.delay+' seconds of timing to avoid broadcast spoilers.',stale:false};
 if(stale)return {badge:'STALE',note:'Timing feed is delayed or unavailable · last snapshot retained.',stale:true};
 if(!f)return {badge:'CHECKING',note:'Checking the current OpenF1 session…',stale:false};
 if(f.state==='idle')return {badge:'AUTO · SEASON',note:'No active session · checking the schedule automatically.',stale:false};
 if(f.state==='waiting')return {badge:'WAITING',note:'Scheduled session detected · awaiting confirmed timing activity.',stale:false};
 return {badge:Number(settings.delay)>0?'DELAYED LIVE':'LIVE TIMING',note:'OpenF1 · '+(settings.delay?settings.delay+'s broadcast buffer · ':'')+'~15s polling'+(f.missing?.length?' · partial data: '+f.missing.join(', '):''),stale:false};
}
function autoDashboardTiming(f){
 const qual=f.kind!=='race',rows=f.rows||[];
 const heads=qual?'<th>POS</th><th>DRIVER</th><th>BEST LAP</th><th>GAP</th>':'<th>POS</th><th>DRIVER</th><th>GAP</th><th class="interval-col">INT.</th><th>TYRE</th><th>PITS</th>';
 const body=rows.map(x=>'<tr class="'+(isDashboardFollowed(x)?'fav':'')+'"><td class="pos">'+displayPos(x)+'</td><td>'+driverCell(x)+'</td>'+(qual?'<td>'+lapTime(x.best)+'</td><td>'+esc(x.position===1?'—':gap(x.gap))+'</td>':'<td>'+esc(x.position===1?'LEADER':gap(x.gap))+'</td><td class="interval-col muted">'+esc(x.position===1?'—':gap(x.interval))+'</td><td>'+displayTyre(x.st,x.lap||1)+'</td><td>'+esc(x.pit??'—')+'</td>')+'</tr>').join('');
 const controls=(f.events||[]).slice(-4).reverse();
 return '<div class="board-grid">'+panel(qual?'Reconstructed best completed laps':'Running order',rows.length+' drivers'+(rows.length>10?' · scroll for full field':''),'<div id="liveGrid" class="grid-scroll" tabindex="0" role="region" aria-label="Full running order, scroll to view all drivers"><table class="leaderboard"><thead><tr>'+heads+'</tr></thead><tbody>'+body+'</tbody></table></div>')+'<aside class="side">'+timingSummaryPanel(rows,qual,f.fastest)+weatherPanel(f.weather,'OPENF1')+panel('Race control','LATEST MESSAGES',controls.length?'<ul class="control-list">'+controls.map(x=>'<li><time>'+time(x[0]).slice(3)+'</time><span class="notice-text">'+esc(x[1])+'</span></li>').join('')+'</ul>':'<div class="empty">Awaiting race control.</div>','race-control')+'</aside></div>';
}
function autoNextCountdown(next){
 if(!next?.start||!Number.isFinite(Date.parse(next.start)))return displayCountdown(data.season||{calendar:[]});
 const s=Math.max(0,Math.floor((Date.parse(next.start)-Date.now())/1000)),units=[[Math.floor(s/86400),'DAYS'],[Math.floor(s/3600)%24,'HRS'],[Math.floor(s/60)%60,'MIN'],[s%60,'SEC']];
 return {next,html:'<div class="display-countdown"><div class="display-countdown-info"><p>'+esc(next.name)+' · '+esc(next.circuit||next.country)+'</p><strong>'+esc(actualDate(next.start))+' UK</strong></div><div class="display-countdown-grid">'+units.map(([n,u])=>'<div><strong>'+String(n).padStart(2,'0')+'</strong><span>'+u+'</span></div>').join('')+'</div><div class="display-countdown-foot">NEXT SCHEDULED SESSION · SUBJECT TO CHANGE</div></div>'}
}
function renderAuto(){
 if(mode!=='auto'||!data.auto||!$('autoStage'))return;
 const f=autoState.frame,info=autoInfo(),has=autoHasSession(),d=data.season,display=settings.display;ensureDisplayPage();$('autoStage').classList.toggle('circuit-stage',display&&displayPage==='map');
 $('sourceBadge').textContent=info.badge;$('autoMeta').textContent=display?info.note:'AUTO / LIVE · '+info.badge;
 $('autoDemo').textContent=autoState.demoLoading?'Cancel download':autoState.demo?'Stop demo':'Test drive';$('autoDemo').classList.toggle('active',!!autoState.demo||!!autoState.demoLoading);if(!display){$('demoPicker').disabled=!!autoState.demoLoading||!!autoState.demo;}
 if(!display){$('autoSub').textContent=autoState.demo?'Historical demonstration · '+replayMeta(autoState.demo.d).year+' '+replayMeta(autoState.demo.d).title:autoState.demoLoading?'Preparing '+selectedRace().title:f?.checkedAt?'Feed checked '+actualDate(f.checkedAt)+' UK':'Automatic session detection';$('autoNotice').textContent=info.note;$('autoNotice').className='auto-notice '+(info.stale||autoState.error?'warning':'');$('autoFoot').textContent=info.badge}
 else{const pages=displayPages();$('displayPageLabel').innerHTML='<strong>'+esc(displayLabels[displayPage])+'</strong><span>'+(pages.indexOf(displayPage)+1)+' / '+pages.length+'</span>';$('displayRotate').textContent=settings.displayAuto?'Auto':'Manual';$('displayRotate').classList.toggle('active',!!settings.displayAuto);$('displayRotate').setAttribute('aria-pressed',String(!!settings.displayAuto))}
 if(display&&isLED()&&$('followPicker'))$('followPicker').hidden=f?.state==='waiting';if(display&&!isLED()&&$('idleFollowPicker'))$('idleFollowPicker').hidden=has;
 if(has){
  const active=['active','finishing'].includes(f.state),flag=info.stale?['STALE','']:f.state==='waiting'?['WAITING','']:fmtFlag[f.flag]||['TIMING',''];const qual=f.kind!=='race';
  setTrackAppearance(info.stale||!active?'NEUTRAL':f.flag,f.state==='finishing');
  $('autoTitle').textContent=f.demo&&f.session.title?f.session.title:(f.session.circuit||f.session.country||'Grand Prix')+' · '+f.session.name;
  $('autoFlag').className='flag '+(display?'display-flag ':'')+flag[1];$('autoFlag').textContent=flag[0];
  $('autoReadoutLabel').textContent=qual?(f.phase?'PHASE':'SESSION'):'LAP';$('autoReadout').innerHTML=qual?(f.phase?'Q'+esc(f.phase):'TIMING'):(f.lap?esc(f.lap)+(f.totalLaps?' <small>/ '+esc(f.totalLaps)+'</small>':''):'—');
  $('autoProgress').style.width=f.totalLaps&&f.lap?Math.min(100,100*f.lap/f.totalLaps)+'%':'0%';
  if(f.state==='waiting'){if(isLED()){paintLED('autoStage',Date.parse(f.session.start)>Date.now()?{page:'countdown',source:autoState.demo?'DEMO':'WAIT',next:f.session}:{page:'leaderboard',source:autoState.demo?'DEMO':'WAIT',title:f.session.circuit,waiting:true});return}$('autoStage').innerHTML=Date.parse(f.session.start)>Date.now()?autoNextCountdown(f.session).html:'<div class="display-empty"><strong>Awaiting session start</strong><p>Automatic timing will appear when the feed confirms activity.</p></div>';return}
  if(!f.rows?.length){if(isLED()){paintLED('autoStage',{page:'leaderboard',source:info.stale?'STALE':autoState.demo?'DEMO':'LIVE',stale:info.stale,title:f.session.circuit,flag:f.displayFlag||f.flag,waiting:true});return}$('autoStage').innerHTML='<div class="display-empty">Awaiting driver timing records.</div>';return}
  const pseudo={weather:f.weather?[f.weather]:[],events:f.events||[]},timeNow=f.elapsed||0;
  const oldGrid=$('liveGrid'),scroll=oldGrid&&oldGrid.dataset?.session===String(f.session.id)?oldGrid.scrollTop||0:0;
  const restoreFollowFocus=document.activeElement?.id==='followPicker';
  if(display&&(isLED()||displayPage==='map'))paintLED('autoStage',ledTiming({circuit:displayPage==='map'?(f.demo?PitWallCircuit.replay(autoState.demo?.d,f.elapsed||0):f.circuit||{status:"MAP UNAVAILABLE"}):null,rows:f.rows,qual,flag:f.displayFlag||f.flag,final:f.state==='finishing',fastest:f.fastest,weather:f.weather,events:f.controlEvents||f.events,title:f.session.circuit||f.session.country,readout:qual?(f.phase?'Q'+f.phase:'SESSION'):(f.lap?'LAP '+f.lap+(f.totalLaps?'/'+f.totalLaps:''):'LAP -'),source:info.stale?'STALE':autoState.demo?'DEMO':Number(settings.delay)>0?'DELAY':'LIVE',stale:info.stale}));
  else $('autoStage').innerHTML=display?(displayPage==='team'?displayFocus(f.rows,qual,pseudo,timeNow):displayPage==='strategy'?displayStrategy(f.rows):displayPage==='control'?displayControl(pseudo,timeNow,f.demo?'RECORDED MESSAGES':'OPENF1 MESSAGES'):displayReplayBoard(f.rows,qual,f.state==='finishing',f.fastest,pseudo,timeNow)):autoDashboardTiming(f);
  if(!display&&$('liveGrid')){$('liveGrid').dataset.session=String(f.session.id);$('liveGrid').scrollTop=scroll}bindFollowPicker(restoreFollowFocus);
 }else{
  setTrackAppearance('NEUTRAL');$('autoTitle').textContent=autoState.demo?(autoState.demo.ended?'Test drive complete':'Awaiting demo session'):(display&&displayPage!=='countdown'?displayLabels[displayPage]:'Between races');
  $('autoFlag').className='flag '+(display?'display-flag':'');$('autoFlag').textContent=autoState.demo?'DEMO':info.badge; $('autoReadoutLabel').textContent='MODE';$('autoReadout').textContent='AUTO';$('autoProgress').style.width='0%';
  const c=displayCountdown(d);
  if(display){if(isLED())paintLED('autoStage',ledSeason(d,c,autoState.demo?'SAVED':info.badge==='LOCKED'?'LOCKED':info.badge.includes('OFFLINE')?'OFFLINE':'SAVED'));else if(displayPage==='countdown')$('autoStage').innerHTML=c.html;else $('autoStage').innerHTML=seasonScreen(d,displayPage,false)}
  else {$('autoStage').innerHTML='<div class="auto-idle-grid">'+c.html+'<section class="panel"><div class="panel-heading"><h2>Saved championship</h2><span class="helper">'+esc(d.standingsDate)+'</span></div>'+displaySeasonBoard(d,'drivers')+'</section><section class="panel">'+seasonScreen(d,'weekend')+'</section><section class="panel">'+seasonScreen(d,'favourites')+'</section></div>';bindFollowPicker(document.activeElement?.id==='followPicker')}
 }
}

let lastTick=performance.now();
async function changeMode(kind){
 const request=++loading;abortRaceLoad();setTrackAppearance('NEUTRAL');if(mode==='auto')stopAuto(); if(run[mode])run[mode].playing=false;mode=kind;settings.lastMode=kind;persistSettings();clearAlert(true);displayPage=kind==='season'||kind==='auto'?'countdown':'leaderboard';displayRotated=Date.now();
 document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-current',b.dataset.mode===mode?'page':'false')});
 $('sourceBadge').textContent=mode==='auto'?'AUTO / LIVE':mode==='season'?'SAVED SEASON DATA':'HISTORICAL REPLAY';
 $('main').innerHTML='<div class="load-state">Loading '+(mode==='season'?'season':'recorded')+' data…</div>';
 try{
  if(kind==='auto'){loadCatalog();await getData('season');if(request!==loading)return;data.auto={};autoLayout();startAuto();return;}
  if(kind==='race'){
   loadCatalog();if(request!==loading)return;
   const m=selectedRace();$('main').innerHTML=(settings.display?'':archivePicker('racePicker','Historical race'))+'<div class="load-state"><p>Loading '+esc(m.year+' '+m.title)+'…</p><p id="archiveProgress" role="status">Preparing recorded timing…</p></div>';if(!settings.display)bindArchivePicker('racePicker',()=>changeMode('race'));
   const controller=new AbortController();raceLoadController=controller;
   try{await getData('race',{signal:controller.signal,progress:message=>{if(request===loading&&$('archiveProgress'))$('archiveProgress').textContent=message}})}finally{if(raceLoadController===controller)raceLoadController=null}
  }else await getData(kind);
  if(request!==loading)return;if(settings.display){displayLayout();renderDisplay()}else if(kind==='season'){seasonLayout();renderSeason()}else{replayLayout();renderReplay()}
 }catch(e){if(request!==loading)return;$('main').innerHTML=(kind==='race'&&!settings.display?archivePicker('racePicker','Historical race'):'')+'<div class="load-state"><p>Could not load '+(kind==='race'?'this recorded race':'saved data')+'.</p><button id="retry" class="primary">Retry</button><p class="muted">'+esc(e.message)+'</p></div>';if(kind==='race'&&!settings.display)bindArchivePicker('racePicker',()=>changeMode('race'));$('retry').onclick=()=>changeMode(kind)}
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>changeMode(b.dataset.mode));document.querySelector('.brand').onclick=e=>{e.preventDefault();changeMode('race')};
function populateSettings(){
 const teamOptions=[...new Set(['McLaren','Ferrari','Mercedes','Red Bull Racing','Williams',...(data.season?.drivers||[]).map(x=>x.team),...followRoster().map(x=>x.team),settings.team].filter(x=>x&&x!=='none'))];
 $('team').innerHTML=teamOptions.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('')+'<option value="none">None</option>';
 for(const k of ['rows','team','brightness','delay','displayStyle','displayRows','nightStart','nightEnd','nightBrightness'])$(k).value=String(settings[k]);
 for(const k of ['keepAwake','autoScroll','displayAuto','raceAlerts','timingAlerts','nightDimming','nightSleep'])$(k).checked=!!settings[k];
 for(const page of Object.keys(rotationDefaults)){
  const select=$('rotation-'+page);
  if(!select.innerHTML)select.innerHTML=rotationOptions.map(n=>'<option value="'+n+'">'+(n===0?'Off':n+' seconds')+'</option>').join('');
  select.value=String(rotationDuration(page));
 }
 $('brightValue').textContent=settings.brightness+'%';$('delayValue').textContent=settings.delay+' s';$('nightValue').textContent=settings.nightBrightness+'%';applyBrightness();
}
$('settings').onclick=()=>{populateSettings();$('settingsDialog').showModal()};
$('followMode').onchange=updateFollowFields;$('followApply').onclick=applyFollowSelection;$('followCancel').onclick=()=>{$('followDialog').close();$('followPicker')?.focus?.({preventScroll:true})};$('followDialog').onclose=()=>{displayRotated=Date.now()};
for(let id of ['rows','team','brightness','delay','keepAwake','autoScroll','displayStyle','displayRows','displayAuto','raceAlerts','timingAlerts','nightDimming','nightStart','nightEnd','nightBrightness','nightSleep']){$(id).addEventListener('input',()=>{settings[id]=['keepAwake','autoScroll','displayAuto','raceAlerts','timingAlerts','nightDimming','nightSleep'].includes(id)?$(id).checked:['brightness','delay','nightBrightness'].includes(id)?Number($(id).value):$(id).value;if(['displayAuto','team'].includes(id))displayRotated=Date.now();if(id==='delay')clearAlert(true);if(id==='displayStyle'){clearAlert(true);displayRotated=Date.now();refreshDisplayAppearance()}populateSettings();save()})}
for(const page of Object.keys(rotationDefaults))$('rotation-'+page).addEventListener('input',()=>{
 const n=Number($('rotation-'+page).value);
 if(rotationOptions.includes(n)){settings.rotationSeconds={...rotationDefaults,...settings.rotationSeconds,[page]:n};displayRotated=Date.now();populateSettings();save()}
});
$('resetSettings').onclick=()=>{settings={...defaults,display:settings.display,lastMode:mode,raceId:settings.raceId};displayRotated=Date.now();refreshDisplayAppearance();populateSettings();save()};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else alert('On iPad Safari, use Share → Add to Home Screen for full-screen display.')}catch{alert('Full screen is unavailable in this browser. Add Pit Wall to your Home Screen instead.')}};
document.addEventListener('keydown',e=>{if(e.code==='Space'&&run[mode]&&!$('settingsDialog').open&&!['BUTTON','INPUT','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();$('play')?.click()}});
setInterval(()=>{const now=performance.now(),dt=Math.max(0,(now-lastTick)/1000);lastTick=now;if(run[mode]?.playing&&data[mode]){const r=run[mode];const before=replayTime(data[mode],r);r.t=Math.min(replayMax(data[mode]),r.t+Math.min(dt,2)*(lapArchive(data[mode])?1/(r.lapSpeed||2):r.speed));const after=replayTime(data[mode],r);if(r.t>=replayMax(data[mode]))r.playing=false;processReplayAlerts(data[mode],before,after,mode);renderReplay()}if(alertExpires&&Date.now()>=alertExpires){clearAlert();if(isLED())renderDisplay()}},300);
setInterval(()=>{applyBrightness();refreshSeasonIfDue();if(mode==='auto'){tickAuto();return}if(settings.display&&data[mode]){if(settings.displayAuto&&!ledAlertActive()&&!$('settingsDialog').open&&!$('followDialog').open&&displayRotationDue())advanceDisplay(1,true);else if(mode==='season'&&['countdown','clock','weekend'].includes(displayPage)||(isLED()||displayPage==='map')&&!run[mode]?.playing)renderDisplay()}else if(mode==='season'&&data.season){renderCountdown();if(Date.now()-lastWeekendRefresh>=60000&&$('seasonWeekend')){lastWeekendRefresh=Date.now();$('seasonWeekend').innerHTML=seasonScreen(data.season,'weekend')}if(settings.autoScroll&&!$('settingsDialog').open&&Date.now()-seasonRotated>15000){seasonPage=['drivers','teams','favourites','podium','results'][(['drivers','teams','favourites','podium','results'].indexOf(seasonPage)+1)%5];seasonRotated=Date.now();renderSeason()}}},1000);
$('display').onclick=()=>toggleDisplay();$('unlockLive').onclick=()=>doLiveSetup('unlock');$('testLive').onclick=()=>doLiveSetup('test');$('lockLive').onclick=()=>doLiveSetup('lock');$('checkLive').onclick=()=>{liveSetupMessage('Checking configuration…');checkConfiguration(true).then(()=>liveSetupMessage('Configuration check complete.'))};
/* Remote pairing is opt-in. Keep the display's selected session and playback local. */
const remoteShared=globalThis.PitWallRemote;
let remoteKey=remoteShared?.getKey('display')||'',remoteBaseline=remoteShared?.snapshot(settings),remotePending={},remoteApplied=0,remoteBusy=false,remoteNext=0,remotePoll=12,remoteEpoch=0,remoteApplying=false;
function remoteStatus(message){if($('remoteLinkStatus'))$('remoteLinkStatus').textContent=message}
function storeRemotePending(){try{localStorage.setItem('pitwall-remote-pending',JSON.stringify(remotePending))}catch{}}
if(remoteKey){try{remotePending=remoteShared.patch(JSON.parse(localStorage.getItem('pitwall-remote-pending')||'{}'))}catch{}}
function recordRemoteChanges(){
 // Startup and older offline-cached versions may not yet have the remote helper.
 if(typeof remoteShared==='undefined'||!remoteShared||!remoteKey||remoteApplying)return;
 const next=remoteShared.snapshot(settings),p=remoteShared.diff(remoteBaseline,next);
 if(['followMode','followTeam','followDrivers'].some(k=>Object.hasOwn(p,k)))for(const k of ['followMode','followTeam','followDrivers'])p[k]=next[k];
 if(Object.keys(p).length){remotePending={...remotePending,...p};storeRemotePending();remoteNext=0}
 remoteBaseline=next;
}
function remoteHeartbeat(){
 const roster=followRoster();
 return {appliedRevision:remoteApplied,mode:mode==='auto'?'Auto / Live':mode==='qual'?'Qualifying':mode==='season'?'Season':'Race replay',page:settings.display?displayLabels[displayPage]:'Dashboard',display:!!settings.display,brightness:nightSleeping()?0:effectiveBrightness(),roster:remoteShared.roster(roster.length?roster:data.season?.drivers||[])};
}
function applyRemoteState(state){
 if(!state?.settings)return;
 const next={...remoteShared.snapshot(state.settings),...remotePending},before=remoteShared.snapshot(settings),changes=remoteShared.diff(before,next);
 remoteApplied=state.revision;
 if(!Object.keys(changes).length){remoteBaseline=next;return}
 remoteApplying=true;
 try{
  Object.assign(settings,next);remoteBaseline=next;
  if(Object.keys(changes).some(k=>['displayAuto','rotationSeconds','followMode','followTeam','followDrivers','team','displayStyle'].includes(k)))displayRotated=Date.now();
  if(changes.displayStyle){clearAlert(true);refreshDisplayAppearance()}
  populateSettings();save();
 }finally{remoteApplying=false}
}
async function syncRemoteDisplay(linkKey){
 if(remoteBusy||!remoteShared||!(linkKey||remoteKey))return;
 const linking=!!linkKey,key=linkKey||remoteKey,epoch=remoteEpoch,sent=linking?{}:remotePending;
 if(!linking)remotePending={};
 remoteBusy=true;remoteNext=Date.now()+remotePoll*1000;
 try{
  const result=await remoteShared.request(linking?'link':'sync',key,linking?{settings:remoteShared.snapshot(settings),display:{...remoteHeartbeat(),appliedRevision:0}}:{patch:sent,display:remoteHeartbeat()});
  if(epoch!==remoteEpoch)return;
  if(linking){remoteKey=key;remoteShared.setKey('display',key);remotePending={};$('remoteKey').value=''}
  remotePoll=result.pollSeconds||12;applyRemoteState(result.state);storeRemotePending();
  remoteStatus('Linked · phone settings synced');remoteNext=Date.now()+remotePoll*1000;
 }catch(e){
  if(epoch!==remoteEpoch)return;
  if(!linking){remotePending={...sent,...remotePending};storeRemotePending()}
  remoteStatus((linking?'Could not link: ': 'Link unavailable: ')+e.message);remoteNext=Date.now()+Math.max(12,remotePoll)*1000;
 }finally{remoteBusy=false}
}
if(remoteShared){
 $('linkRemote').onclick=()=>{const key=$('remoteKey').value.trim();if(!key){remoteStatus('Enter your private pairing key.');return}if(key.length<24){remoteStatus('The pairing key must have at least 24 characters.');return}if(remoteBusy){remoteStatus('Please wait for the current sync.');return}remoteStatus('Connecting…');syncRemoteDisplay(key)};
 $('unlinkRemote').onclick=()=>{remoteEpoch++;remoteKey='';remoteShared.setKey('display','');remotePending={};storeRemotePending();remoteApplied=0;remoteStatus('Not linked · settings stay on this display')};
 if(remoteKey)remoteStatus('Linked · reconnecting…');
 setInterval(()=>{if(remoteKey&&Date.now()>=remoteNext)syncRemoteDisplay()},1000);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&remoteKey)remoteNext=0});
}
populateSettings();applyBrightness();syncWake();updateDisplayToggle();changeMode(['race','qual','season','auto'].includes(settings.lastMode)?settings.lastMode:'race');
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
