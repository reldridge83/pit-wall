const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const S=require('../season.js'),d=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/season.json')));
require('../led.js');const L=globalThis.PitWallLED;
const now=Date.parse('2026-12-21T14:00:00Z'),weekend=S.weekend(d,now),focus=S.focus(d,{team:'McLaren',followMode:'drivers',followDrivers:['PIA','VER']});
assert.equal(d.calendar.filter(x=>x.year===2027).length,24);
assert.ok(d.calendar.filter(x=>x.year===2027).every(x=>x.sessions.length===5));
assert.equal(weekend.country,'Bahrain');
assert.deepEqual(weekend.sessions.map(s=>[s.day,s.label,s.time]),[['Fri','FP1','11:30'],['Fri','SPRINT QUAL','15:30'],['Sat','SPRINT','12:00'],['Sat','QUALIFYING','16:00'],['Sun','RACE','15:00']]);
assert.equal(weekend.sessions[0].next,true);
const britain=d.calendar.find(x=>x.year===2027&&x.circuit==='Silverstone');
assert.equal(S.weekend({calendar:[britain]},Date.parse('2027-07-01')).sessions.at(-1).time,'15:00');
assert.equal(S.clock(Date.parse('2027-07-04T14:00:00Z')).time,'15:00');
assert.equal(S.clock(Date.parse('2027-03-14T14:00:00Z')).time,'14:00');
assert.equal(S.weekend(d,Date.parse('2027-03-14T16:00:00Z')).country,'Bahrain');
assert.equal(S.weekend(d,Date.parse('2027-03-14T17:01:00Z')).country,'Saudi Arabia');
assert.equal(S.weekend(d,Date.parse('2028-01-01')),null);
assert.equal(focus.team.name,'McLaren');assert.deepEqual(focus.drivers.map(x=>x.code),['PIA','VER']);assert.equal(focus.drivers[0].last,'P2');
const model={source:'SAVED',year:'2026',event:'Abu Dhabi',weekend,focus,clock:S.clock(now),rows:d.lastResults.map(x=>({code:x.code,position:x.pos,color:x.color,value:x.points})),next:weekend,now};
for(const page of ['countdown','weekend','favourites','podium','clock','drivers','teams','results']){
 const frame=L.frame({...model,page});
 assert.equal(frame.pixels.length,128*64*3); assert.ok(frame.pixels.some(x=>x!==0));
 if(process.env.LED_PREVIEW)fs.writeFileSync('/tmp/pit-v18-'+page+'.ppm',Buffer.concat([Buffer.from('P6\n128 64\n255\n'),Buffer.from(frame.pixels)]));
}
assert.match(L.frame({...model,page:'weekend'}).entries.join(' '),/BAHRAIN.*UK TIME.*FRI FP1 11:30.*SPRINT QUAL 15:30.*RACE 15:00/);
assert.match(L.frame({...model,page:'favourites'}).entries.join(' '),/2026 CHAMPIONSHIP.*MCLAREN.*PIA.*P2.*VER/);
assert.match(L.frame({...model,page:'podium'}).entries.join(' '),/2026 ABU DHABI.*PIA.*VER.*WINNER/);
assert.match(L.frame({...model,page:'clock'}).entries.join(' '),/UK TIME GMT 14:00 MON 21 DEC 2026/);
const race=d.calendar.find(x=>x.year===2027);
const raw={
 drivers:d.drivers.filter(x=>!['#31','#22','#50'].includes(x.code)).map(x=>({driver_number:x.n,name_acronym:x.code,full_name:x.name,team_name:x.team,team_colour:x.color.slice(1)})),
 championship_drivers:d.drivers.map(x=>({driver_number:x.n,position_current:x.pos,points_current:x.points})),
 championship_teams:d.teams.map(x=>({team_name:x.name,position_current:x.pos,points_current:x.points})),
 session_result:[...d.lastResults,...d.drivers.filter(x=>['BOR','LIN','BOT'].includes(x.code)).map(x=>({...x,pos:null,dnf:true}))].map(x=>({driver_number:x.n,position:x.pos,points:x.points, gap_to_leader:x.gap,dnf:x.dnf,dns:x.dns,dsq:x.dsq}))
};
(async()=>{
 const pending=await S.refresh(d,async()=>{throw Error('offline')},now);assert.equal(pending,d);
 const during=await S.refresh(d,async e=>{if(e==='sessions')throw Error('offline');throw Error('must not use active data')},Date.parse('2027-03-14T15:30:00Z'));assert.equal(during,d);
 const partial=await S.refresh(d,async e=>{if(e==='sessions')return [];return e==='session_result'?[]:raw[e]},Date.parse('2027-03-15T09:00:00Z'));assert.equal(partial,d);
 const updated=await S.refresh(d,async e=>{if(e==='sessions')return [];return raw[e]},Date.parse('2027-03-15T09:00:00Z'));assert.equal(updated.standingsDate,'2027-03-14');assert.equal(updated.standingsSession,race.sessionKey);assert.equal(updated.lastResults[0].code,'VER');assert.equal(S.result(updated.lastResults.find(x=>x.code==='BOT')),'DNF');
 assert.equal(d.standingsDate,'2026-12-06');
 console.log('PASS: 24 complete 2027 weekends, sprint schedule, GMT/BST, current weekend, favourite drivers, podium, native framebuffers, offline and incomplete-data retention, completed-race refresh.');
})().catch(e=>{console.error(e);process.exit(1)});
