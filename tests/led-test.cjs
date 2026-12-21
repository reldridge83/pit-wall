const assert=require('node:assert/strict');
require('../led.js');
const L=globalThis.PitWallLED,penalty=[3072,'FIA STEWARDS: 10 SECOND TIME PENALTY FOR CAR 81 (PIA) - SAFETY CAR INFRINGEMENT','Other',null,25],noise=[[3080,'CAR 16 (LEC) TIME 1:45.101 DELETED - TRACK LIMITS AT TURN 4 LAP 25','Other',null,25],[3081,'WAVED BLUE FLAG FOR CAR 23 (ALB)','Flag','BLUE',25],[3083,'CLEAR IN TRACK SECTOR 5','Flag','CLEAR',25]];
const base={source:'REPLAY',title:'Silverstone',readout:'LAP 32/52',flag:'GREEN',alerts:true,limit:10,rows:Array.from({length:10},(_,i)=>({position:i+1,code:i===0?'NOR':i===1?'PIA':'ABC',color:'#ff8000',value:i===0?'LEADER':'+4.321',followed:i<2})),follow:[{position:1,code:'NOR',color:'#ff8000',value:'LEADER'},{position:2,code:'PIA',color:'#ff8000',value:'+4.321'}],followTitle:'McLaren',weather:[0,18,24,1],events:[penalty,...noise]};
const f=(page,extra={})=>L.frame({...base,page,...extra});
function chk(b){assert.equal(b.pixels.length,128*64*3);assert.ok(b.pixels.some(x=>x>0))}
const entries=b=>b.entries.join(' '),pixel=(b,x,y)=>[...b.pixels.slice((y*128+x)*3,(y*128+x)*3+3)];
for(const page of ['leaderboard','team','strategy','weather','control','countdown','drivers','teams','results'])chk(f(page));
assert.match(entries(f('leaderboard')), /MCLAREN.*CONDITIONS.*CONTROL L25.*PIA 10S PEN.*SC INFRINGE/);
assert.ok(f('leaderboard').entries.includes('10'));
// Distinct 4×5 N: both upright stems, descending diagonal, a full gap,
// and all remaining characters untruncated in driver and rainfall labels.
const newN=f('leaderboard',{limit:5,rows:[{position:1,code:'NOR',color:'#ff8000',value:'LEADER'}]});
const newM=f('leaderboard',{limit:5,rows:[{position:1,code:'MOR',color:'#ff8000',value:'LEADER'}]});
const masks=(b,x,y,w)=>Array.from({length:5},(_,j)=>Array.from({length:w},(_,i)=>pixel(b,x+i,y+j).some(Boolean)?1:0).reduce((a,v)=>a*2+v,0));
assert.deepEqual(masks(newN,13,16,4),[9,13,11,9,9]);
assert.deepEqual(masks(newM,13,16,3),[5,7,7,5,5]);
assert.deepEqual(masks(newN,17,16,1),[0,0,0,0,0]); // gap before O
assert.deepEqual(masks(newN,124,40,4),[9,13,11,9,9]); // RAIN ends at right edge
assert.ok(newN.entries.includes('NOR')&&newN.entries.includes('RAIN'));
assert.ok(f('leaderboard',{flag:'CHEQUERED'}).entries.includes('FINISH'));
assert.match(entries(f('weather')),/18°C.*24°C.*RAIN/);
const strategyDrivers=[{code:'PIA',color:'#ff8000',lap:29,st:[20,40,'MEDIUM',3],pit:1},{code:'NOR',color:'#ff8000',lap:29,st:[26,40,'INTERMEDIATE',0],pit:2}];
const strategy=f('strategy',{follow:strategyDrivers});
assert.match(entries(strategy),/TYRE STRATEGY.*PIA.*M 13 LAPS MEDIUM PIT STOPS 1.*NOR.*I 4 LAPS INTERMEDIATE PIT STOPS 2/);
assert.deepEqual(pixel(strategy,63,31),L.C.line);
assert.deepEqual(pixel(strategy,15,23),[255,210,82]); // tyre ring
assert.deepEqual(pixel(strategy,79,23),[84,226,161]); // intermediate ring
assert.match(entries(f('strategy',{follow:[{code:'ZZZ',unavailable:true}]})),/ZZZ NO TIMING/);
assert.match(entries(f('strategy',{follow:[{code:'PIA',lap:1,pit:null}]})),/TYRE UNKNOWN PIT STOPS -/);
assert.equal(L.strategyInfo({lap:10,st:[7,15,'HARD',null]}).age,null);
assert.equal(L.strategyInfo({lap:10,st:[7,15,'HARD',4]}).age,8);
assert.equal(L.strategyInfo({pit:0}).pit,0);
assert.equal(L.strategyInfo({pit:null}).pit,null);
assert.match(entries(f('weather',{weather:null})),/--.*--.*NO DATA/);
// Both renderers use the same rainfall observation, with real missing values
// kept distinct. The five-pixel label aligns with and does not overwrite temperatures.
for(const [rain,label,compact,dedicated,col] of [[0,'DRY','DRY','DRY',L.C.white],[1,'RAIN','RAIN','RAIN',L.C.blue],[null,'UNKNOWN','N/A','NO DATA',L.C.muted],['0','DRY','DRY','DRY',L.C.white],['1','RAIN','RAIN','RAIN',L.C.blue]]){
 const w=[0,19,25,rain],board=f('leaderboard',{weather:w}),missing=f('leaderboard',{weather:[0,19,25,null]});
 assert.equal(L.conditionLabel(w),label);
 assert.ok(board.entries.includes('AIR 19°C')&&board.entries.includes('TRK 25°C')&&board.entries.includes(compact));
 assert.ok(f('weather',{weather:w}).entries.includes(dedicated));
 for(let y=0;y<64;y++)for(let x=0;x<128;x++)if(x<105||y<40||y>44)assert.deepEqual(pixel(board,x,y),pixel(missing,x,y));
 assert.ok(Array.from({length:5},(_,j)=>Array.from({length:23},(_,i)=>pixel(board,105+i,40+j))).flat().some(p=>p.every((v,i)=>v===col[i])));
}
// The footer is explicit, including zero, unknown and two-digit stop counts.
for(const pit of [0,1,12,null]){
 const drivers=[{position:1,code:'PIA',value:'LEADER',tyre:'I',pit},{position:2,code:'NOR',value:'+4.056',tyre:'M',pit}];
 for(const follow of [drivers,drivers.slice(0,1)]){
  const b=f('team',{follow});
  assert.equal(b.entries.filter(s=>s==='PIT STOPS '+(pit??'-')).length,follow.length);
  assert.ok(!b.entries.some(s=>/^[IM] PIT/.test(s)));
  assert.ok(!f('team',{follow,qual:true}).entries.some(s=>s.startsWith('PIT STOPS')));
 }
}
assert.equal(L.conditionLabel(null),'UNKNOWN');
assert.equal(L.conditionLabel([0,19,25,undefined]),'UNKNOWN');
assert.match(entries(f('control')),/PIA 10S PEN.*10 SECOND TIME PENALTY FOR CAR 81.*SAFETY CAR INFRINGEMENT/);
assert.deepEqual(L.controlEvents([penalty,...noise]).map(x=>x.e),[penalty]);
assert.ok(L.controlEvents([penalty,...noise],true).some(x=>x.kind==='LAP DELETED'));
const investigation=[3200,'FIA STEWARDS: Q1 INCIDENT INVOLVING CARS 22 (TSU), 12 (ANT), 81 (PIA), 6 (HAD), 23 (ALB) WILL BE INVESTIGATED AFTER THE SESSION - FAILING TO FOLLOW RACE DIRECTORS INSTRUCTIONS - MAXIMUM DELTA TIME','Other',null,null];
const plan=L.controlPlan([penalty,investigation],true);
assert.equal(plan.pages.length,3);
assert.equal(plan.pages[0].part,1);assert.equal(plan.pages[1].part,2);
assert.equal(plan.pages[0].msg,plan.pages[1].msg);
assert.match(entries(f('control',{events:[penalty,investigation],qual:true,controlAge:7000})),/MAXIMUM DELTA TIME/);
assert.match(entries(f('control',{events:[penalty,investigation],qual:true,controlAge:14000})),/10 SECOND TIME PENALTY/);
// Only the regular leaderboard carries a flag badge, confined to the seven
// existing header rows (even with ten driver rows).
for(const [flag,color,text] of [['GREEN',L.C.green,'GREEN'],['RED',L.C.red,'RED'],['SC',L.C.yellow,'SC'],['VSC',L.C.yellow,'VSC'],['YELLOW',L.C.yellow,'YELLOW'],['CHEQUERED',L.C.white,'FINISH']]){
 for(const limit of [5,8,10]){
  const b=f('leaderboard',{flag,limit}),noFlag=f('leaderboard',{flag:null,limit});
  assert.deepEqual(pixel(b,103,0),color);assert.deepEqual(pixel(b,127,6),color);assert.ok(b.entries.includes(text));
  for(let y=7;y<64;y++)for(let x=0;x<128;x++)assert.deepEqual(pixel(b,x,y),pixel(noFlag,x,y));
  assert.doesNotMatch(entries(b),/SESSION SUSPENDED/);
 }
 for(const page of ['team','strategy','weather','control','countdown','drivers','teams','results']){
  assert.deepEqual(f(page,{flag}).pixels,f(page,{flag:null}).pixels);
  assert.deepEqual(f(page,{flag}).entries,f(page,{flag:null}).entries);
 }
}
const popup=f('leaderboard',{flag:'SC',alert:{style:'sc',title:'SAFETY CAR',expectedFlag:'SC'}});
assert.deepEqual(pixel(popup,127,0),L.C.yellow); // full-width border
assert.deepEqual(pixel(popup,127,2),[0,0,0]); // no duplicate flag box
assert.deepEqual(pixel(popup,103,5),[0,0,0]);
assert.match(entries(popup),/REPLAY SAFETY CAR/);
assert.ok(!popup.entries.includes('SC'));
assert.match(entries(f('leaderboard',{flag:'RED',alert:{style:'red',title:'RED FLAG',expectedFlag:'RED'}})),/RED FLAG.*SESSION SUSPENDED/);
assert.match(entries(f('weather',{flag:'VSC',alert:{style:'sc',title:'VIRTUAL SC',expectedFlag:'VSC'}})),/VSC.*VIRTUAL SAFETY CAR/);
assert.match(entries(f('leaderboard',{flag:'GREEN',alert:{style:'red',title:'RED FLAG',expectedFlag:'RED'}})),/GREEN.*MCLAREN/);
assert.doesNotMatch(entries(f('leaderboard',{flag:'RED',stale:true,alert:{style:'red',title:'RED FLAG',expectedFlag:'RED'}})),/SESSION SUSPENDED/);
assert.deepEqual(pixel(f('leaderboard',{flag:'RED',stale:true}),103,0),L.C.muted);
// Dedicated timing popup headlines, colours and full three-decimal time on 128×64.
const leader=f('weather',{alert:{type:'timing',style:'leader',title:'NEW LEADER',driver:'NOR',previous:'PIA'}});
assert.match(entries(leader),/NEW LEADER.*NOR P1.*PREVIOUS: PIA/);
assert.deepEqual(pixel(leader,127,0),L.C.orange);
const fastest=f('team',{alert:{type:'timing',style:'fastest',title:'FASTEST LAP',driver:'PIA',value:'1:24.995',context:'Q3',improvement:'-0.272s'}});
assert.match(entries(fastest),/FASTEST LAP.*PIA.*1:24.995.*Q3 -0.272S/);
assert.deepEqual(pixel(fastest,127,0),L.C.purple);
for(let x=0;x<128;x++){assert.deepEqual(pixel(fastest,x,33),[0,0,0]);assert.deepEqual(pixel(fastest,x,55),[0,0,0]);}
// Large letterforms remain native matrix pixels. Check P's bowl and the
// diagonal of 2 at 3× scale, plus the round degree symbol at 2× scale.
const typography=f('team',{followTitle:'Ferrari',follow:[{position:2,code:'HAM',color:'#ff4545',value:'+5.361',tyre:'I',pit:0},{position:15,code:'LEC',color:'#ff4545',value:'+41.447',tyre:'M',pit:0}]});
assert.match(entries(typography),/HAM P2 \+5\.361.*LEC P15 \+41\.447/);
for(const [x,y] of [[15,25],[26,25],[29,28],[15,45],[46,31],[43,34],[40,37],[37,40],[34,44]])assert.deepEqual(pixel(typography,x,y),L.C.white,'font stroke '+x+','+y);
assert.deepEqual(pixel(typography,29,45),[0,0,0]); // P's lower right remains open
assert.deepEqual(pixel(typography,46,37),[0,0,0]); // diagonal 2, not a boxy Z
const temperatures=f('weather',{weather:[0,19,25,0]});
assert.match(entries(temperatures),/19°C.*25°C/);
for(const [x,y] of [[100,22],[98,24],[105,24],[100,28]])assert.deepEqual(pixel(temperatures,x,y),L.C.white);
assert.deepEqual(pixel(temperatures,101,24),[0,0,0]); // unlit centre of degree sign
// Text, even with a three-digit gap, stays in its original half of the matrix.
const wideGap=f('team',{follow:[{position:20,code:'HAM',value:'+123.456'},{position:19,code:'LEC',value:'+456.789'}]});
assert.ok(wideGap.entries.includes('+123.456')&&wideGap.entries.includes('+456.789'));
for(let y=47;y<58;y++)assert.deepEqual(pixel(wideGap,63,y),L.C.line);
assert.match(entries(f('countdown',{next:null})),/CALENDAR.*UPDATE NEEDED/);
assert.match(entries(f('countdown',{next:{circuit:'Suzuka',date:'2027-03-01T00:00:00Z'},now:Date.parse('2027-02-28T00:00:00Z')})),/SUZUKA.*01 DAYS/);
console.log('PASS: 128×64 framebuffers, filtered race-control summaries, complete paginated decisions, leaderboard-only compact status box, conventional large glyphs, bounded alert model, stale feed override and countdown.');
if(process.env.LED_PREVIEW){const fs=require('node:fs');for(const [p,extra] of [['leaderboard',{flag:'SC',limit:5}],['team',{flag:'VSC'}],['control',{flag:'GREEN'}],['weather',{flag:'RED'}],['leaderboard10',{flag:'YELLOW',limit:10}]]){const b=f(p==='leaderboard10'?'leaderboard':p,extra);fs.writeFileSync('/tmp/pit-v150-'+p+'.ppm',Buffer.concat([Buffer.from('P6\n128 64\n255\n'),Buffer.from(b.pixels)]))}}
