/* Dependency-free data and rendering logic smoke tests. Run: node tests/replay-test.cjs */
const {readFileSync}=require('node:fs');const path=require('node:path');const vm=require('node:vm');const assert=require('node:assert/strict');
const root=path.join(__dirname,'..');const elements={};
const el=id=>elements[id]??=( {id,value:'',innerHTML:'',textContent:'',style:{},dataset:{},scrollTop:0,checked:false,open:false,classList:{toggle(){}},addEventListener(type,fn){this['on'+type]=fn},setAttribute(k,v){this[k]=v},showModal(){this.open=true},close(){this.open=false},focus(){}} );
const storage=new Map(), intervals=[],archiveRequests=[];let elapsedPerf=0;
const context=vm.createContext({console,Date,Intl,Map,Number,Math,JSON,Array,String,AbortController,setTimeout,performance:{now:()=>elapsedPerf},setInterval:fn=>{intervals.push(fn);return intervals.length},alert(){},
document:{body:{dataset:{},classList:{toggle(){}}},getElementById:el,querySelectorAll:()=>[],querySelector:()=>el('brand'),addEventListener(){},visibilityState:'visible',documentElement:{},activeElement:{tagName:'BODY'}},
localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},navigator:{},location:{protocol:'http:'},
fetch:async url=>{if(url.includes('archive.json')){archiveRequests.push(url);return{ok:false,status:404}}return{ok:true,json:async()=>url.startsWith('/api/live')?{configured:false,unlocked:false}:JSON.parse(readFileSync(path.join(root,url),'utf8'))}}});
const evaluate=s=>vm.runInContext(s,context);
(async()=>{
 evaluate(readFileSync(path.join(root,'archive.js'),'utf8'));evaluate(readFileSync(path.join(root,'season.js'),'utf8'));evaluate(readFileSync(path.join(root,'circuit.js'),'utf8'));evaluate(readFileSync(path.join(root,'led.js'),'utf8'));evaluate(readFileSync(path.join(root,'app.js'),'utf8'));await new Promise(r=>setImmediate(r));
 assert.equal(evaluate('weatherLabel([0,19,25,0])'),'Dry');
 assert.equal(evaluate('weatherLabel([0,19,25,1])'),'Rain');
 assert.equal(evaluate('weatherLabel(null)'),'Unknown');
 await evaluate('changeMode("race")');
 for(const page of ['leaderboard','team','strategy','weather','control','map','countdown','weekend','drivers','teams','favourites','podium','results','clock'])assert.ok(readFileSync(path.join(root,'index.html'),'utf8').includes('id="rotation-'+page+'"'));
 assert.equal(el('rotation-leaderboard').value,'20');assert.equal(el('rotation-strategy').value,'8');
 assert.match(el('rotation-strategy').innerHTML,/option value="0">Off/);
 el('rotation-strategy').value='15';el('rotation-strategy').oninput();
 assert.equal(evaluate('rotationDuration("strategy")'),15);
 assert.equal(JSON.parse(storage.get('pitwall-v1-settings')).rotationSeconds.strategy,15);
 el('rotation-strategy').value='8';el('rotation-strategy').oninput();
 // v1.7.1: real confirmed lead changes and completed qualifying laps.
 assert.equal(evaluate('replayLeaderChanges(data.race).length'),4);
 assert.equal(evaluate('replayTimingAlert(data.race,933,934,"race").driver'),'PIA');
 assert.equal(evaluate('replayTimingAlert(data.race,933,934,"race").previous'),'VER');
 assert.equal(evaluate('replayTimingAlert(data.race,934,935,"race")'),null);
 assert.equal(evaluate('replayTimingAlert(data.race,934,933,"race")'),null);
 // A temporary duplicate P1 is not an event; the updated order is confirmed when unique.
 const raceFixture={duration:99,drivers:[{n:1,code:'AAA'},{n:2,code:'BBB'}],positions:{1:[[-1,1],[12,2]],2:[[-1,2],[10,1]]},status:[[0,'GREEN']],events:[]};
 context.raceFixture=raceFixture;
 assert.equal(evaluate('replayTimingAlert(raceFixture,9,11,"race")'),null);
 assert.equal(evaluate('replayTimingAlert(raceFixture,11,12,"race").driver'),'BBB');
 await evaluate('getData("qual")');
 assert.equal(evaluate('replayTimingAlert(data.qual,198,199,"qual").value'),'1:27.475');
 assert.equal(evaluate('replayTimingAlert(data.qual,228,230,"qual").value'),'1:27.418');
 assert.equal(evaluate('replayTimingAlert(data.qual,229.1,230,"qual")'),null);
 assert.equal(evaluate('replayTimingAlert(data.qual,230,228,"qual")'),null);
 assert.equal(evaluate('replayTimingAlert(data.qual,2099,2101,"qual")'),null);
 assert.equal(evaluate('replayTimingAlert(data.qual,2349,2350,"qual").context'),'Q2');
 assert.equal(evaluate('fastestAlert({best:90},{code:"NOR",best:90},"Q1")'),null);
 assert.equal(evaluate('fastestAlert({best:90},{code:"NOR",best:91},"Q1")'),null);
 context.practiceA={session:{id:888,name:'Practice 1',type:'Practice'},kind:'timed',state:'active',flag:'GREEN',elapsed:100,phase:null,timingBenchmark:{code:'PIA',best:93.123}};
 context.practiceB={...context.practiceA,elapsed:115,timingBenchmark:{code:'NOR',best:92.789}};
 assert.equal(evaluate('liveTimingAlert(practiceA,practiceB).value'),'1:32.789');
 assert.equal(evaluate('liveTimingAlert(practiceA,practiceB).context'),'PRACTICE 1');
 assert.equal(evaluate('liveTimingAlert(null,practiceB)'),null);
 assert.equal(evaluate('liveTimingAlert(practiceB,practiceA)'),null);
 assert.equal(evaluate('liveTimingAlert(practiceA,{...practiceB,timingBenchmark:null,fastest:{code:"NOR",best:90}})'),null);
 assert.equal(evaluate('liveTimingAlert(practiceA,{...practiceB,session:{id:889}})'),null);
 assert.equal(evaluate('liveTimingAlert(practiceA,{...practiceB,flag:"RED"})'),null);
 context.raceA={session:{id:999,name:'Race'},kind:'race',state:'active',flag:'GREEN',elapsed:100,rows:[{code:'PIA',position:1},{code:'NOR',position:2}]};
 context.raceB={...context.raceA,elapsed:115,rows:[{code:'PIA',position:2},{code:'NOR',position:1}]};
 assert.equal(evaluate('liveTimingAlert(raceA,raceB).driver'),'NOR');
 assert.equal(evaluate('liveTimingAlert(raceA,{...raceB,rows:[{code:"PIA",position:1},{code:"NOR",position:1}]})'),null);
 assert.equal(evaluate('liveTimingAlert(raceA,{...raceB,state:"finishing"})'),null);
 // Default LED integration; preserve legacy display regression tests below.
 evaluate('settings.displayAuto=false;run.race.t=2400;toggleDisplay()');assert.match(el('displayStage').innerHTML,/id="ledCanvas"/);assert.match(el('ledCanvas')['aria-label'],/REPLAY.*SILVERSTONE.*LAP/);assert.match(el('ledCanvas')['aria-label'],/CONDITIONS.*CONTROL/);
 // Timing popup stays in the 3-second window; a flag can pre-empt it without resetting rotation.
 evaluate('settings.raceAlerts=true;settings.timingAlerts=true;clearAlert(true);run.race.t=934;processReplayAlerts(data.race,933,934,"race");renderDisplay()');
 assert.match(el('ledCanvas')['aria-label'],/NEW LEADER.*PIA P1.*PREVIOUS: VER/);
 const timingDeadline=evaluate('alertExpires'),timingRotation=evaluate('displayRotated');
 evaluate('emitTimingAlert(fastestAlert({best:90},{code:"NOR",best:89},"Q1"))');
 assert.equal(evaluate('alertExpires'),timingDeadline);
 evaluate('emitTimingAlert(ledStatusAlert("GREEN","VSC"))');
 assert.equal(evaluate('ledAlert.title'),'VIRTUAL SC');assert.equal(evaluate('alertExpires'),timingDeadline);assert.equal(evaluate('displayRotated'),timingRotation);
 evaluate('emitTimingAlert(replayTimingAlert(data.race,933,934,"race"))');assert.equal(evaluate('ledAlert.title'),'VIRTUAL SC');
 evaluate('clearAlert(true);settings.raceAlerts=false;settings.timingAlerts=true;processReplayAlerts(data.race,933,934,"race");renderDisplay()');
 assert.match(el('ledCanvas')['aria-label'],/NEW LEADER.*PIA P1/);
 evaluate('settings.timingAlerts=false;save()');assert.equal(evaluate('ledAlert'),null);
 evaluate('settings.raceAlerts=true;settings.timingAlerts=true;clearAlert(true);run.race.t=2400;renderDisplay()');
 evaluate('advanceDisplay(1)');assert.match(el('ledCanvas')['aria-label'],/MCLAREN/);
 evaluate('advanceDisplay(1)');assert.match(el('ledCanvas')['aria-label'],/TYRE STRATEGY.*PIA|TYRE STRATEGY.*NOR/);assert.match(el('ledCanvas')['aria-label'],/LAPS.*PIT STOPS/);
 evaluate('advanceDisplay(1)');assert.match(el('ledCanvas')['aria-label'],/CONDITIONS.*AIR TEMP.*TRACK TEMP/);
 evaluate('advanceDisplay(1)');assert.match(el('ledCanvas')['aria-label'],/RACE CONTROL/);
 evaluate('advanceDisplay(1)');assert.equal(evaluate('displayPage'),'map');
 await new Promise(r=>setImmediate(r));evaluate('renderDisplay()');
 assert.match(el('ledCanvas')['aria-label'],/SILVERSTONE.*LAP.*(?:PIA|NOR) P/);
 assert.equal(evaluate('PitWallCircuit.replay(data.race,2400).status'),'READY');

 // Status transition is a one-shot wall-clock alert; current flag remains on the leaderboard.
 evaluate('displayPage="leaderboard";run.race.t=119;clearAlert(true);processReplayAlerts(data.race,117,119,"race");renderDisplay()');
 assert.match(el('ledCanvas')['aria-label'],/VSC.*VIRTUAL SAFETY CAR/);assert.ok(evaluate('alertExpires-Date.now()')<=3000);
 evaluate('alertExpires=Date.now()-1');intervals[0]();
 assert.match(el('ledCanvas')['aria-label'],/VSC.*LAP/);assert.doesNotMatch(el('ledCanvas')['aria-label'],/VIRTUAL SAFETY CAR/);
 // v1.5: a burst of status changes cannot keep a page alive indefinitely.
 evaluate('clearAlert(true);settings.displayAuto=true;displayPage="leaderboard";displayRotated=Date.now()-25000;emitTimingAlert(ledStatusAlert("GREEN","VSC"))');
 const burstEnd=evaluate('alertExpires'),pageStart=evaluate('displayRotated');
 evaluate('emitTimingAlert(ledStatusAlert("VSC","SC"));emitTimingAlert(ledStatusAlert("SC","RED"));emitTimingAlert(ledStatusAlert("RED","GREEN"))');
 assert.equal(evaluate('alertExpires'),burstEnd);assert.equal(evaluate('displayRotated'),pageStart);
 assert.equal(evaluate('ledAlert.expectedFlag'),'GREEN');
 evaluate('alertExpires=Date.now()-1');intervals[0]();
 assert.equal(evaluate('displayRotated'),pageStart);
 evaluate('emitTimingAlert(ledStatusAlert("GREEN","SC"))');assert.equal(evaluate('ledAlert'),null); // cooldown
 intervals[1]();assert.equal(evaluate('displayPage'),'team'); // no restart of the 20s timer
 // Per-screen rotation works, off only affects auto, and all-off has a safe fallback.
 evaluate('settings.rotationSeconds={...rotationDefaults,team:0,strategy:8};displayPage="leaderboard";displayRotated=Date.now()-21000');
 intervals[1]();assert.equal(evaluate('displayPage'),'strategy');
 evaluate('displayRotated=Date.now()-4000');intervals[1]();assert.equal(evaluate('displayPage'),'strategy');
 evaluate('displayRotated=Date.now()-9000');intervals[1]();assert.equal(evaluate('displayPage'),'weather');
 evaluate('advanceDisplay(-1);advanceDisplay(-1)');assert.equal(evaluate('displayPage'),'team'); // manual still available
 evaluate('settings.rotationSeconds={...rotationDefaults,leaderboard:0,team:0,strategy:0,weather:0,control:0,map:0}');
 assert.equal(evaluate('rotationPages().join(",")'),'leaderboard');intervals[1]();assert.equal(evaluate('displayPage'),'leaderboard');
 evaluate('settings.rotationSeconds=rotationDefaults;settings.displayAuto=false;clearAlert(true);');

 evaluate('run.race.t=3073;clearAlert(true);renderDisplay()');assert.match(el('ledCanvas')['aria-label'],/PIA 10S PEN.*SC INFRINGE/);
 assert.equal(evaluate('ledReplayFlag(data.race,34)'),'YELLOW');assert.equal(evaluate('ledReplayFlag(data.race,50)'),'GREEN');
 await evaluate('changeMode("qual")');evaluate('run.qual.t=700;renderDisplay()');assert.match(el('ledCanvas')['aria-label'],/RED.*Q1/);assert.doesNotMatch(el('ledCanvas')['aria-label'],/SESSION SUSPENDED/);
 evaluate('processReplayAlerts(data.qual,670,700,"qual");renderDisplay()');assert.match(el('ledCanvas')['aria-label'],/RED FLAG.*SESSION SUSPENDED/);
 evaluate('alertExpires=Date.now()-1');intervals[0]();assert.match(el('ledCanvas')['aria-label'],/RED.*Q1/);assert.doesNotMatch(el('ledCanvas')['aria-label'],/SESSION SUSPENDED/);
 evaluate('advanceDisplay(1)');assert.match(el('ledCanvas')['aria-label'],/P/);assert.ok(!el('ledCanvas')['aria-label'].split(' · ').includes('RED'));
 await evaluate('changeMode("race")');
 evaluate('defaults.displayStyle="classic";settings.displayStyle="classic";toggleDisplay();run.race.t=0;settings.displayAuto=true;renderReplay()');

 assert.match(el('main').innerHTML,/British Grand Prix/);assert.equal(evaluate('data.race.totalLaps'),52);assert.equal(evaluate('raceCatalog().filter(x=>x.year===2026).length'),23);assert.equal(evaluate('raceCatalog().length'),36);assert.deepEqual(JSON.parse(evaluate('JSON.stringify(raceCatalog())')),JSON.parse(readFileSync(path.join(root,'data/archive.json'),'utf8')).races);assert.equal(archiveRequests.length,0);assert.equal((el('main').innerHTML.match(/<option value="\d+"[^>]*>\d{4} · /g)||[]).length,36);assert.doesNotMatch(el('main').innerHTML,/Archive list unavailable/);assert.match(el('main').innerHTML,/Historical race|2026 season/);assert.equal((el('board').innerHTML.match(/<tr class=/g)||[]).length,20);assert.match(el('leaderNote').textContent,/scroll for full field/);el('board').scrollTop=180;evaluate('renderReplay()');assert.equal(el('board').scrollTop,180);
 assert.equal(evaluate('raceRows(data.race,2400).rows.length'),20);
 assert.ok(evaluate('raceRows(data.race,2400).lap')>1);
 evaluate('run.race.t=2400;renderReplay()');assert.match(el('board').innerHTML,/PIA/);assert.match(el('side').innerHTML,/McLaren/);
 evaluate('run.race.t=data.race.duration;renderReplay()');assert.match(el('leaderTitle').textContent,/Final/);assert.equal(evaluate('raceRows(data.race,data.race.duration).rows[0].code'),'NOR');
 evaluate('settings.rows="20";settings.team="Ferrari";renderReplay()');assert.match(el('side').innerHTML,/Ferrari/);assert.deepEqual(Array.from(el('side').innerHTML.matchAll(/<section class="panel ([^"]*)">/g),m=>m[1]),['focus-card timing-summary','weather-panel','race-control']);assert.ok(el('side').innerHTML.indexOf('Fastest completed lap')<el('side').innerHTML.indexOf('Track conditions'));assert.match(el('side').innerHTML,/Conditions/);assert.match(el('side').innerHTML,/°C/);assert.equal((el('board').innerHTML.match(/<tr class=/g)||[]).length,20);
 evaluate('settings.team="none";renderReplay()');assert.deepEqual(Array.from(el('side').innerHTML.matchAll(/<section class="panel ([^"]*)">/g),m=>m[1]),['timing-summary','weather-panel','race-control']);
// v1.3.3: use the real dashboard control handlers with a full historical roster.
 evaluate('settings.team="McLaren";renderReplay()');el('followPicker').onclick();assert.equal(el('followDialog').open,true);
 assert.match(el('followMode').innerHTML,/Favourite team \(McLaren\)/);assert.match(el('followTeam').innerHTML,/Ferrari/);assert.match(el('followDriver1').innerHTML,/Oscar Piastri/);
 el('followMode').value='team';el('followMode').onchange();assert.equal(el('followTeamField').hidden,false);assert.equal(el('followDriversField').hidden,true);
 el('followTeam').value='Ferrari';el('followApply').onclick();assert.equal(el('followDialog').open,false);assert.equal(evaluate('settings.followMode'),'team');assert.equal(evaluate('settings.team'),'McLaren');assert.match(el('side').innerHTML,/Ferrari/);assert.equal((el('board').innerHTML.match(/<tr class="fav /g)||[]).length,2);
 el('followPicker').onclick();el('followMode').value='drivers';el('followMode').onchange();assert.equal(el('followDriversField').hidden,false);assert.equal(el('followTeamField').hidden,true);el('followDriver1').value='PIA';el('followDriver2').value='PIA';el('followApply').onclick();assert.equal(el('followDialog').open,true);assert.match(el('followError').textContent,/different drivers/);
 el('followDriver2').value='VER';el('followApply').onclick();assert.equal(el('followDialog').open,false);assert.equal(evaluate('settings.followMode'),'drivers');assert.match(el('side').innerHTML,/PIA \+ VER/);assert.equal((el('board').innerHTML.match(/<tr class="fav /g)||[]).length,2);assert.deepEqual(JSON.parse(storage.get('pitwall-v1-settings')).followDrivers,['PIA','VER']);
 assert.equal(evaluate('isDashboardFollowed({code:"PIA",team:"McLaren"})'),true);assert.equal(evaluate('isDashboardFollowed({code:"NOR",team:"McLaren"})'),false);assert.equal(evaluate('isFav({code:"NOR",team:"McLaren"})'),true);
 // Unavailable driver remains selected; only the timing card becomes unavailable.
 evaluate('settings.followDrivers=["PIA","ZZZ"];renderReplay()');assert.match(el('side').innerHTML,/PIA \+ ZZZ/);assert.match(el('side').innerHTML,/No timing in this phase/);assert.equal((el('board').innerHTML.match(/<tr class="fav /g)||[]).length,1);
 el('followPicker').onclick();assert.match(el('followDriver2').innerHTML,/ZZZ \(not in this session\)/);el('followCancel').onclick();assert.equal(evaluate('settings.followMode'),'drivers');
 el('followPicker').onclick();el('followMode').value='favourite';el('followMode').onchange();el('followApply').onclick();assert.equal(evaluate('settings.followMode'),'favourite');assert.match(el('side').innerHTML,/McLaren/);

 evaluate('settings={...defaults}');
 await evaluate('changeMode("qual")');evaluate('run.qual.t=3600;renderReplay()');assert.match(el('lap').innerHTML,/Q3/);assert.equal(evaluate('qualRows(data.qual,3600).rows.length'),10);assert.match(el('side').innerHTML,/Fastest in Q3/);assert.deepEqual(Array.from(el('side').innerHTML.matchAll(/<section class="panel ([^"]*)">/g),m=>m[1]),['focus-card timing-summary','weather-panel','race-control']);
 evaluate('run.qual.t=data.qual.duration;renderReplay()');assert.equal(evaluate('qualRows(data.qual,data.qual.duration).rows[0].code'),'VER');assert.match(el('leaderTitle').textContent,/Final/);
 await evaluate('changeMode("season")');assert.match(el('seasonDate').textContent,/2026-12-06/);assert.ok(evaluate('data.season.calendar.filter(x=>x.year===2027).length')>=20);
 evaluate('seasonPage="teams";renderSeason()');assert.match(el('seasonTable').innerHTML,/McLaren/);
 evaluate('seasonPage="results";renderSeason()');assert.match(el('seasonTitle').textContent,/Latest completed race/);
 // v1.1 dedicated display tests
 await evaluate('changeMode("race")');evaluate('run.race.t=2400;run.race.playing=true;toggleDisplay()');
 assert.match(el('main').innerHTML,/Dedicated display/);assert.match(el('displayStage').innerHTML,/display-order/);assert.match(el('displayStage').innerHTML,/PIA|NOR/);
 assert.equal(evaluate('run.race.playing'),true);assert.equal(evaluate('run.race.t'),2400);
 // v1.3.4: three compact Display sidebar panels, shared Follow selection, and rotating full focus/control pages.
 const displayPanelOrder=html=>Array.from(html.matchAll(/<section class="display-metric ([^"]*)">/g),m=>m[1]);
 assert.deepEqual(displayPanelOrder(el('displayStage').innerHTML),['display-follow-panel','display-weather-panel','display-race-control-panel']);assert.match(el('displayStage').innerHTML,/Fastest lap/);assert.match(el('displayStage').innerHTML,/Track conditions/);assert.match(el('displayStage').innerHTML,/°C/);assert.match(el('displayStage').innerHTML,/Race control/);
 el('followPicker').onclick();assert.equal(el('followDialog').open,true);evaluate('settings.displayAuto=true;displayRotated=Date.now()-16000');intervals[1]();assert.equal(evaluate('displayPage'),'leaderboard');
 el('followMode').value='drivers';el('followMode').onchange();el('followDriver1').value='PIA';el('followDriver2').value='VER';el('followApply').onclick();assert.equal(evaluate('settings.followMode'),'drivers');assert.match(el('displayStage').innerHTML,/PIA \+ VER/);assert.match(el('displayStage').innerHTML,/display-follow-line/);assert.equal(evaluate('settings.team'),'McLaren');
 evaluate('advanceDisplay(1)');assert.equal(evaluate('displayPage'),'team');assert.equal((el('displayStage').innerHTML.match(/<article class="display-driver-card"/g)||[]).length,2);assert.match(el('displayStage').innerHTML,/PIA/);assert.match(el('displayStage').innerHTML,/VER/);
 el('followPicker').onclick();el('followMode').value='drivers';el('followDriver1').value='PIA';el('followDriver2').value='';el('followApply').onclick();assert.match(el('displayStage').innerHTML,/single-follow/);assert.equal((el('displayStage').innerHTML.match(/<article class="display-driver-card"/g)||[]).length,1);
 evaluate('settings.followDrivers=["PIA","ZZZ"];renderDisplay()');assert.match(el('displayStage').innerHTML,/Not in this phase or session/);
 el('followPicker').onclick();el('followMode').value='team';el('followMode').onchange();el('followTeam').value='Ferrari';el('followApply').onclick();assert.match(el('displayStage').innerHTML,/Ferrari/);assert.match(el('displayStage').innerHTML,/LEC/);
 evaluate('displayPage="leaderboard";run.race.t=3073;renderDisplay()');assert.match(el('displayStage').innerHTML,/10 SECOND TIME PENALTY FOR CAR 81/);assert.deepEqual(displayPanelOrder(el('displayStage').innerHTML),['display-follow-panel','display-weather-panel','display-race-control-panel']);
 evaluate('toggleDisplay()');assert.match(el('side').innerHTML,/Ferrari/);assert.equal(evaluate('settings.followMode'),'team');evaluate('toggleDisplay();displayPage="leaderboard";run.race.t=2400;renderDisplay()');
 el('followPicker').onclick();el('followMode').value='favourite';el('followMode').onchange();el('followApply').onclick();assert.match(el('displayStage').innerHTML,/McLaren/);

 evaluate('advanceDisplay(1)');assert.match(el('displayStage').innerHTML,/display-driver-card/);assert.match(el('displayStage').innerHTML,/PIA/);
 evaluate('advanceDisplay(1)');assert.match(el('displayStage').innerHTML,/Tyre strategy/);assert.match(el('displayStage').innerHTML,/PIT STOPS/);
 evaluate('advanceDisplay(1)');assert.match(el('displayStage').innerHTML,/display-control-row/);
 evaluate('settings.displayAuto=true;displayRotated=Date.now()-16000');intervals[1]();assert.equal(evaluate('displayPage'),'map');
 await new Promise(r=>setImmediate(r));evaluate('renderDisplay()');assert.match(el('ledCanvas')['aria-label'],/SILVERSTONE.*LAP/);
 evaluate('displayRotated=Date.now()-16000');intervals[1]();assert.equal(evaluate('displayPage'),'leaderboard');
 evaluate('settings.displayRows="8";renderDisplay()');assert.equal((el('displayStage').innerHTML.match(/display-order-row /g)||[]).length,8);
 evaluate('settings.team="none";displayPage="team";renderDisplay()');assert.equal(evaluate('displayPage'),'leaderboard');
 evaluate('toggleDisplay()');assert.match(el('main').innerHTML,/Running order/);assert.equal(evaluate('run.race.t'),2400);
 assert.equal(evaluate('detectReplayAlert(data.race,117,119,"race","McLaren").title'),'VIRTUAL SC');
 assert.equal(evaluate('detectReplayAlert(data.race,32,34,"race","McLaren").title'),'YELLOW FLAG');
 assert.match(evaluate('detectReplayAlert(data.race,1251,1252,"race","McLaren").title'),/NOR.*P3.*P2/);
 assert.equal(evaluate('detectReplayAlert(data.race,2400,100,"race","McLaren")'),null);
 evaluate('settings.raceAlerts=true;processReplayAlerts(data.race,117,119,"race")');assert.equal(el('raceAlert').hidden,false);assert.match(el('raceAlert').innerHTML,/VIRTUAL SC/);
 evaluate('clearAlert(true)');assert.equal(el('raceAlert').hidden,true);
 evaluate('settings.raceAlerts=false;processReplayAlerts(data.race,117,119,"race")');assert.equal(el('raceAlert').hidden,true);
 evaluate('settings={...defaults}');assert.equal(evaluate('effectiveBrightness(new Date(2026,11,20,23,0))'),35);assert.equal(evaluate('effectiveBrightness(new Date(2026,11,20,6,59))'),35);assert.equal(evaluate('effectiveBrightness(new Date(2026,11,20,7,0))'),100);assert.equal(evaluate('effectiveBrightness(new Date(2026,11,20,12,0))'),100);
 assert.equal(evaluate('isNightAt(new Date(2026,11,20,15,0),{nightDimming:true,nightStart:"14:00",nightEnd:"16:00"})'),true);
 assert.equal(evaluate('isNightAt(new Date(2026,11,20,15,0),{nightDimming:true,nightStart:"14:00",nightEnd:"14:00"})'),false);
 await evaluate('changeMode("qual");');evaluate('run.qual.t=3600;toggleDisplay()');assert.match(el('displayReadout').innerHTML,/Q3/);assert.match(el('displayStage').innerHTML,/display-order/);
 await evaluate('changeMode("season")');assert.match(el('displayStage').innerHTML,/display-countdown-grid|Calendar update required/);
 evaluate('advanceDisplay(1)');assert.match(el('displayStage').innerHTML,/UK TIME|No upcoming race/);evaluate('advanceDisplay(1)');assert.match(el('displayStage').innerHTML,/display-season-order/);assert.match(el('displayTitle').textContent,/Drivers/);
 evaluate('advanceDisplay(1)');assert.match(el('displayTitle').textContent,/Constructors/);
 evaluate('advanceDisplay(1)');assert.match(el('displayTitle').textContent,/Favourite team/);assert.match(el('displayStage').innerHTML,/CHAMPIONSHIP/);evaluate('advanceDisplay(1)');assert.match(el('displayStage').innerHTML,/RACE PODIUM/);evaluate('advanceDisplay(1)');assert.match(el('displayTitle').textContent,/Latest race/);evaluate('advanceDisplay(1)');assert.match(el('displayStage').innerHTML,/season-clock/);evaluate('advanceDisplay(1)');assert.equal(evaluate('displayPage'),'countdown');
 // v1.1.1: persistent status colours, separate from temporary alerts.
 await evaluate('changeMode("race")');evaluate('run.race.t=130;renderReplay()');assert.equal(context.document.body.dataset.trackState,'amber');
 evaluate('run.race.t=420;renderReplay()');assert.equal(context.document.body.dataset.trackState,'neutral');
 evaluate('run.race.t=1600;renderReplay()');assert.equal(context.document.body.dataset.trackState,'amber');
 evaluate('advanceDisplay(1)');assert.equal(context.document.body.dataset.trackState,'amber');
 evaluate('toggleDisplay()');assert.equal(context.document.body.dataset.trackState,'amber');
 evaluate('run.race.t=2200;renderReplay()');assert.equal(context.document.body.dataset.trackState,'neutral');
 evaluate('run.race.t=34;renderReplay()');assert.equal(context.document.body.dataset.trackState,'neutral'); // sector yellow
 await evaluate('changeMode("qual")');evaluate('run.qual.t=700;renderReplay()');assert.equal(context.document.body.dataset.trackState,'red');
 evaluate('toggleDisplay()');assert.equal(context.document.body.dataset.trackState,'red');
 evaluate('run.qual.t=1100;renderReplay()');assert.equal(context.document.body.dataset.trackState,'neutral');
 evaluate('run.qual.t=700;renderReplay()');await evaluate('changeMode("season")');assert.equal(context.document.body.dataset.trackState,'neutral');
 assert.equal(evaluate('trackAppearance("SC",true)'),'neutral');
 // v1.2 unconfigured Auto / Live, demo auto switch, and spoiler-safe snapshot delay.
 await evaluate('changeMode("auto")');await new Promise(r=>setImmediate(r));
 assert.match(el('main').innerHTML,/Test drive/);assert.match(el('autoTitle').textContent,/Between races/);assert.equal(evaluate('autoState.config.configured'),false);
 await evaluate('startDemo()');assert.equal(evaluate('autoState.frame.state'),'idle');
 elapsedPerf=elapsedPerf+7000;evaluate('tickAuto()');assert.equal(evaluate('autoState.frame.state'),'active');assert.equal(evaluate('autoState.frame.flag'),'VSC');assert.equal(context.document.body.dataset.trackState,'amber');assert.match(el('autoStage').innerHTML,/display-order/);
 evaluate('advanceDisplay(1)');assert.match(el('autoStage').innerHTML,/display-driver-card/);
 elapsedPerf=elapsedPerf+5000;evaluate('tickAuto()');assert.equal(evaluate('autoState.frame.flag'),'GREEN');assert.equal(context.document.body.dataset.trackState,'neutral');
 elapsedPerf=elapsedPerf+110000;evaluate('tickAuto()');assert.equal(evaluate('autoState.frame.state'),'idle');assert.match(el('autoTitle').textContent,/Test drive complete/);
 evaluate('stopDemo()');await new Promise(r=>setImmediate(r));
 evaluate('settings.delay=30;autoState.config={configured:true,unlocked:true};autoState.lastSuccess=Date.now();const liveBase={state:"active",session:{id:123,name:"Race",type:"Race",circuit:"Test"},kind:"race",rows:raceRows(data.race,2400).rows,flag:"GREEN",elapsed:200,weather:null,events:[],lastDataAt:new Date().toISOString()};autoState.queue=[{received:Date.now()-40000,frame:liveBase},{received:Date.now()-5000,frame:{...liveBase,flag:"VSC"}}];selectAutoFrame();renderAuto()');
 assert.equal(evaluate('autoState.frame.flag'),'GREEN');assert.equal(context.document.body.dataset.trackState,'neutral');
 evaluate('autoState.queue[1].received=Date.now()-31000;selectAutoFrame();renderAuto()');assert.equal(evaluate('autoState.frame.flag'),'VSC');assert.equal(context.document.body.dataset.trackState,'amber');
 evaluate('autoState.error="Feed unavailable";renderAuto()');assert.equal(context.document.body.dataset.trackState,'neutral');assert.match(el('sourceBadge').textContent,/STALE/);
 evaluate('settings.delay=120;selectAutoFrame()');assert.equal(evaluate('autoState.frame'),null);
 await evaluate('changeMode("race")');assert.match(el('main').innerHTML,/British Grand Prix/);
 // v1.3: select different real bundled races, maintain full grid, keep dedicated display fixed.
 evaluate('settings.display=false;settings.delay=0;settings.rows="10";settings.raceId=11326;delete data.race;run.race={t:0,playing:false,speed:20}');await evaluate('changeMode("race")');
 assert.equal(evaluate('data.race.sessionKey'),11326);assert.equal(evaluate('ledReplayFlag(data.race,2045)'),'VSC');assert.equal(evaluate('ledReplayFlag(data.race,2060)'),'GREEN');assert.equal(evaluate('data.race.drivers.length'),22);assert.match(el('main').innerHTML,/2026/);assert.equal((el('board').innerHTML.match(/<tr class=/g)||[]).length,22);
 evaluate('run.race.t=4600;renderReplay()');assert.equal(context.document.body.dataset.trackState,'amber');
 el('board').scrollTop=411;evaluate('run.race.t=4605;renderReplay()');assert.equal(el('board').scrollTop,411);
 evaluate('settings.displayRows="5";toggleDisplay()');assert.equal((el('displayStage').innerHTML.match(/display-order-row /g)||[]).length,5);assert.match(el('displayMeta').textContent,/2026/);assert.ok(!el('main').innerHTML.includes('racePicker'));
 evaluate('toggleDisplay()');assert.equal((el('board').innerHTML.match(/<tr class=/g)||[]).length,22);assert.equal(evaluate('run.race.t'),4605);
 // Simulate race selector change through its real event handler.
 el('racePicker').value='9636';el('racePicker').onchange();await new Promise(r=>setImmediate(r));
 assert.equal(evaluate('data.race.sessionKey'),9636);assert.equal(evaluate('run.race.t'),0);assert.match(el('main').innerHTML,/São Paulo Grand Prix/);
 evaluate('run.race.t=3000;renderReplay()');assert.equal(context.document.body.dataset.trackState,'red');evaluate('run.race.t=4400;renderReplay()');assert.equal(context.document.body.dataset.trackState,'neutral');
 await evaluate('changeMode("auto")');await new Promise(r=>setImmediate(r));assert.match(el('main').innerHTML,/Test drive race/);await evaluate('startDemo()');elapsedPerf+=54000;evaluate('tickAuto()');assert.equal(evaluate('autoState.frame.session.id'),9636);assert.equal(evaluate('autoState.frame.session.year'),2024);assert.equal(context.document.body.dataset.trackState,'red');assert.match(el('autoTitle').textContent,/São Paulo/);assert.equal((el('autoStage').innerHTML.match(/<tr class=/g)||[]).length,20);
 assert.deepEqual(Array.from(el('autoStage').innerHTML.match(/<aside class="side">([\s\S]*?)<\/aside>/)[1].matchAll(/<section class="panel ([^"]*)">/g),m=>m[1]),['focus-card timing-summary','weather-panel','race-control']);assert.match(el('autoStage').innerHTML,/Fastest completed lap/);
 el('followPicker').onclick();assert.equal(el('followDialog').open,true);
 el('followMode').value='drivers';el('followMode').onchange();const demoCodes=evaluate('autoState.frame.rows.slice(0,2).map(x=>x.code)');el('followDriver1').value=demoCodes[0];el('followDriver2').value=demoCodes[1];el('followApply').onclick();assert.equal(evaluate('settings.followMode'),'drivers');assert.ok(el('autoStage').innerHTML.includes(demoCodes.join(' + ')));assert.equal((el('autoStage').innerHTML.match(/<tr class="fav">/g)||[]).length,2);assert.equal(evaluate('settings.team'),'McLaren');
 el('followPicker').onclick();el('followMode').value='favourite';el('followMode').onchange();el('followApply').onclick();

 el('liveGrid').scrollTop=234;evaluate('renderAuto()');assert.equal(el('liveGrid').scrollTop,234);
 evaluate('toggleDisplay()');assert.equal((el('autoStage').innerHTML.match(/display-order-row /g)||[]).length,5);assert.ok(!el('main').innerHTML.includes('demoPicker'));
 assert.deepEqual(displayPanelOrder(el('autoStage').innerHTML),['display-follow-panel','display-weather-panel','display-race-control-panel']);
 el('followPicker').onclick();el('followMode').value='drivers';el('followMode').onchange();const autoDisplayCodes=evaluate('autoState.frame.rows.slice(0,2).map(x=>x.code)');el('followDriver1').value=autoDisplayCodes[0];el('followDriver2').value=autoDisplayCodes[1];el('followApply').onclick();assert.ok(el('autoStage').innerHTML.includes(autoDisplayCodes.join(' + ')));assert.equal((el('autoStage').innerHTML.match(/display-order-row display-fav/g)||[]).length,2);
 evaluate('advanceDisplay(1)');assert.equal((el('autoStage').innerHTML.match(/<article class="display-driver-card"/g)||[]).length,2);assert.ok(el('autoStage').innerHTML.includes(autoDisplayCodes.join(' + ')));
 el('followPicker').onclick();el('followMode').value='favourite';el('followMode').onchange();el('followApply').onclick();

 // Same auto replay frame can switch to the Pi preview while retaining follow state.
 evaluate('settings.displayStyle="led";displayPage="leaderboard";refreshDisplayAppearance();renderAuto()');assert.match(el('autoStage').innerHTML,/id="ledCanvas"/);assert.match(el('ledCanvas')['aria-label'],/DEMO.*RED/);assert.doesNotMatch(el('ledCanvas')['aria-label'],/SESSION SUSPENDED/);
 evaluate('settings.raceAlerts=false;clearAlert();displayPage="strategy";renderAuto()');assert.match(el('ledCanvas')['aria-label'],/DEMO.*TYRE STRATEGY.*PIT STOPS/);
 evaluate('settings.raceAlerts=true;clearAlert(true);settings.displayAuto=true;displayPage="leaderboard";displayRotated=Date.now()-25000;emitTimingAlert(ledStatusAlert("GREEN","VSC"),"DEMO")');
 const autoDeadline=evaluate('alertExpires'),autoPageStart=evaluate('displayRotated');
 evaluate('emitTimingAlert(ledStatusAlert("VSC","SC"),"DEMO")');assert.equal(evaluate('alertExpires'),autoDeadline);
 evaluate('alertExpires=Date.now()-1');intervals[0]();assert.equal(evaluate('displayRotated'),autoPageStart);
 intervals[1]();assert.equal(evaluate('displayPage'),'team');
 evaluate('settings.displayAuto=false;settings.raceAlerts=false;clearAlert();displayPage="weather";renderAuto()');assert.match(el('ledCanvas')['aria-label'],/DEMO.*CONDITIONS.*AIR TEMP/);
 evaluate('displayPage="map";renderAuto()');await new Promise(r=>setImmediate(r));evaluate('renderAuto()');
 assert.match(el('ledCanvas')['aria-label'],/DEMO.*INTERLAGOS.*LAP/);
 assert.equal(evaluate('PitWallCircuit.replay(autoState.demo.d,autoState.frame.elapsed).status'),'READY');

 evaluate('settings.raceAlerts=true;settings.displayStyle="classic";displayPage="leaderboard";refreshDisplayAppearance();renderAuto()');assert.match(el('autoStage').innerHTML,/display-leader-grid|display-team-view/);
 evaluate('stopDemo()');await new Promise(r=>setImmediate(r));
 // v1.8.1: six bundled classics, lap-index replay, no fabricated flags or telemetry.
 for(const [id,winner,laps] of [[199303,'SEN',76],[199607,'MSC',65],[200016,'MSC',53],[200818,'MAS',71],[201107,'BUT',70],[202122,'VER',58]]){
  evaluate('settings.display=false;settings.raceId='+id+';delete data.race;run.race={t:0,playing:false,speed:20};settings.followMode="favourite";settings.team="McLaren";settings.delay=60;settings.displayStyle="led"');await evaluate('changeMode("race")');
  assert.equal(evaluate('data.race.lapArchive'),true);assert.equal(evaluate('data.race.totalLaps'),laps);assert.equal(evaluate('replayMax(data.race)'),laps+1);
  assert.match(el('main').innerHTML,/Historic legends/);assert.equal(el('elapsed').textContent,'GRID');assert.equal(el('flag').textContent,'LAP ARCHIVE');assert.equal(el('speed').value,'2');
  el('skipForward').onclick();assert.equal(el('elapsed').textContent,'LAP 1');assert.equal(evaluate('run.race.t'),1);
  if(id===199303){assert.equal(evaluate('classicRows(data.race,0).rows[0].code'),'PRO');assert.equal(evaluate('classicRows(data.race,1).rows[0].code'),'SEN');assert.equal(evaluate('classicRows(data.race,1).rows[0].gap'),null);assert.equal(evaluate('classicRows(data.race,1).fastest'),null);}
  if(id===200818)assert.equal(evaluate('classicRows(data.race,72).rows.find(x=>x.code==="HAM").position'),5);
  if(id===201107)assert.equal(evaluate('classicRows(data.race,70).rows[0].pit'),6);
  if(id===202122){assert.equal(evaluate('classicRows(data.race,57).rows[0].code'),'HAM');assert.equal(evaluate('classicRows(data.race,58).rows[0].code'),'VER');}
  evaluate('run.race.t=data.race.duration;renderReplay()');assert.equal(evaluate('classicRows(data.race,data.race.duration).rows[0].code'),winner);assert.equal(el('elapsed').textContent,'RESULT');assert.match(el('leaderTitle').textContent,/Final classification/);
  evaluate('run.race.t=1;toggleDisplay()');assert.match(el('ledCanvas')['aria-label'],/LAPS.*LAP 1.*NO FLAG FEED/);assert.doesNotMatch(el('ledCanvas')['aria-label'],/GREEN|SAFETY CAR|VSC/);assert.equal(evaluate('displayPages().join(",")'),'leaderboard,team');
  evaluate('advanceDisplay(1);renderDisplay()');assert.match(el('ledCanvas')['aria-label'],/LAPS/);
  evaluate('toggleDisplay()');
 }
 evaluate('settings.raceId=199303;settings.display=false;settings.delay=0');await evaluate('changeMode("auto")');await evaluate('startDemo()');assert.equal(evaluate('autoState.demo.d.sessionKey'),9947);evaluate('stopDemo()');
 evaluate('settings.raceId=9947;settings.display=false;settings.delay=0');await evaluate('changeMode("race")');assert.equal(evaluate('!!data.race.lapArchive'),false);
 console.log('PASS: historical legends, authentic lap 1 / final results and 2021 lead switch, pit count, native LED and no unsupported panels, lap seek and speed, standard Auto test drive retained.');
 assert.equal(archiveRequests.length,0);console.log('PASS: v1.3.4 dedicated Display three-panel sidebar, penalties, Follow selection and focus rotation; shared Dashboard state and Auto demo.');console.log('PASS: v1.3.3 dashboard follow control, favourite/team/drivers, duplicate validation, persistence, unavailable drivers, row highlights and Auto demo.');console.log('PASS: v1.3.2 three-panel dashboard order for replay, qualifying, no favourite team and Auto demo.');console.log('PASS: v1.3.1 archive selector and Auto mode work even when archive.json returns 404; embedded catalogue matches source manifest.');
 console.log('PASS: v1.3 30-race archive, 22-driver dashboard, scrolling retained during replay and Auto updates, dynamic titles, selected-race demo, offline Silverstone and São Paulo, fixed five-row Display.');
 console.log('PASS: v1.0 replay regression; dedicated race/qual/season screens, rotation, switching without losing replay position, row settings, recorded flag/position alerts, night scheduling; sustained status colours on both layouts and neutral on session change; Auto mode, demo, and live broadcast-delay/stale-state handling.');
})().catch(e=>{console.error(e);process.exit(1)});
