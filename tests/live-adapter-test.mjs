import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GET,POST,sessionInfo,selectSession,sessionStatus,buildFrame} from '../api/live.mjs';
const fixture=JSON.parse(readFileSync(new URL('./live-control-fixture.json',import.meta.url),'utf8'));
const race=sessionInfo(fixture.race.session),qual=sessionInfo(fixture.qual.session);
const t=s=>Date.parse(s);
assert.equal(sessionStatus(race,fixture.race.control,t('2025-07-06T14:06:00Z')).flag,'VSC');
assert.equal(sessionStatus(race,fixture.race.control,t('2025-07-06T14:10:40Z')).flag,'GREEN');
assert.equal(sessionStatus(race,fixture.race.control,t('2025-07-06T14:30:00Z')).flag,'SC');
assert.equal(sessionStatus(qual,fixture.qual.control,t('2025-07-05T14:12:00Z')).flag,'RED');
assert.equal(sessionStatus(qual,fixture.qual.control,t('2025-07-05T14:18:00Z')).flag,'RED');
assert.equal(sessionStatus(qual,fixture.qual.control,t('2025-07-05T14:21:02Z')).flag,'GREEN');
let q=sessionStatus(qual,fixture.qual.control,t('2025-07-05T14:28:05Z'));assert.equal(q.phase,1);assert.equal(q.phaseFinished,true);assert.equal(q.finishedAt,null);
q=sessionStatus(qual,fixture.qual.control,t('2025-07-05T14:36:00Z'));assert.equal(q.phase,2);assert.equal(q.phaseFinished,false);
assert.equal(sessionStatus(qual,fixture.qual.control,t('2025-07-05T15:11:00Z')).phase,3);
assert.ok(sessionStatus(qual,fixture.qual.control,t('2025-07-05T15:11:00Z')).finishedAt);
assert.equal(selectSession([fixture.race.session,fixture.qual.session],t('2025-07-06T13:55:00Z')).candidate.session_key,9947);
assert.equal(selectSession([fixture.race.session,fixture.qual.session],t('2025-07-05T07:00:00Z')).candidate,null);
assert.equal(buildFrame(race,{race_control:fixture.race.control},t('2025-07-06T14:02:00Z')).state,'waiting');
assert.equal(buildFrame(race,{race_control:fixture.race.control},t('2025-07-06T14:30:00Z')).state,'active');
assert.equal(buildFrame(race,{race_control:fixture.race.control},t('2025-07-06T15:41:30Z')).state,'finishing');
assert.equal(buildFrame(race,{race_control:fixture.race.control},t('2025-07-06T15:45:00Z')).state,'ended');
assert.equal(buildFrame(qual,{race_control:fixture.qual.control},t('2025-07-05T14:28:00Z')).state,'active');
// LED-specific persistent sector flags and abbreviation matching.
const ev=(seconds,message,category,flag=null,scope=null,sector=null)=>({date:new Date(t(race.start)+seconds*1000).toISOString(),message,category,flag,scope,sector});
const items=[ev(1,'SESSION STARTED','SessionStatus'),ev(2,'GREEN LIGHT - PIT EXIT OPEN','Flag','GREEN','Track'),ev(3,'YELLOW IN TRACK SECTOR 5','Flag','YELLOW','Sector',5),ev(4,'DOUBLE YELLOW IN TRACK SECTOR 6','Flag','DOUBLE YELLOW','Sector',6),ev(5,'CLEAR IN TRACK SECTOR 5','Flag','CLEAR','Sector',5),ev(6,'CLEAR IN TRACK SECTOR 6','Flag','CLEAR','Sector',6),ev(7,'VSC DEPLOYED','SafetyCar'),ev(8,'VSC ENDING','SafetyCar'),ev(9,'TRACK CLEAR','Flag','CLEAR','Track')];
const at=n=>sessionStatus(race,items,t(race.start)+n*1000);
assert.equal(at(3).displayFlag,'YELLOW');assert.equal(at(5).displayFlag,'YELLOW');assert.equal(at(6).displayFlag,'GREEN');assert.equal(at(7).displayFlag,'VSC');assert.equal(at(8).displayFlag,'VSC');assert.equal(at(9).displayFlag,'GREEN');
const meaningful=ev(10,'FIA STEWARDS: 10 SECOND TIME PENALTY FOR CAR 81 (PIA) - SAFETY CAR INFRINGEMENT','Other');
const noise=Array.from({length:60},(_,i)=>ev(11+i,'WAVED BLUE FLAG FOR CAR 23 (ALB)','Flag','BLUE','Driver'));
const frameWithNoise=buildFrame(race,{race_control:[...items,meaningful,...noise]},t(race.start)+100000);
assert.ok(!frameWithNoise.events.some(x=>x[1].includes('10 SECOND TIME PENALTY')));
assert.ok(frameWithNoise.controlEvents.some(x=>x[1]===meaningful.message));
assert.equal(frameWithNoise.displayFlag,'GREEN');
// Request-level tests with mocked transport. No paid account or real credentials required.
const base='https://pitwall.test/api/live?op=';
const req=(op,opts={})=>new Request(base+op,opts);
delete process.env.OPENF1_USERNAME;delete process.env.OPENF1_PASSWORD;delete process.env.PITWALL_ACCESS_KEY;
let res=await GET(req('status'));assert.equal((await res.json()).configured,false);
assert.equal((await POST(req('frame',{method:'POST'}))).status,503);
process.env.OPENF1_USERNAME='mock-user';process.env.OPENF1_PASSWORD='mock-password';process.env.PITWALL_ACCESS_KEY='mock-long-private-key-421';
res=await GET(req('status'));assert.equal((await res.json()).configured,true);
assert.equal((await POST(req('frame',{method:'POST'}))).status,401);
assert.equal((await POST(req('unlock',{method:'POST',headers:{origin:'https://evil.test'},body:JSON.stringify({accessKey:process.env.PITWALL_ACCESS_KEY})}))).status,403);
assert.equal((await POST(req('unlock',{method:'POST',body:JSON.stringify({accessKey:'wrong'})}))).status,401);
res=await POST(req('unlock',{method:'POST',body:JSON.stringify({accessKey:process.env.PITWALL_ACCESS_KEY})}));
assert.equal(res.status,200);const setCookie=res.headers.get('set-cookie');
assert.match(setCookie,/HttpOnly/);assert.match(setCookie,/Secure/);assert.doesNotMatch(setCookie,/mock-long-private-key/);
assert.equal(res.headers.get('cache-control').includes('no-store'),true);const cookie=setCookie.split(';')[0];
assert.equal((await GET(req('status',{headers:{cookie}}))).status,200);
const now=Date.now(),iso=n=>new Date(now+n).toISOString();
const session={session_key:777,session_type:'Race',session_name:'Race',country_name:'Test',circuit_short_name:'Circuit',date_start:iso(-10*60e3),date_end:iso(90*60e3),year:new Date(now).getUTCFullYear(),is_cancelled:false};
const next={...session,session_key:778,date_start:iso(24*60*60e3),date_end:iso(25*60*60e3)};
const driver=(n,code,team)=>({driver_number:n,name_acronym:code,team_name:team,team_colour:'ff8500'});
const sets={
 drivers:[driver(4,'NOR','McLaren'),driver(81,'PIA','McLaren')],
 position:[{driver_number:4,position:1,date:iso(-5000)},{driver_number:81,position:2,date:iso(-5000)}],
 intervals:[{driver_number:4,gap_to_leader:null,interval:null,date:iso(-2000)},{driver_number:81,gap_to_leader:1.234,interval:1.234,date:iso(-2000)}],
 laps:[{driver_number:4,lap_number:6,lap_duration:91.123,date_start:iso(-100000),is_pit_out_lap:false},{driver_number:81,lap_number:6,lap_duration:91.456,date_start:iso(-90000),is_pit_out_lap:false}],
 race_control:[{date:iso(-590000),category:'SessionStatus',message:'SESSION STARTED'},{date:iso(-30000),category:'SafetyCar',message:'VIRTUAL SAFETY CAR DEPLOYED'}],
 stints:[{driver_number:4,lap_start:1,lap_end:6,tyre_age_at_start:0,compound:'MEDIUM'}],
 pit:[],weather:[{date:iso(-20000),air_temperature:19,track_temperature:26,rainfall:0,humidity:71}]
};
// Practice timing uses completed laps only and excludes pit-out laps.
const practice={...session,name:'Practice 1',type:'Practice'};
const practiceFrame=buildFrame(practice,{...sets,laps:[...sets.laps,{driver_number:81,lap_number:7,lap_duration:75,date_start:iso(-1000),is_pit_out_lap:false},{driver_number:81,lap_number:8,lap_duration:70,date_start:iso(-100000),is_pit_out_lap:true}]},now);
assert.equal(practiceFrame.kind,'timed');assert.equal(practiceFrame.timingBenchmark.code,'NOR');assert.equal(practiceFrame.timingBenchmark.best,91.123);
let calls=[];
globalThis.fetch=async(url,opts)=>{
 const u=new URL(url);calls.push([u.pathname,u.search]);
 if(u.pathname==='/token'){assert.equal(opts.method,'POST');assert.equal(opts.body.get('username'),'mock-user');assert.equal(opts.body.get('password'),'mock-password');return Response.json({access_token:'mock-upstream-token',expires_in:3600})}
 if(u.pathname==='/v1/sessions'){if(u.searchParams.get('session_key')){assert.equal(opts.headers.Authorization,'Bearer mock-upstream-token');return Response.json([fixture.race.session])}return Response.json([session,next])}
 assert.equal(opts.headers.Authorization,'Bearer mock-upstream-token');assert.equal(u.searchParams.get('session_key'),'777');
 const ep=u.pathname.split('/').at(-1);if(ep==='intervals')assert.ok(u.searchParams.get('date>'));
 if(ep==='location'){
  assert.ok(u.searchParams.get('date>')&&u.searchParams.get('date<'));
  if(u.searchParams.has('driver_number')){
   const n=Number(u.searchParams.get('driver_number')),lo=Date.parse(u.searchParams.get('date>'))+500,hi=Date.parse(u.searchParams.get('date<'))-500;
   return Response.json(Array.from({length:101},(_,i)=>({driver_number:n,date:new Date(lo+(hi-lo)*i/100).toISOString(),x:Math.round(1000*Math.cos(i*2*Math.PI/100)),y:Math.round(700*Math.sin(i*2*Math.PI/100))})));
  }
  return Response.json([{driver_number:4,date:iso(-3000),x:950,y:10},{driver_number:81,date:iso(-2000),x:800,y:200}]);
 }
 return Response.json(sets[ep]||[])
};
res=await POST(req('test',{method:'POST',headers:{cookie}}));assert.equal(res.status,200);const result=await res.json();assert.equal(result.ok,true);assert.doesNotMatch(JSON.stringify(result),/mock-upstream-token|mock-password/);
res=await POST(req('frame',{method:'POST',headers:{cookie}}));assert.equal(res.status,200);const frame=await res.json();
assert.equal(frame.circuit.status,'READY');assert.ok(frame.circuit.trace.length>45);assert.equal(frame.circuit.points.length,2);
assert.equal(frame.state,'active');assert.equal(frame.flag,'VSC');assert.equal(frame.rows[0].code,'NOR');assert.equal(frame.rows[1].gap,1.234);assert.equal(frame.lap,6);assert.equal(frame.weather[2],26);assert.equal(frame.next.id,778);assert.ok(frame.checkedAt);
assert.equal(res.headers.get('cache-control').includes('no-store'),true);
const count=calls.length;res=await POST(req('frame',{method:'POST',headers:{cookie}}));assert.equal((await res.json()).flag,'VSC');assert.equal(calls.length,count);
assert.doesNotMatch(JSON.stringify(frame),/mock-upstream-token|mock-password|mock-long-private-key/);
res=await POST(req('lock',{method:'POST',headers:{cookie}}));assert.match(res.headers.get('set-cookie'),/Max-Age=0/);
assert.equal((await POST(req('frame',{method:'POST'}))).status,401);
console.log('PASS: actual historical race/qualifying messages, scheduled/waiting/active/finished detection, phase boundaries, private access, OAuth and protected live polling with mocked transport, cache/coalescing and response privacy.');
