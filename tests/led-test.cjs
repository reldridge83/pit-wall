const assert=require('node:assert/strict');
require('../led.js');
const L=globalThis.PitWallLED,base={source:'REPLAY',title:'Silverstone',readout:'LAP 32/52',flag:'GREEN',alerts:true,limit:10,rows:Array.from({length:10},(_,i)=>({position:i+1,code:i===0?'NOR':i===1?'PIA':'ABC',color:'#ff8000',value:i===0?'LEADER':'+4.321',followed:i<2})),follow:[{position:1,code:'NOR',color:'#ff8000',value:'LEADER'},{position:2,code:'PIA',color:'#ff8000',value:'+4.321'}],followTitle:'McLaren',weather:[0,18,24,1],events:[[150,'10 SECOND TIME PENALTY FOR CAR 81 (PIA) CAUSING A COLLISION']]};
const f=(page,extra={})=>L.frame({...base,page,...extra});
function chk(b){assert.equal(b.pixels.length,128*64*3);assert.ok(b.pixels.some(x=>x>0))}
for(const page of ['leaderboard','team','weather','control','countdown','drivers','teams','results'])chk(f(page));
assert.match(f('leaderboard').entries.join(' '),/MCLAREN.*CONDITIONS.*RACE CONTROL/);
assert.ok(f('leaderboard').entries.includes('10'));
assert.match(f('weather').entries.join(' '),/18°C.*24°C.*RAIN/);
assert.match(f('weather',{weather:null}).entries.join(' '),/--.*--.*RAIN UNKNOWN/);
assert.match(f('control').entries.join(' '),/10 SECOND TIME PENALTY FOR CAR 81.*CAUSING A COLLISION/);
assert.match(f('leaderboard',{flag:'RED'}).entries.join(' '),/RED FLAG.*SESSION SUSPENDED/);
assert.match(f('weather',{flag:'VSC',alert:{style:'sc',title:'VIRTUAL SC'}}).entries.join(' '),/VSC.*VIRTUAL SAFETY CAR/);
assert.match(f('leaderboard',{flag:'SC'}).entries.join(' '),/LAP 32\/52.*SC/);
assert.doesNotMatch(f('leaderboard',{flag:'RED',stale:true}).entries.join(' '),/SESSION SUSPENDED/);
assert.match(f('countdown',{next:null}).entries.join(' '),/CALENDAR.*UPDATE NEEDED/);
assert.match(f('countdown',{next:{circuit:'Suzuka',date:'2027-03-01T00:00:00Z'},now:Date.parse('2027-02-28T00:00:00Z')}).entries.join(' '),/SUZUKA.*01 DAYS/);
console.log('PASS: true 128×64 framebuffers, all eight screens, missing data, ten rows, persistent/temporary alerts, stale feed override and countdown.');
// Optional frame export for visual inspection of true pixel layout.
if(process.env.LED_PREVIEW){const fs=require('node:fs'); for(const p of ['leaderboard','team','weather','control']){let b=f(p);fs.writeFileSync('/tmp/pit-'+p+'.ppm',Buffer.concat([Buffer.from('P6\n128 64\n255\n'),Buffer.from(b.pixels)]))}let b=f('leaderboard',{flag:'RED'});fs.writeFileSync('/tmp/pit-red.ppm',Buffer.concat([Buffer.from('P6\n128 64\n255\n'),Buffer.from(b.pixels)]))}
