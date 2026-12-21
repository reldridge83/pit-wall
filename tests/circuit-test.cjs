const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),C=require('../circuit.js');require('../led.js');const L=globalThis.PitWallLED;
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
let total=0;
for(const [id,filename] of [[9947,'data/race.json'],[9943,'data/qual.json'],[11326,'data/replays/11326.json'],[9636,'data/replays/9636.json']]){
 const d=read(filename),m=read('data/circuits/'+id+'.json');
 assert.equal(m.sessionKey,id);assert.equal(Date.parse(m.start),Date.parse(d.start));assert.equal(m.duration,d.duration);assert.equal(m.source,'OpenF1 location');assert.ok(C.validTrace(m.trace));
 const projection=C.projection(m.trace,{x:3,y:10,w:122,h:44});assert.ok(projection);
 assert.ok(projection.path.every(([x,y])=>x>=3&&x<125&&y>=10&&y<54));
 for(const samples of Object.values(m.positions)){
  total+=samples.length;
  for(let i=0;i<samples.length;i++){
   const p=samples[i];assert.ok(p.length===3&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=(d.duration+1)*1000);
   if(i)assert.ok(p[0]>samples[i-1][0]);
  }
 }
 const t=Math.round(d.duration*.65)*1000,a=C.snapshot(m.positions,t),b=C.snapshot(m.positions,t+10000);
 assert.ok(a.length>=10&&b.length>=10);assert.notDeepEqual(a,b);
 const rows=d.drivers.map((x,i)=>({...x,followed:i<2,position:i+1}));
 const f=L.frame({page:'map',title:'Circuit',source:'REPLAY',rows,follow:rows.slice(0,2),readout:'LAP 23/52',circuit:{trace:m.trace,points:a,status:'READY'}});
 assert.equal(f.pixels.length,128*64*3);assert.ok(f.entries.includes('LAP 23/52'));assert.ok(f.pixels.some(x=>x>0));
 const stale=L.frame({page:'map',stale:true,rows,follow:rows.slice(0,2),circuit:{trace:m.trace,points:a,status:'READY'}});
 assert.ok(stale.entries.includes('STALE DATA'));
 console.log(id,'validated',a.length,'cars at',t/1000,'seconds,',m.trace.length,'trace points');
}
assert.ok(total>450000);
assert.deepEqual(C.snapshot({81:[[1000,10,20],[2000,30,40]]},999),[]);
assert.deepEqual(C.snapshot({81:[[1000,10,20],[2000,30,40]]},1999),[[81,10,20]]);
assert.deepEqual(C.snapshot({81:[[1000,10,20]]},4001),[]);
assert.deepEqual(C.snapshot({81:[[1000,10,20]]},4000),[[81,10,20]]);
assert.equal(C.projection([[1,2],[3,4]],{x:0,y:0,w:128,h:64}),null);
assert.ok(L.frame({page:'map',circuit:{status:'MAP UNAVAILABLE'}}).entries.includes('MAP UNAVAILABLE'));
// Exercise async bundled loading and real on-demand request shapes with a
// mocked provider, separate from the authentic saved session recordings.
(async()=>{
 const d=read('data/race.json');
 globalThis.fetch=async url=>({ok:true,json:async()=>read(url)});
 assert.equal(C.replay(d,100).status,'LOADING MAP');
 await new Promise(r=>setImmediate(r));
 assert.equal(C.replay(d,100).status,'READY');
 const mock={sessionKey:12345,start:'2025-01-01T12:00:00Z',duration:600,laps:{81:[[100,2,90,30,30,30,false]]}};
 let requests=[];
 globalThis.PitWallArchive={location:async(id,p)=>{
  requests.push(p);assert.equal(id,12345);
  assert.ok(p['date>']&&p['date<']);
  const lo=Date.parse(p['date>']),hi=Date.parse(p['date<']);
  if(p.driver_number)return Array.from({length:101},(_,i)=>({driver_number:81,date:new Date(lo+500+(hi-lo-1000)*i/100).toISOString(),x:Math.round(1000*Math.cos(i*Math.PI/50)),y:Math.round(600*Math.sin(i*Math.PI/50))}));
  return [{driver_number:81,date:'2025-01-01T12:01:39.500Z',x:900,y:100},{driver_number:81,date:'2025-01-01T12:01:40.500Z',x:800,y:200}];
 }};
 assert.equal(C.replay(mock,100).status,'LOADING MAP');await new Promise(r=>setImmediate(r));
 assert.equal(C.replay(mock,100).status,'LOADING POSITIONS');await new Promise(r=>setImmediate(r));
 const state=C.replay(mock,100);
 assert.ok(C.validTrace(state.trace));assert.deepEqual(state.points,[[81,900,100]]); // not future 100.5s
 assert.equal(requests.length,2);
 console.log('PASS:',total,'authentic sampled locations, validated same-session outlines, no future/stale samples, native maps, bundled/offline and bounded on-demand loading.');
})().catch(e=>{console.error(e);process.exit(1)});
