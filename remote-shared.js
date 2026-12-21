/* Shared, deliberately narrow settings contract: never accepts live keys,
   tokens, playback state, URL or arbitrary HTML. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PitWallRemote=api})(globalThis,()=>{
 const durations=[0,5,8,10,15,20,30,45,60];
 const rotation={leaderboard:20,team:10,strategy:8,weather:5,control:10,map:15,countdown:15,weekend:20,drivers:15,teams:15,favourites:15,podium:10,results:15,clock:15};
 const labels={leaderboard:'Leaderboard',team:'Following',strategy:'Tyre strategy',weather:'Track conditions',control:'Race control',map:'Circuit map',countdown:'Countdown',weekend:'Weekend schedule',favourites:'Following & favourite team',podium:'Last race podium',clock:'Clock & date',drivers:'Driver standings',teams:'Constructor standings',results:'Latest results'};
 const base={team:'McLaren',followMode:'favourite',followTeam:'',followDrivers:[],brightness:100,nightDimming:true,nightStart:'22:00',nightEnd:'07:00',nightBrightness:35,nightSleep:false,displayAuto:true,displayRows:'5',displayStyle:'led',raceAlerts:true,timingAlerts:true,delay:0,keepAwake:false,rotationSeconds:rotation};
 const keys=Object.keys(base),bools=['nightDimming','nightSleep','displayAuto','raceAlerts','timingAlerts','keepAwake'];
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const str=(x,max=60)=>typeof x==='string'&&x.length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
 const clock=x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
 const stepped=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max&&n%5===0;
 function valid(k,v){
  if(bools.includes(k))return typeof v==='boolean';
  if(k==='team'||k==='followTeam')return str(v)&&(k==='followTeam'||v.length>0);
  if(k==='followMode')return ['favourite','team','drivers'].includes(v);
  if(k==='followDrivers')return Array.isArray(v)&&v.length<=2&&new Set(v).size===v.length&&v.every(x=>typeof x==='string'&&/^[A-Z0-9]{2,4}$/.test(x));
  if(k==='brightness')return stepped(v,40,100);
  if(k==='nightBrightness')return stepped(v,15,100);
  if(k==='delay')return stepped(v,0,120);
  if(k==='nightStart'||k==='nightEnd')return clock(v);
  if(k==='displayRows')return ['5','8','10'].includes(v);
  if(k==='displayStyle')return ['led','classic'].includes(v);
  if(k==='rotationSeconds')return obj(v)&&Object.keys(v).every(p=>own(rotation,p)&&durations.includes(v[p]))&&['leaderboard','team','strategy','weather','control','map','countdown','drivers','teams','results'].every(p=>own(v,p));
  return false;
 }
 function copy(v){return JSON.parse(JSON.stringify(v))}
 function snapshot(x={}){
  const result={};
  for(const k of keys){let v=x[k];if(k==='rotationSeconds')v={...rotation,...(obj(v)?v:{})};result[k]=copy(valid(k,v)?v:base[k])}
  return result;
 }
 function patch(x){
  if(!obj(x)||Object.keys(x).some(k=>!keys.includes(k)||!valid(k,x[k])))throw Error('Invalid display settings.');
  return copy(x);
 }
 function check(s){if(s.followMode==='team'&&!s.followTeam)throw Error('Choose a team to follow.');if(s.followMode==='drivers'&&!s.followDrivers.length)throw Error('Choose at least one driver.');return s}
 function diff(a,b){const p={};for(const k of keys)if(JSON.stringify(a[k])!==JSON.stringify(b[k]))p[k]=copy(b[k]);return p}
 function roster(rows){const out=[],seen=new Set;for(const x of Array.isArray(rows)?rows.slice(0,100):[]){if(!x||typeof x.code!=='string'||!/^[A-Z0-9]{2,4}$/.test(x.code)||!str(x.team)||!x.team||seen.has(x.code))continue;seen.add(x.code);out.push({code:x.code,name:str(x.name,100)?x.name:x.code,team:x.team,color:/^#[0-9a-f]{6}$/i.test(x.color)?x.color:'#a5a8ad'})}return out}
 const endpoint='/api/remote';
 async function request(op,key,body){
  const res=await fetch(endpoint+'?op='+encodeURIComponent(op),{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body||{}),signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(12000):undefined});
  let value;try{value=await res.json()}catch{throw Error('Remote server unavailable. Check the setup instructions.')}
  if(!res.ok){const e=new Error(value.error||'Remote server unavailable.');e.status=res.status;e.state=value.state;throw e}
  return value;
 }
 function getKey(role){try{return localStorage.getItem('pitwall-remote-'+role)||''}catch{return ''}}
 function setKey(role,key){try{if(key)localStorage.setItem('pitwall-remote-'+role,key);else localStorage.removeItem('pitwall-remote-'+role)}catch{}}
 return {base,keys,rotation,labels,durations,snapshot,patch,check,diff,roster,request,getKey,setKey};
});
