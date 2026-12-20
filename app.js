const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const last=(a,t)=>{let l=0,r=a?.length??0;while(l<r){const m=(l+r)>>1;if(a[m][0]<=t)l=m+1;else r=m}return l?a[l-1]:null};
const time=s=>{s=Math.max(0,Math.floor(s));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':')};
const lapTime=s=>finite(s)?Math.floor(s/60)+':'+(s%60).toFixed(3).padStart(6,'0'):'—';
const gap=v=>typeof v==='string'?v:finite(v)?(v===0?'0.000':'+'+Math.abs(v).toFixed(3)):'—';
const actualDate=x=>new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}).format(new Date(x));
const defaults={rows:'10',team:'McLaren',brightness:100,delay:0,keepAwake:false,autoScroll:false,display:false,displayRows:'5',displayAuto:true,displaySeconds:15,raceAlerts:true,nightDimming:true,nightStart:'22:00',nightEnd:'07:00',nightBrightness:35,lastMode:'race'};
let settings={...defaults};try{settings={...settings,...JSON.parse(localStorage.getItem('pitwall-v1-settings')||'{}')}}catch{}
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
async function getData(kind){if(data[kind])return data[kind];let r=await fetch('data/'+kind+'.json');if(!r.ok)throw Error('Data file unavailable ('+r.status+')');return data[kind]=await r.json()}
function persistSettings(){try{localStorage.setItem('pitwall-v1-settings',JSON.stringify(settings))}catch{}}
function save(){persistSettings();applyBrightness();if(!settings.raceAlerts)clearAlert();if(settings.display){ensureDisplayPage();renderDisplay()}else if(mode==='season')renderSeason();else if(data[mode])renderReplay();syncWake()}
function clockMinutes(value){const m=/^(\d{2}):(\d{2})$/.exec(value||'');return m&&Number(m[1])<24&&Number(m[2])<60?Number(m[1])*60+Number(m[2]):null}
function isNightAt(date,opts=settings){const a=clockMinutes(opts.nightStart),b=clockMinutes(opts.nightEnd);if(!opts.nightDimming||a===null||b===null||a===b)return false;const n=date.getHours()*60+date.getMinutes();return a<b?n>=a&&n<b:n>=a||n<b}
function effectiveBrightness(date=new Date(),opts=settings){const manual=Math.max(15,Math.min(100,Number(opts.brightness)||100));return isNightAt(date,opts)?Math.min(manual,Math.max(15,Math.min(100,Number(opts.nightBrightness)||35))):manual}
function applyBrightness(){const night=isNightAt(new Date()),level=effectiveBrightness();$('dim').style.opacity=(100-level)/100;$('brightnessStatus').textContent=(night?'Night schedule active':'Day brightness')+' · '+level+'% effective'}

async function syncWake(){try{if(settings.keepAwake&&'wakeLock'in navigator&&document.visibilityState==='visible'&&!wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>wakeLock=null)}else if(!settings.keepAwake&&wakeLock){await wakeLock.release();wakeLock=null}}catch{}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncWake()});
function panel(title,helper,body,klass=''){return '<section class="panel '+klass+'"><div class="panel-heading"><h2>'+title+'</h2><span class="helper">'+helper+'</span></div>'+body+'</section>'}
function replayLayout(){
 const qual=mode==='qual';
 $('main').innerHTML='<section class="session"><div><p class="eyebrow">SILVERSTONE · '+(qual?'05':'06')+' JUL 2025 · RECORDED TIMING</p><h1>British Grand Prix</h1><div class="subline">'+(qual?'Qualifying replay':'Race replay')+' · Actual historical feed</div></div><div class="session-status"><div class="lap-block"><p class="eyebrow">'+(qual?'QUALIFYING PHASE':'RACE PROGRESS')+'</p><div id="lap" class="lap-number">—</div></div><span id="flag" class="flag">WAITING</span></div></section><div class="progress-bar"><span id="progress" style="width:0%"></span></div><div class="board-grid"><section class="panel"><div class="panel-heading"><h2 id="leaderTitle">'+(qual?'Qualifying classification':'Running order')+'</h2><span class="helper" id="leaderNote">Recorded data</span></div><div id="board"></div></section><aside class="side" id="side"></aside></div><section class="replay-controls" aria-label="Replay controls"><button id="play" class="primary">▶ Play</button><button class="secondary" id="restart" title="Restart replay">↺ Restart</button><button class="secondary" id="skipBack" title="Back 30 seconds">−30s</button><button class="secondary" id="skipForward" title="Forward 30 seconds">+30s</button><select id="speed" class="speed" aria-label="Replay speed">'+speedList.map(s=>'<option value="'+s+'">'+s+'×</option>').join('')+'</select><div class="timeline"><div class="replay-time"><strong id="elapsed">00:00:00</strong> / <span id="total">00:00:00</span></div><input id="seek" type="range" min="0" value="0" step="1" aria-label="Replay timeline"></div></section>';
 bindReplayControls();
}
function bindReplayControls(){
 const state=run[mode];$('speed').value=String(state.speed);
 $('play').onclick=()=>{if(state.t>=data[mode].duration+settings.delay){state.t=0;clearAlert(true)};state.playing=!state.playing;lastTick=performance.now();renderReplay()};
 if($('restart'))$('restart').onclick=()=>{state.t=0;state.playing=false;clearAlert(true);renderReplay()};
 if($('skipBack'))$('skipBack').onclick=()=>{state.t=Math.max(0,state.t-30);clearAlert(true);renderReplay()};
 if($('skipForward'))$('skipForward').onclick=()=>{state.t=Math.min(data[mode].duration+settings.delay,state.t+30);clearAlert(true);renderReplay()};
 $('speed').onchange=e=>{state.speed=Number(e.target.value);lastTick=performance.now()};
 $('seek').oninput=e=>{state.t=Number(e.target.value);clearAlert(true);renderReplay()};
 $('seek').max=String(data[mode].duration+settings.delay);
}
function raceRows(d,t){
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
function focusPanel(rows,qual){
 if(settings.team==='none')return '';
 const f=rows.filter(isFav);if(!f.length)return panel(esc(settings.team),'TEAM FOCUS','<div class="empty">No drivers in this phase.</div>','focus-card');
 return panel(esc(settings.team),'TEAM FOCUS','<div class="focus-content">'+f.slice(0,2).map(x=>'<div class="focus-driver"><div class="name" style="--team:'+teamColor(x.color)+'">'+esc(x.code)+' <span class="driver-number">#'+x.n+'</span></div><div class="focus-position">'+(x.position&&x.position<99?'P'+x.position:'—')+'</div><div class="focus-gap">'+esc(qual?lapTime(x.best):x.status|| (x.position===1?'LEADER':gap(x.gap)))+'</div><div class="focus-extra">'+(qual?'Best lap':(x.st?esc(x.st[2])+' · ':'')+x.pit+' pit '+(x.pit===1?'stop':'stops'))+'</div></div>').join('')+'</div>','focus-card');
}
function renderReplay(){
 if(settings.display){renderDisplay();return}
 if(!data[mode]||!$('board'))return;
 const d=data[mode],r=run[mode],qual=mode==='qual',t=Math.max(0,Math.min(d.duration,r.t-settings.delay)),f=last(d.status,t)?.[1]||'GREEN';
 const {rows,lap,fastest,phase,final}=qual?qualRows(d,t):raceRows(d,t);
 setTrackAppearance(f,final);const flag=fmtFlag[f]||['TIMING',''];$('flag').className='flag '+flag[1];$('flag').textContent=flag[0];
 $('lap').innerHTML=qual?'Q'+phase+' <small>/ 3</small>':lap+' <small>/ '+d.totalLaps+'</small>';
 $('progress').style.width=(qual?t/d.duration:lap/d.totalLaps)*100+'%';
 $('leaderTitle').textContent=final?'Final classification':qual?'Q'+phase+' timing':'Running order';
 $('leaderNote').textContent=final?'Published session result':qual?'Reconstructed best completed laps':'Recorded timing · gaps to leader';
 const limit=Math.max(5,Math.min(20,Number(settings.rows)||10));
 let heads=qual?'<th>POS</th><th>DRIVER</th><th>BEST LAP</th><th>GAP</th>':'<th>POS</th><th>DRIVER</th><th>GAP</th><th class="interval-col">INT.</th><th>TYRE</th><th>PITS</th>';
 let rowHtml=rows.slice(0,limit).map((x,i)=>{
  let classes=[isFav(x)?'fav':'',qual&&!final&&((phase===1&&i===15)||(phase===2&&i===10))?'elimination':''].join(' ');
  let cells=qual?'<td class="'+(fastest?.n===x.n?'best':'')+'">'+lapTime(x.best)+'</td><td>'+ esc(i===0&&finite(x.best)?'—':gap(x.gap))+'</td>':'<td>'+esc(x.status||(x.position===1?'LEADER':gap(x.gap)))+'</td><td class="interval-col muted">'+(x.position===1||final?'—':esc(gap(x.interval)))+'</td><td>'+tire(x.st,x.lap)+'</td><td>'+x.pit+'</td>';
  return '<tr class="'+classes+'"><td class="pos">'+(x.position&&x.position<99?x.position:'—')+'</td><td>'+driverCell(x)+'</td>'+cells+'</tr>';
 }).join('');
 $('board').innerHTML='<table class="leaderboard"><thead><tr>'+heads+'</tr></thead><tbody>'+rowHtml+'</tbody></table>';
 const weather=last(d.weather,t);const metric=(label,value,small=false)=>'<div class="metric"><div class="label">'+label+'</div><div class="value '+(small?'small':'')+'">'+value+'</div></div>';
 const track=panel('Track conditions','AT '+time(t),'<div class="track-content">'+metric('Air',weather?Math.round(weather[1])+'°':'—')+metric('Track',weather?Math.round(weather[2])+'°':'—')+metric('Rain',weather?(weather[3]?'WET':'DRY'):'—',true)+'</div>');
 const fast=panel(qual?'Fastest in Q'+phase:'Fastest completed lap','', '<div class="fastest-content"><span>'+ (fastest?esc(fastest.code):'No completed lap')+'</span><strong>'+lapTime(fastest?.best)+'</strong></div>');
 let events=d.events.filter(x=>x[0]<=t).slice(-4).reverse();
 const control=panel('Race control','LATEST MESSAGES',events.length?'<ul class="control-list">'+events.map(x=>'<li><time>'+time(x[0]).slice(3)+'</time><span class="notice-text">'+esc(x[1])+'</span></li>').join('')+'</ul>':'<div class="empty">Awaiting race-control messages.</div>','race-control');
 $('side').innerHTML=focusPanel(rows,qual)+track+fast+control;
 $('play').textContent=r.playing?'Ⅱ Pause':r.t>=d.duration+settings.delay?'↺ Replay':'▶ Play';$('seek').max=d.duration+settings.delay;$('seek').value=Math.floor(r.t);$('elapsed').textContent=time(t);$('total').textContent=time(d.duration);
}
function seasonLayout(){
 $('main').innerHTML='<section class="session"><div><p class="eyebrow">SEASON OVERVIEW</p><h1>Between races</h1><div class="subline">Calendar and championship standings · OpenF1 snapshot</div></div><div class="session-status"><span class="flag">OFF-SEASON</span></div></section><div class="season-layout"><section><div id="countdownPanel" class="panel countdown-panel"></div><div class="panel"><div class="panel-heading"><h2>Upcoming Grands Prix</h2><span class="helper">UK LOCAL TIME</span></div><div id="calendar"></div></div></section><section class="panel"><div class="panel-heading"><div><h2 id="seasonTitle">Championship</h2><div class="subline" id="seasonDate"></div></div></div><div class="panel-heading season-nav"><button data-page="drivers">Drivers</button><button data-page="teams">Constructors</button><button data-page="results">Last race</button></div><div id="seasonTable"></div></section></div><div class="season-note">Schedule and results are a snapshot retrieved 20 December 2026; future sessions can change. Historical classification and replay are separate. No current live session is connected.</div>';
 document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{seasonPage=b.dataset.page;seasonRotated=Date.now();renderSeason()})
}
function renderCountdown(){
 if(settings.display)return;
 if(mode!=='season'||!data.season||!$('countdownPanel'))return;
 const now=Date.now();const future=data.season.calendar.filter(x=>new Date(x.date).getTime()>now);
 const next=future[0];
 if(!next){$('countdownPanel').innerHTML='<p class="eyebrow">NEXT GRAND PRIX</p><h2>Calendar update required</h2><p class="muted">No future races in this saved snapshot.</p>';return}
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
 document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===seasonPage));
 const arr=(seasonPage==='teams'?d.teams:seasonPage==='results'?d.lastResults:d.drivers).slice().sort((a,b)=>a.pos-b.pos).slice(0,Number(settings.rows));
 let final=seasonPage==='results',teams=seasonPage==='teams';
 $('seasonTitle').textContent=teams?'Constructors’ championship':final?'Latest completed race':'Drivers’ championship';
 $('seasonTable').innerHTML='<table class="leaderboard"><thead><tr><th>POS</th><th>'+(teams?'TEAM':'DRIVER')+'</th><th>'+(final?'RESULT':'POINTS')+'</th></tr></thead><tbody>'+arr.map(x=>'<tr class="'+(isFav(x)||teams&&settings.team===x.name?'fav':'')+'"><td class="pos">'+x.pos+'</td><td>'+(teams?'<strong>'+esc(x.name)+'</strong>':driverCell(x))+'</td><td>'+(final?esc(x.dsq?'DSQ':x.dns?'DNS':x.dnf?'DNF':x.pos===1?'WINNER':gap(x.gap)):esc(x.points))+'</td></tr>').join('')+'</tbody></table>';
}
/* Dedicated display: views rotate within the currently selected context. */
const displayLabels={leaderboard:'Leaderboard',team:'Team focus',control:'Race control',countdown:'Next Grand Prix',drivers:'Drivers’ standings',teams:'Constructors’ standings',results:'Latest race'};
function replayTime(d,r){return Math.max(0,Math.min(d.duration,r.t-Number(settings.delay||0)))}
function displayPages(){
 if(mode==='season')return ['countdown','drivers','teams','results'];
 return settings.team==='none'?['leaderboard','control']:['leaderboard','team','control'];
}
function ensureDisplayPage(){const pages=displayPages();if(!pages.includes(displayPage))displayPage=pages[0];return pages}
function updateDisplayToggle(){
 document.body.classList.toggle('display-mode',!!settings.display);
 $('display').textContent=settings.display?'Dashboard':'Display';
 $('display').setAttribute('aria-pressed',String(!!settings.display));
 $('display').title=settings.display?'Return to detailed dashboard':'Switch to dedicated display mode';
}
function toggleDisplay(){
 settings.display=!settings.display;persistSettings();updateDisplayToggle();
 displayRotated=Date.now();ensureDisplayPage();
 if(!data[mode])return;
 if(settings.display){displayLayout();renderDisplay()}
 else if(mode==='season'){seasonLayout();renderSeason()}
 else{replayLayout();renderReplay()}
}
function advanceDisplay(dir=1){
 const pages=ensureDisplayPage();displayPage=pages[(pages.indexOf(displayPage)+dir+pages.length)%pages.length];
 displayRotated=Date.now();renderDisplay();
}
function displayLayout(){
 const season=mode==='season',qual=mode==='qual';
 const playback=season?'':'<div class="display-playback"><button id="play" class="primary">▶ Play</button><button id="restart" class="display-small" aria-label="Restart replay" title="Restart replay">↺</button><select id="speed" aria-label="Replay speed">'+speedList.map(s=>'<option value="'+s+'">'+s+'×</option>').join('')+'</select><div class="display-timeline"><input id="seek" type="range" min="0" value="0" step="1" aria-label="Replay timeline"><div class="replay-time"><strong id="elapsed">00:00:00</strong> / <span id="total">00:00:00</span></div></div></div>';
 $('main').innerHTML='<section class="display-shell" aria-label="Dedicated display"><div class="display-header"><div class="display-title-group"><div class="display-kicker" id="displayMeta">'+(season?'SAVED SEASON DATA':'SILVERSTONE · JULY 2025 · REPLAY')+'</div><h1 id="displayTitle">'+(season?'Season overview':'British Grand Prix')+'</h1></div><div class="display-header-right"><div class="display-readout"><span id="displayReadoutLabel">'+(season?'SEASON':qual?'PHASE':'LAP')+'</span><strong id="displayReadout">—</strong></div><span class="flag display-flag" id="displayFlag">'+(season?'SAVED DATA':'WAITING')+'</span></div></div><div class="display-progress"><span id="displayProgress"></span></div><div id="displayStage" class="display-stage"></div><div class="display-bar"><div class="display-view-controls"><button id="displayPrev" class="display-small" title="Previous display" aria-label="Previous display">‹</button><div class="display-page" id="displayPageLabel"></div><button id="displayNext" class="display-small" title="Next display" aria-label="Next display">›</button><button id="displayRotate" class="display-small" aria-pressed="true" title="Toggle automatic rotation">Auto</button></div>'+playback+'</div></section>';
 $('displayPrev').onclick=()=>advanceDisplay(-1);$('displayNext').onclick=()=>advanceDisplay(1);
 $('displayRotate').onclick=()=>{settings.displayAuto=!settings.displayAuto;displayRotated=Date.now();persistSettings();renderDisplay()};
 if(!season)bindReplayControls();
}
function displayPos(x){return x.position&&x.position<99?x.position:'—'}
function displayMetric(label,value,note=''){return '<div class="display-metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong>'+(note?'<small>'+esc(note)+'</small>':'')+'</div>'}
function displayTrack(d,t,fastest){
 const w=last(d.weather,t);
 const weather=w?(w[3]?'WET':'DRY'):'—';
 return '<div class="display-metric-stack">'+displayMetric('Fastest lap',lapTime(fastest?.best),fastest?.code||'No completed lap')+displayMetric('Track',w?Math.round(w[2])+'°':'—',weather)+displayMetric('Air',w?Math.round(w[1])+'°':'—')+'</div>'
}
function displayTyre(s,lap){return s?tire(s,lap):'<span class="muted">—</span>'}
function displayReplayBoard(rows,qual,final,fastest,d,t){
 const limit=[5,8,10].includes(Number(settings.displayRows))?Number(settings.displayRows):5;
 const chosen=rows.slice(0,limit);
 const table='<div class="display-order '+(limit>5?'dense':'')+'" style="--rows:'+limit+'"><div class="display-order-head"><span>POS</span><span>DRIVER</span><span>'+(qual?'BEST LAP':'GAP')+'</span><span>'+(qual?'GAP':'TYRE')+'</span></div>'+chosen.map(x=>'<div class="display-order-row '+(isFav(x)?'display-fav':'')+'"><span class="display-position">'+displayPos(x)+'</span><span class="display-driver" style="--team:'+teamColor(x.color)+'"><i></i>'+esc(x.code)+'</span><span class="display-value '+(qual&&fastest?.n===x.n?'best':'')+'">'+esc(qual?lapTime(x.best):x.status||(x.position===1?'LEADER':gap(x.gap)))+'</span><span class="display-tyre-value">'+(qual?esc(x.position===1?'—':gap(x.gap)):displayTyre(x.st,x.lap))+'</span></div>').join('')+'</div>';
 return '<div class="display-leader-grid">'+table+displayTrack(d,t,fastest)+'</div>';
}
function displayFocus(rows,qual,d,t){
 const f=rows.filter(isFav).slice(0,2);
 if(!f.length)return '<div class="display-empty"><strong>'+esc(settings.team)+'</strong><p>No drivers in this phase.</p></div>';
 const cards=f.map(x=>{
  const pos=displayPos(x);
  return '<article class="display-driver-card" style="--team:'+teamColor(x.color)+'"><div class="display-driver-name"><span>'+esc(x.code)+'</span><small>#'+esc(x.n)+'</small></div><div class="display-big-position">'+(pos==='—'?'—':'P'+pos)+'</div><div class="display-focus-gap">'+esc(qual?lapTime(x.best):x.status||(x.position===1?'LEADER':gap(x.gap)))+'</div><div class="display-focus-details">'+(qual?'<span>BEST LAP</span>':'<div>'+displayTyre(x.st,x.lap)+' <span>'+esc(x.st?.[2]||'TYRE')+'</span></div><div><strong>'+x.pit+'</strong><span>'+(x.pit===1?'PIT STOP':'PIT STOPS')+'</span></div>')+'</div></article>'
 }).join('');
 return '<div class="display-team-view"><div class="display-view-heading"><span>'+esc(settings.team)+'</span><span>'+ (qual?'QUALIFYING':'TEAM TIMING')+'</span></div><div class="display-driver-grid">'+cards+'</div></div>'
}
function displayControl(d,t){
 const events=d.events.filter(x=>x[0]<=t).slice(-4).reverse();
 return '<div class="display-control"><div class="display-view-heading"><span>Race control</span><span>RECORDED MESSAGES</span></div>'+(events.length?events.map(x=>'<div class="display-control-row"><time>'+time(x[0]).slice(3)+'</time><span>'+esc(x[1])+'</span></div>').join(''):'<div class="display-empty">Awaiting race control messages</div>')+'</div>';
}
function displaySeasonBoard(d,page){
 const teams=page==='teams',final=page==='results',limit=[5,8,10].includes(Number(settings.displayRows))?Number(settings.displayRows):5;
 const rows=(teams?d.teams:final?d.lastResults:d.drivers).slice().sort((a,b)=>a.pos-b.pos).slice(0,limit);
 return '<div class="display-season-order '+(limit>5?'dense':'')+'" style="--rows:'+limit+'"><div class="display-season-head"><span>POS</span><span>'+(teams?'TEAM':'DRIVER')+'</span><span>'+(final?'RESULT':'POINTS')+'</span></div>'+rows.map(x=>'<div class="display-season-row '+((teams?settings.team===x.name:isFav(x))?'display-fav':'')+'"><span class="display-position">'+esc(x.pos)+'</span><span class="display-driver" style="--team:'+teamColor(x.color)+'"><i></i>'+esc(teams?x.name:x.code)+'</span><span class="display-value">'+esc(final?(x.dsq?'DSQ':x.dns?'DNS':x.dnf?'DNF':x.pos===1?'WINNER':gap(x.gap)):x.points)+'</span></div>').join('')+'</div>';
}
function displayCountdown(d,now=Date.now()){
 const future=d.calendar.filter(x=>new Date(x.date).getTime()>now),next=future[0];
 if(!next)return {next:null,html:'<div class="display-empty"><strong>Calendar update required</strong><p>No upcoming race in the saved schedule.</p></div>'};
 const sec=Math.max(0,Math.floor((new Date(next.date).getTime()-now)/1000));
 const units=[[Math.floor(sec/86400),'DAYS'],[Math.floor(sec/3600)%24,'HRS'],[Math.floor(sec/60)%60,'MIN'],[sec%60,'SEC']];
 return {next,html:'<div class="display-countdown"><div class="display-countdown-info"><p>'+esc(next.circuit)+'</p><strong>'+esc(actualDate(next.date))+' UK</strong></div><div class="display-countdown-grid">'+units.map(([v,u])=>'<div><strong>'+String(v).padStart(2,'0')+'</strong><span>'+u+'</span></div>').join('')+'</div><div class="display-countdown-foot">RACE START COUNTDOWN · SAVED CALENDAR</div></div>'}
}
function renderDisplay(){
 if(!settings.display||!data[mode]||!$('displayStage'))return;
 const pages=ensureDisplayPage(),d=data[mode],season=mode==='season',qual=mode==='qual';
 $('displayPageLabel').innerHTML='<strong>'+esc(displayLabels[displayPage])+'</strong><span>'+(pages.indexOf(displayPage)+1)+' / '+pages.length+'</span>';
 $('displayRotate').textContent=settings.displayAuto?'Auto':'Manual';$('displayRotate').classList.toggle('active',!!settings.displayAuto);$('displayRotate').setAttribute('aria-pressed',String(!!settings.displayAuto));
 if(season){
  setTrackAppearance('NEUTRAL');
  $('displayMeta').textContent='SAVED DATA · '+d.standingsDate;
  $('displayReadoutLabel').textContent='MODE';$('displayReadout').textContent='SEASON';$('displayFlag').className='flag display-flag';$('displayFlag').textContent='SNAPSHOT';$('displayProgress').style.width='0%';
  if(displayPage==='countdown'){const c=displayCountdown(d);$('displayTitle').textContent=c.next?c.next.country:'Next Grand Prix';$('displayMeta').textContent='NEXT GRAND PRIX · SAVED CALENDAR';$('displayReadoutLabel').textContent='SEASON';$('displayReadout').textContent=c.next?String(c.next.year):'—';$('displayStage').innerHTML=c.html}
  else{$('displayTitle').textContent=displayLabels[displayPage];$('displayMeta').textContent=d.standingsEvent+' · '+d.standingsDate+' · SAVED DATA';$('displayStage').innerHTML=displaySeasonBoard(d,displayPage)}
  return;
 }
 const r=run[mode],t=replayTime(d,r),snapshot=qual?qualRows(d,t):raceRows(d,t),f=last(d.status,t)?.[1]||'GREEN',flag=fmtFlag[f]||['TIMING',''];
 setTrackAppearance(f,snapshot.final);
 $('displayTitle').textContent=snapshot.final?'British Grand Prix · Result':'British Grand Prix';
 $('displayMeta').textContent='SILVERSTONE · '+(qual?'QUALIFYING':'RACE')+' REPLAY · JUL 2025';
 $('displayReadoutLabel').textContent=qual?'PHASE':'LAP';
 $('displayReadout').innerHTML=qual?'Q'+snapshot.phase+' <small>/ 3</small>':snapshot.lap+' <small>/ '+d.totalLaps+'</small>';
 $('displayFlag').className='flag display-flag '+flag[1];$('displayFlag').textContent=flag[0];
 $('displayProgress').style.width=(qual?t/d.duration:snapshot.lap/d.totalLaps)*100+'%';
 $('displayStage').innerHTML=displayPage==='team'?displayFocus(snapshot.rows,qual,d,t):displayPage==='control'?displayControl(d,t):displayReplayBoard(snapshot.rows,qual,snapshot.final,snapshot.fastest,d,t);
 $('play').textContent=r.playing?'Ⅱ Pause':r.t>=d.duration+settings.delay?'↺ Replay':'▶ Play';$('seek').max=d.duration+settings.delay;$('seek').value=Math.floor(r.t);$('elapsed').textContent=time(t);$('total').textContent=time(d.duration);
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
 const leader=changes.find(x=>x.b===1),fav=changes.filter(x=>x.team===favourite).sort((a,b)=>Math.abs(b.a-b.b)-Math.abs(a.a-a.b))[0],top=changes.filter(x=>x.b<x.a&&x.b<=5).sort((a,b)=>a.b-b.b)[0];
 const x=leader||fav||top;
 if(!x)return null;
 return {title:x.code+' · P'+x.a+' → P'+x.b,detail:x.b===1?'New race leader':'Recorded position change'+(x.team===favourite?' · '+x.team:''),style:'position',priority:1};
}
function clearAlert(resetCooldown=false){alertExpires=0;alertPriority=0;if(resetCooldown)lastPositionAlert=0;const alert=$('raceAlert');alert.hidden=true;alert.innerHTML=''}
function processReplayAlerts(d,before,after,kind){
 if(!settings.raceAlerts||after<=before)return;
 const candidate=detectReplayAlert(d,before,after,kind,settings.team),now=Date.now();
 if(!candidate||alertExpires>now&&candidate.priority<alertPriority||candidate.priority===1&&now-lastPositionAlert<5000)return;
 if(candidate.priority===1)lastPositionAlert=now;
 const alert=$('raceAlert');alert.className='race-alert alert-'+candidate.style;alert.innerHTML='<span class="alert-kicker">HISTORICAL REPLAY</span><strong>'+esc(candidate.title)+'</strong><span class="alert-detail">'+esc(candidate.detail)+'</span>';alert.hidden=false;alertExpires=now+(candidate.priority>=2?5200:4000);alertPriority=candidate.priority;
}

let lastTick=performance.now();
async function changeMode(kind){
 const request=++loading;setTrackAppearance('NEUTRAL'); if(run[mode])run[mode].playing=false;mode=kind;settings.lastMode=kind;persistSettings();clearAlert(true);displayPage=kind==='season'?'countdown':'leaderboard';displayRotated=Date.now();
 document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-current',b.dataset.mode===mode?'page':'false')});
 $('sourceBadge').textContent=mode==='season'?'SAVED SEASON DATA':'HISTORICAL REPLAY';
 $('main').innerHTML='<div class="load-state">Loading '+(mode==='season'?'season':'recorded')+' data…</div>';
 try{await getData(kind);if(request!==loading)return;if(settings.display){displayLayout();renderDisplay()}else if(kind==='season'){seasonLayout();renderSeason()}else{replayLayout();renderReplay()}}catch(e){if(request===loading)$('main').innerHTML='<div class="load-state"><p>Could not load saved data.</p><button id="retry" class="primary">Retry</button><p class="muted">'+esc(e.message)+'</p></div>';if($('retry'))$('retry').onclick=()=>changeMode(kind)}
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>changeMode(b.dataset.mode));document.querySelector('.brand').onclick=e=>{e.preventDefault();changeMode('race')};
function populateSettings(){
 for(const k of ['rows','team','brightness','delay','displayRows','displaySeconds','nightStart','nightEnd','nightBrightness'])$(k).value=String(settings[k]);
 for(const k of ['keepAwake','autoScroll','displayAuto','raceAlerts','nightDimming'])$(k).checked=!!settings[k];
 $('brightValue').textContent=settings.brightness+'%';$('delayValue').textContent=settings.delay+' s';$('nightValue').textContent=settings.nightBrightness+'%';applyBrightness();
}
$('settings').onclick=()=>{populateSettings();$('settingsDialog').showModal()};
for(let id of ['rows','team','brightness','delay','keepAwake','autoScroll','displayRows','displayAuto','displaySeconds','raceAlerts','nightDimming','nightStart','nightEnd','nightBrightness']){$(id).addEventListener('input',()=>{settings[id]=['keepAwake','autoScroll','displayAuto','raceAlerts','nightDimming'].includes(id)?$(id).checked:['brightness','delay','displaySeconds','nightBrightness'].includes(id)?Number($(id).value):$(id).value;if(['displayAuto','displaySeconds','team'].includes(id))displayRotated=Date.now();populateSettings();save()})}
$('resetSettings').onclick=()=>{settings={...defaults,display:settings.display,lastMode:mode};displayRotated=Date.now();populateSettings();save()};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else alert('On iPad Safari, use Share → Add to Home Screen for full-screen display.')}catch{alert('Full screen is unavailable in this browser. Add Pit Wall to your Home Screen instead.')}};
document.addEventListener('keydown',e=>{if(e.code==='Space'&&run[mode]&&!$('settingsDialog').open&&!['BUTTON','INPUT','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();$('play')?.click()}});
setInterval(()=>{const now=performance.now(),dt=Math.max(0,(now-lastTick)/1000);lastTick=now;if(run[mode]?.playing&&data[mode]){const r=run[mode];const before=replayTime(data[mode],r);r.t=Math.min(data[mode].duration+settings.delay,r.t+Math.min(dt,2)*r.speed);const after=replayTime(data[mode],r);if(r.t>=data[mode].duration+settings.delay)r.playing=false;processReplayAlerts(data[mode],before,after,mode);renderReplay()}if(alertExpires&&Date.now()>=alertExpires)clearAlert()},300);
setInterval(()=>{applyBrightness();if(settings.display&&data[mode]){if(settings.displayAuto&&!$('settingsDialog').open&&Date.now()-displayRotated>=Number(settings.displaySeconds)*1000)advanceDisplay(1);else if(mode==='season'&&displayPage==='countdown')renderDisplay()}else if(mode==='season'&&data.season){renderCountdown();if(settings.autoScroll&&!$('settingsDialog').open&&Date.now()-seasonRotated>15000){seasonPage=['drivers','teams','results'][(['drivers','teams','results'].indexOf(seasonPage)+1)%3];seasonRotated=Date.now();renderSeason()}}},1000);
$('display').onclick=()=>toggleDisplay();
populateSettings();applyBrightness();syncWake();updateDisplayToggle();changeMode(['race','qual','season'].includes(settings.lastMode)?settings.lastMode:'race');
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
