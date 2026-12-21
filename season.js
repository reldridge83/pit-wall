/* Between-race data and UK-local formatting. No live credentials required. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PitWallSeason=api})(globalThis,()=>{
 'use strict';
 const zone='Europe/London',when=x=>Date.parse(x),finite=x=>typeof x==='number'&&Number.isFinite(x);
 const day=new Intl.DateTimeFormat('en-GB',{timeZone:zone,weekday:'short'});
 const hm=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const date=new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',year:'numeric'});
 const zoneName=new Intl.DateTimeFormat('en-GB',{timeZone:zone,timeZoneName:'short'});
 const sessionNames={'Practice 1':'Practice 1','Practice 2':'Practice 2','Practice 3':'Practice 3','Sprint Qualifying':'Sprint Qualifying','Sprint':'Sprint','Qualifying':'Qualifying','Race':'Race'};
 const labels={'Practice 1':'FP1','Practice 2':'FP2','Practice 3':'FP3','Sprint Qualifying':'SPRINT QUAL','Sprint':'SPRINT','Qualifying':'QUALIFYING','Race':'RACE'};
 const dateLabel=t=>date.format(new Date(t));
 const clock=now=>({time:hm.format(new Date(now)),day:day.format(new Date(now)),date:dateLabel(now),zone:zoneName.formatToParts(new Date(now)).find(x=>x.type==='timeZoneName')?.value||'UK'});
 function schedule(rows){
  const valid=rows.filter(x=>!x.is_cancelled&&Object.hasOwn(sessionNames,x.session_name)&&Number.isInteger(x.session_key)&&Number.isInteger(x.meeting_key)&&Number.isFinite(when(x.date_start)));
  return valid.filter(x=>x.session_name==='Race').map(x=>({
   date:x.date_start,end:Number.isFinite(when(x.date_end))?x.date_end:null,year:x.year,country:x.country_name,circuit:x.circuit_short_name,location:x.location,sessionKey:x.session_key,meetingKey:x.meeting_key,
   sessions:valid.filter(s=>s.meeting_key===x.meeting_key).sort((a,b)=>when(a.date_start)-when(b.date_start)).map(s=>({name:s.session_name,start:s.date_start,end:Number.isFinite(when(s.date_end))?s.date_end:null,id:s.session_key}))
  })).sort((a,b)=>when(a.date)-when(b.date));
 }
 function weekend(d,now=Date.now()){
  const gp=(d.calendar||[]).find(x=>Math.max(when(x.date),when(x.end)||0)>now);
  if(!gp)return null;
  const sessions=(gp.sessions||[]).map(s=>({...s,label:labels[s.name]||s.name,day:day.format(new Date(s.start)),time:hm.format(new Date(s.start)),past:when(s.end||s.start)<=now,active:when(s.start)<=now&&when(s.end)>now}));
  const next=sessions.findIndex(s=>when(s.start)>now);
  return {...gp,dateLabel:dateLabel(gp.date),sessions:sessions.map((s,i)=>({...s,next:i===next}))};
 }
 function result(x){return !x?'—':x.dsq?'DSQ':x.dns?'DNS':x.dnf?'DNF':x.pos?'P'+x.pos:'—'}
 function focus(d,opts){
  const team=opts.team&&opts.team!=='none'?d.teams.find(t=>t.name===opts.team):null;
  const codes=opts.followMode==='drivers'?(opts.followDrivers||[]):d.drivers.filter(x=>x.team===(opts.followMode==='team'?opts.followTeam:opts.team)).slice(0,2).map(x=>x.code);
  const drivers=codes.slice(0,2).map(code=>{const driver=d.drivers.find(x=>x.code===code),last=d.lastResults.find(x=>x.code===code);return {code,color:driver?.color||last?.color,position:driver?.pos,points:driver?.points,last:result(last)}});
  return {team,teamName:opts.team==='none'?'':opts.team,drivers,year:String(d.standingsDate||'').slice(0,4)};
 }
 const raceNames={Sakhir:'Bahrain',Jeddah:'Saudi Arabian',Melbourne:'Australian',Suzuka:'Japanese',Shanghai:'Chinese',Miami:'Miami',Montreal:'Canadian','Monte Carlo':'Monaco','Algarve International Circuit':'Portuguese',Silverstone:'British',Spielberg:'Austrian','Spa-Francorchamps':'Belgian',Hungaroring:'Hungarian',Monza:'Italian',Madring:'Spanish',Baku:'Azerbaijan',Istanbul:'Turkish',Singapore:'Singapore',Austin:'United States','Mexico City':'Mexico City',Interlagos:'São Paulo','Las Vegas':'Las Vegas',Lusail:'Qatar','Yas Marina Circuit':'Abu Dhabi'};
 const eventName=x=>raceNames[x.circuit]||x.country||x.circuit;
 const driver=x=>({n:x.driver_number,code:x.name_acronym||'#'+x.driver_number,name:x.full_name||'Driver '+x.driver_number,team:x.team_name||'',color:/^[0-9a-f]{6}$/i.test(x.team_colour||'')?'#'+x.team_colour:'#A5A8AD'});
 function classification(race,raw,previous){
  const map=new Map([...(previous?.drivers||[]).map(x=>[x.n,x]),...raw.drivers.map(x=>[x.driver_number,driver(x)])]);
  const has=x=>map.has(x.driver_number),pos=x=>Number.isInteger(x)&&x>0;
  const standings=raw.championship_drivers.filter(x=>pos(x.position_current));
  const teams=raw.championship_teams.filter(x=>pos(x.position_current));
  const results=raw.session_result.filter(x=>pos(x.position)||x.dnf||x.dns||x.dsq);
  // Incomplete provisional/locked feeds must never replace a complete snapshot.
  if(raw.drivers.length<20||standings.length<20||teams.length<10||results.length<18||results.length<Math.floor(raw.drivers.length*.8)||new Set(results.map(x=>x.driver_number)).size!==results.length||!standings.every(x=>finite(x.points_current))||!teams.every(x=>x.team_name&&finite(x.points_current))||!results.every(has)||![1,2,3].every(p=>results.some(x=>x.position===p&&!x.dsq&&!x.dns&&!x.dnf))||!teams.some(x=>x.position_current===1)||!standings.some(x=>x.position_current===1))return null;
  return {standingsDate:race.date.slice(0,10),standingsEvent:race.year+' '+eventName(race)+' Grand Prix',standingsSession:race.sessionKey,
   drivers:standings.map(x=>({...(map.get(x.driver_number)||driver(x)),pos:x.position_current,points:x.points_current})).sort((a,b)=>a.pos-b.pos),
   teams:teams.map(x=>({name:x.team_name,pos:x.position_current,points:x.points_current})).sort((a,b)=>a.pos-b.pos),
   lastResults:results.map(x=>({...map.get(x.driver_number),pos:pos(x.position)?x.position:null,points:x.points,gap:x.gap_to_leader,dnf:x.dnf,dns:x.dns,dsq:x.dsq})).sort((a,b)=>(a.pos??Infinity)-(b.pos??Infinity))};
 }
 async function refresh(d,request,now=Date.now()){
  const year=Number(new Intl.DateTimeFormat('en',{timeZone:zone,year:'numeric'}).format(new Date(now)));
  let calendar=d.calendar.slice(),changed=false;
  // Only replace a season calendar if the feed contains a coherent full-year schedule.
  for(const y of [year,...(calendar.some(x=>x.year===year+1)?[year+1]:[])]){
   try{
    const fresh=schedule(await request('sessions',{year:y})).filter(x=>x.year===y);
    if(fresh.length>=20&&new Set(fresh.map(x=>x.meetingKey)).size===fresh.length&&fresh.every(x=>x.sessions.length>=4)){
     calendar=[...calendar.filter(x=>x.year!==y),...fresh].sort((a,b)=>when(a.date)-when(b.date));changed=true;
    }
   }catch{}
  }
  let out=changed?{...d,calendar,calendarChecked:new Date(now).toISOString()}:d;
  const race=calendar.filter(x=>when(x.end)>0&&when(x.end)+2*3600000<=now&&x.date.slice(0,10)>=(d.standingsDate||'')).at(-1);
  if(race&&race.date.slice(0,10)>(d.standingsDate||'')){
   try{
    const raw={};for(const key of ['drivers','session_result','championship_drivers','championship_teams'])raw[key]=await request(key,{session_key:race.sessionKey});
    const next=classification(race,raw,d);if(next)out={...out,...next,asOf:new Date(now).toISOString().slice(0,10)};
   }catch{}
  }
  return out;
 }
 return {clock,weekend,schedule,focus,result,refresh,classification,eventName};
});
