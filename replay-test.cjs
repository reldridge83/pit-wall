/* Dependency-free data and rendering logic smoke tests. Run: node tests/replay-test.cjs */
const {readFileSync}=require('node:fs');const path=require('node:path');const vm=require('node:vm');const assert=require('node:assert/strict');
const root=path.join(__dirname,'..');const elements={};
const el=id=>elements[id]??=( {id,value:'',innerHTML:'',textContent:'',style:{},checked:false,open:false,classList:{toggle(){}},addEventListener(){},setAttribute(){},showModal(){this.open=true}} );
const storage=new Map();
const context=vm.createContext({console,Date,Intl,Map,Number,Math,JSON,Array,String,performance:{now:()=>0},setInterval:()=>0,alert(){},
document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>el('brand'),addEventListener(){},visibilityState:'visible',documentElement:{},activeElement:{tagName:'BODY'}},
localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},navigator:{},location:{protocol:'http:'},
fetch:async url=>({ok:true,json:async()=>JSON.parse(readFileSync(path.join(root,url),'utf8'))})});
const evaluate=s=>vm.runInContext(s,context);
(async()=>{
 evaluate(readFileSync(path.join(root,'app.js'),'utf8'));await new Promise(r=>setImmediate(r));
 await evaluate('changeMode("race")');
 assert.match(el('main').innerHTML,/British Grand Prix/);assert.equal(evaluate('data.race.totalLaps'),52);
 assert.equal(evaluate('raceRows(data.race,2400).rows.length'),20);
 assert.ok(evaluate('raceRows(data.race,2400).lap')>1);
 evaluate('run.race.t=2400;renderReplay()');assert.match(el('board').innerHTML,/PIA/);assert.match(el('side').innerHTML,/McLaren/);
 evaluate('run.race.t=data.race.duration;renderReplay()');assert.match(el('leaderTitle').textContent,/Final/);assert.equal(evaluate('raceRows(data.race,data.race.duration).rows[0].code'),'NOR');
 evaluate('settings.rows="20";settings.team="Ferrari";renderReplay()');assert.match(el('side').innerHTML,/Ferrari/);assert.equal((el('board').innerHTML.match(/<tr class=/g)||[]).length,20);
 evaluate('settings={...defaults}');
 await evaluate('changeMode("qual")');evaluate('run.qual.t=3600;renderReplay()');assert.match(el('lap').innerHTML,/Q3/);assert.equal(evaluate('qualRows(data.qual,3600).rows.length'),10);
 evaluate('run.qual.t=data.qual.duration;renderReplay()');assert.equal(evaluate('qualRows(data.qual,data.qual.duration).rows[0].code'),'VER');assert.match(el('leaderTitle').textContent,/Final/);
 await evaluate('changeMode("season")');assert.match(el('seasonDate').textContent,/2026-12-06/);assert.ok(evaluate('data.season.calendar.filter(x=>x.year===2027).length')>=20);
 evaluate('seasonPage="teams";renderSeason()');assert.match(el('seasonTable').innerHTML,/McLaren/);
 evaluate('seasonPage="results";renderSeason()');assert.match(el('seasonTitle').textContent,/Latest completed race/);
 console.log('PASS: historical data, race start/mid/end, replay rendering, settings, qualifying Q3/final, season tables and calendar.');
})().catch(e=>{console.error(e);process.exit(1)});
