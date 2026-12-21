import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import R from '../remote-shared.js';
import {createRemoteHandler,fileStore,redisStore} from '../server/remote-service.mjs';
const dir=await mkdtemp(join(tmpdir(),'pitwall-remote-test-')),path=join(dir,'state.json'),key='test-only-not-a-real-key-123456789';
const handler=createRemoteHandler({key,store:fileStore(path),local:true});
const call=(op,body={},authorization=key,origin)=>handler(new Request('http://localhost/api/remote?op='+op,{method:'POST',headers:{...(authorization?{Authorization:'Bearer '+authorization}:{}),...(origin?{Origin:origin}:{})},body:JSON.stringify(body)}));
const read=async(op,body={})=>{const r=await call(op,body);assert.equal(r.status,200);return (await r.json()).state};
try{
 assert.equal((await call('status',{},'')).status,200);
 assert.equal((await call('read',{},'wrong')).status,401);
 assert.equal((await call('read',{},key,'https://evil.example')).status,403);
 assert.equal(await read('read'),null);
 assert.equal((await call('patch',{patch:{brightness:80},expectedRevision:0})).status,409);
 const initial=R.snapshot({team:'McLaren',brightness:90});assert.equal(initial.timingAlerts,true);
 const oldClient={...initial};delete oldClient.timingAlerts;oldClient.rotationSeconds={...oldClient.rotationSeconds};for(const k of ['weekend','clock','favourites','podium'])delete oldClient.rotationSeconds[k];
 const a=await read('link',{settings:oldClient,display:{appliedRevision:0,mode:'Race replay',page:'Leaderboard',brightness:90,roster:[{code:'PIA',name:'Oscar Piastri',team:'McLaren',color:'#F47600',secret:'do not copy'}],accessKey:'never expose'}});
 assert.equal(a.revision,1);assert.equal(a.settings.timingAlerts,true);assert.equal(a.settings.rotationSeconds.weekend,20);assert.equal(a.settings.rotationSeconds.clock,15);assert.equal(a.display.roster[0].code,'PIA');
 assert.doesNotMatch(JSON.stringify(a),/secret|never expose|test-only/);
 // Reject arbitrary fields, duplicates, invalid numeric and time settings.
 for(const patch of [{lastMode:'auto'},{accessKey:'secret'},{brightness:101},{nightStart:'24:00'},{followDrivers:['PIA','PIA']},{followMode:'drivers',followDrivers:[]},{rotationSeconds:{team:999}}])assert.equal((await call('patch',{patch,expectedRevision:1})).status,400);
 const b=await read('patch',{patch:{followMode:'drivers',followDrivers:['PIA','NOR'],nightSleep:true,timingAlerts:false,brightness:65},expectedRevision:1});
 assert.equal(b.revision,2);assert.equal(b.settings.brightness,65);assert.equal(b.settings.timingAlerts,false);assert.deepEqual(b.settings.followDrivers,['PIA','NOR']);
 assert.equal((await call('patch',{patch:{brightness:70},expectedRevision:1})).status,409);
 const c=await read('sync',{patch:{delay:25},display:{appliedRevision:2,mode:'Race replay',brightness:65}});
 assert.equal(c.revision,3);assert.equal(c.settings.brightness,65);assert.equal(c.settings.delay,25);assert.equal(c.display.appliedRevision,2);
 const d=await read('sync',{patch:{},display:{appliedRevision:3,brightness:0}});assert.equal(d.revision,3);assert.equal(d.display.appliedRevision,3);assert.equal(d.display.brightness,0);
 // Reconnect never silently overwrites server state with first-time settings.
 const again=await read('link',{settings:initial,display:{appliedRevision:0}});assert.equal(again.settings.brightness,65);
 // Real file storage survives a new handler (as on a server restart).
 const restarted=createRemoteHandler({key,store:fileStore(path),local:true});
 const stored=await (await restarted(new Request('http://localhost/api/remote?op=read',{method:'POST',headers:{Authorization:'Bearer '+key},body:'{}'}))).json();
 assert.equal(stored.state.settings.brightness,65);
 // Two simultaneous phone saves cannot lose updates unnoticed.
 const races=await Promise.all([call('patch',{patch:{brightness:70},expectedRevision:3}),call('patch',{patch:{brightness:75},expectedRevision:3})]);
 assert.deepEqual(races.map(x=>x.status).sort(),[200,409]);
 // A legacy phone sends only its original rotation keys; preserve new settings.
 const current=await read('read'),full={...current.settings.rotationSeconds,clock:0};
 const changed=await read('patch',{patch:{rotationSeconds:full},expectedRevision:current.revision});
 const legacy={...oldClient.rotationSeconds,team:30};const migrated=await read('patch',{patch:{rotationSeconds:legacy},expectedRevision:changed.revision});
 assert.equal(migrated.settings.rotationSeconds.clock,0);assert.equal(migrated.settings.rotationSeconds.team,30);
 // Mock the documented Redis REST command transport, including CAS return shape.
 let storedRaw=null;const oldFetch=globalThis.fetch;
 globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://redis.example');assert.equal(opts.headers.Authorization,'Bearer test-token');const args=JSON.parse(opts.body);assert.match(args[0],/GET|EVAL/);
  if(args[0]==='GET')return Response.json({result:storedRaw});
  const [op,lua,count,redisKey,flag,old,value]=args;assert.equal(count,1);assert.match(redisKey,/pitwall:remote:v1:/);assert.match(lua,/redis.call/);if(flag==='0'?storedRaw===null:storedRaw===old){storedRaw=value;return Response.json({result:1})}return Response.json({result:0});
 };
 try{const cloud=createRemoteHandler({key,store:redisStore('https://redis.example','test-token',key)});let r=await cloud(new Request('https://example.com/api/remote?op=link',{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify({settings:initial,display:{}})}));assert.equal(r.status,200);assert.equal((await r.json()).pollSeconds,12);assert.ok(storedRaw)}finally{globalThis.fetch=oldFetch}
 console.log('PASS: remote authorization, independent durable state, strict patch validation, stale revision conflict, atomic save, display acknowledgements, restart persistence and mocked cloud storage transport.');
}finally{await rm(dir,{recursive:true,force:true})}
