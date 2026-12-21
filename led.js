/* 128 x 64 framebuffer. Rendering functions deliberately have no DOM dependency
   so the same pixel layouts can be used as a reference for the Pi renderer. */
(function(root){
'use strict';
const W=128,H=64;
const C={white:[245,245,238],muted:[142,154,166],dim:[54,65,76],line:[30,43,55],orange:[255,130,30],green:[38,235,110],yellow:[255,203,32],red:[255,36,45],purple:[202,115,255],blue:[77,173,255]};
const glyphs={
 A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34653',H:'55755',I:'72227',J:'11153',K:'55655',L:'44447',M:'57755',N:[9,13,11,9,9],O:'25552',P:'75744',Q:'25573',R:'75655',S:'34616',T:'72222',U:'55557',V:'55552',W:'55775',X:'55255',Y:'55222',Z:'71247',
 '0':'75557','1':'26227','2':'71747','3':'71617','4':'55711','5':'74617','6':'74657','7':'71111','8':'75757','9':'75717',
 ' ':'00000','.':'00002',':':'02020','-':'00700','+':'02720','/':'11244','%':'51245','?':'71202','#':'57575','>':'42124','=':'07070','!':'22202',"'":'22000','°':'25200','~':'03500','_':'00007','&':'25453'
};
/* The large display uses its own conventional 5×7 letterforms.
   Small status/leaderboard labels keep the separate compact 3×5 font.
   Row masks describe individual matrix pixels, not a browser font. */
const largeGlyphs={
 A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[14,17,16,16,16,17,14],D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],G:[14,17,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[31,4,4,4,4,4,31],J:[7,2,2,2,18,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,25,21,19,17,17,17],O:[14,17,17,17,17,17,14],P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,27,17],X:[17,17,10,4,10,17,17],Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],
 '0':[14,17,17,17,17,17,14],'1':[4,12,4,4,4,4,14],'2':[14,17,1,2,4,8,31],'3':[30,1,1,14,1,1,30],'4':[2,6,10,18,31,2,2],'5':[31,16,16,30,1,1,30],'6':[14,16,16,30,17,17,14],'7':[31,1,2,4,8,8,8],'8':[14,17,17,14,17,17,14],'9':[14,17,17,15,1,1,14],
 ' ':[0,0,0,0,0,0,0],'.':[0,0,0,0,0,3,3],':':[0,3,3,0,3,3,0],'-':[0,0,0,31,0,0,0],'+':[0,4,4,31,4,4,0],'/':[1,1,2,4,8,16,16],'%':[25,25,2,4,8,19,19],'?':[14,17,1,2,4,0,4],'#':[10,10,31,10,31,10,10],'>':[16,8,4,2,4,8,16],'=':[0,0,31,0,31,0,0],'!':[1,1,1,1,1,0,1],"'":[3,3,1,0,0,0,0],'°':[6,9,9,6,0,0,0],'~':[0,0,0,9,22,0,0],'_':[0,0,0,0,0,0,31],'&':[12,18,20,8,21,18,13]
};
const narrow={' ':3,'.':2,':':2,'!':1,"'":2,'°':4};
// Round the glyph dimensions at the actual target height. Proportional
// punctuation keeps complete three-decimal gaps inside a 63-pixel half-panel.
function largeMetrics(s,h){
 const gap=Math.max(1,Math.round(h/7)),glyphs=[...s].map(ch=>{const nativeWidth=narrow[ch]||5;return {rows:largeGlyphs[ch]||largeGlyphs['?'],nativeWidth,w:Math.max(1,Math.round(nativeWidth*h/7))}});
 return {glyphs,gap,width:Math.max(0,glyphs.reduce((n,g)=>n+g.w+gap,0)-gap)};
}
const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[—–−]/g,'-').replace(/→/g,'>').replace(/…/g,'...').replace(/[^A-Z0-9 .:\-+/%?#>=!'°~_&]/g,' ').replace(/\s+/g,' ').trim();
const colour=x=>/^#[0-9a-f]{6}$/i.test(x||'')?[1,3,5].map(i=>parseInt(x.slice(i,i+2),16)):C.white;
// N needs four columns to distinguish the diagonal from an M or H.
// Retain the original 5-pixel height and 1-pixel letter gap.
const smallWidth=ch=>ch==='N'?4:3;
const width=(s,z=1)=>Math.max(0,([...clean(s)].reduce((n,ch)=>n+smallWidth(ch)+1,0)-1)*z);
function crop(s,max,z=1){
 s=clean(s);if(width(s,z)<=max)return s;
 const suffix=max>=16*z?'...':'';
 while(s&&(width(s+suffix,z)>max))s=s.slice(0,-1);
 return s?s+suffix:'';
}
function wrap(s,n){
 const max=4*n-1,a=clean(s).split(' '),out=[];let line='';
 for(let word of a){
  while(width(word)>max){
   if(line){out.push(line);line=''}
   let count=1;while(count<word.length&&width(word.slice(0,count+1))<=max)count++;
   out.push(word.slice(0,count));word=word.slice(count);
  }
  if(!word)continue;
  if(line&&width(line+' '+word)>max){out.push(line);line=word}else line+=(line?' ':'')+word;
 }
 if(line)out.push(line);return out;
}
function make(){
 const pixels=new Uint8Array(W*H*3),entries=[];
 function dot(x,y,c){if(x>=0&&y>=0&&x<W&&y<H){let p=(y*W+x)*3;pixels.set(c,p)}}
 function rect(x,y,w,h,c){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)dot(i,j,c)}
 function text(x,y,s,c=C.white,z=1,max=W-x,align='left'){
  s=crop(s,max,z);if(!s)return;
  let len=width(s,z);if(align==='right')x+=max-len;else if(align==='center')x+=Math.floor((max-len)/2);
  entries.push(s);
  for(const ch of s){const g=glyphs[ch]||glyphs['?'],w=smallWidth(ch);for(let j=0;j<5;j++)for(let i=0;i<w;i++)if(Number(g[j])&(1<<(w-1-i)))rect(x+i*z,y+j*z,z,z,c);x+=(w+1)*z}
 }
 function big(x,y,s,c,max,z=3,align='center'){
  s=clean(s);if(!s)return;
  // Slots are unchanged: 11/14/21 pixels for medium, large and largest labels.
  // Fit at a whole-pixel height rather than flooring the text to tiny type.
  let h=z>=4?21:z===3?14:z===2?11:7,m=largeMetrics(s,h);
  while(h>7&&m.width>max)m=largeMetrics(s,--h);
  if(m.width>max){text(x,y,s,c,1,max,align);return}
  if(align==='right')x+=max-m.width;else if(align==='center')x+=Math.floor((max-m.width)/2);
  entries.push(s);
  for(const g of m.glyphs){
   for(let j=0;j<h;j++){
    const row=g.rows[Math.floor((j+0.5)*7/h)];
    for(let i=0;i<g.w;i++){
     const col=Math.floor((i+0.5)*g.nativeWidth/g.w);
     if(row&(1<<(g.nativeWidth-1-col)))dot(x+i,y+j,c);
    }
   }
   x+=g.w+m.gap;
  }
 }
 return {pixels,entries,dot,rect,text,big};
}
/* A filled flag box, not just coloured lettering. Also distinguish lost data. */
const flagLabel={GREEN:'GREEN',RED:'RED',YELLOW:'YELLOW',SC:'SC',VSC:'VSC',CHEQUERED:'FINISH',UNKNOWN:'WAIT'};
const flagColour=f=>f==='RED'?C.red:['SC','VSC','YELLOW'].includes(f)?C.yellow:f==='GREEN'?C.green:f==='CHEQUERED'?C.white:C.muted;
// Compact 25×7 flag box: the same 3×5 lettering and height as the header.
// The divider at y=7 and the following panel underneath remain untouched.
function statusBox(b,m){
 if(!m.flag&&!m.stale&&!m.waiting)return;
 const tag=m.stale?'STALE':flagLabel[m.flag]||'WAIT',c=m.stale?C.muted:flagColour(m.flag);
 b.rect(103,0,25,7,c);
 b.text(103,1,tag,[0,0,0],1,25,'center');
}
const pos=x=>x.position&&x.position<99?'P'+x.position:'-';
const val=x=>x.value??'-';
const temp=x=>typeof x==='number'&&Number.isFinite(x)?Math.round(x)+'°C':'--';
// Rainfall is a reported binary observation, not a measurement of track wetness.
const conditionLabel=w=>[1,true,'1'].includes(w?.[3])?'RAIN':[0,false,'0'].includes(w?.[3])?'DRY':'UNKNOWN';
const conditionColour=label=>label==='RAIN'?C.blue:label==='DRY'?C.white:C.muted;
function header(b,m,title,showFlag=false){
 const tag=m.stale?'STALE':m.source||'REPLAY',hasFlag=showFlag&&(m.flag||m.stale||m.waiting);
 b.text(1,1,tag,m.stale?C.yellow:C.muted,1,31);
 b.text(34,1,title||m.title||'PIT WALL',C.white,1,hasFlag?68:93);
 b.rect(0,7,W,1,C.line);if(hasFlag)statusBox(b,m);
}
/* Race-control filtering and pagination. All details come from the source
   message; only recognised boilerplate is shortened in the compact headline. */
function controlMessage(e,qual=false){
 if(!Array.isArray(e)||!e[1])return null;
 const raw=String(e[1]).trim().replace(/^FIA STEWARDS:\s*/i,''),t=raw.toUpperCase(),cat=String(e[2]||'');
 const carRefs=[...t.matchAll(/\b\d{1,3}\s*\(([A-Z]{3})\)/g)].map(x=>x[1]);
 let cars=[...new Set(carRefs)].join(' ');
 if(!cars){const n=t.match(/\bCAR\s+(\d{1,3})\b/);if(n)cars='#'+n[1]}
 const secs=t.match(/\b(\d+)\s*SECOND(?:S)?\s+(?:TIME\s+)?PENALTY/);
 const parts=raw.split(' - ');
 let reason=parts.length>1?parts.slice(/PENALTY SERVED/.test(t)?2:1).join(' - '):'';
 if(!reason&&secs){const suffix=raw.match(/FOR CAR\s+\d{1,3}\s*(?:\([A-Z]{3}\))?\s+(.+)$/i);if(suffix)reason=suffix[1].replace(/^\(\d{2}:\d{2}:\d{2}\)$/, '')}
 let kind='',head='',detail=reason,important=true;
 if(/PENALTY SERVED/.test(t)){kind='PENALTY SERVED';head=(cars?cars+' ':'')+(secs?secs[1]+'S SERVED':'PEN SERVED');detail=reason||'PENALTY SERVED'}
 else if(/PENALTY|DRIVE.THROUGH|STOP.AND.GO|DISQUALIF|BLACK FLAG/.test(t)&&!/UNDER INVESTIGATION|NOTED|NO FURTHER/.test(t)){
  kind='PENALTY';head=(cars?cars+' ':'')+(secs?secs[1]+'S PEN':/DRIVE.THROUGH/.test(t)?'DRIVE THROUGH':/STOP.AND.GO/.test(t)?'STOP GO':/BLACK FLAG/.test(t)?'BLACK FLAG':/DISQUALIF/.test(t)?'DSQ':'PENALTY');detail=reason||kind;
 }
 else if(/NO FURTHER (?:ACTION|INVESTIGATION)/.test(t)){kind='NO ACTION';head=cars;detail=reason||'NO FURTHER ACTION'}
 else if(/WILL BE INVESTIGATED AFTER/.test(t)){kind='POST SESSION';head=cars;detail=reason||'INVESTIGATION AFTER SESSION'}
 else if(/UNDER INVESTIGATION|INVESTIGATION/.test(t)){kind='INVESTIGATION';head=cars;detail=reason||kind}
 else if(/\bINCIDENT\b.*\bNOTED\b/.test(t)){kind='INCIDENT NOTED';head=cars;detail=reason||kind}
 else if(/TIME .*\b(?:DELETED|REINSTATED)\b/.test(t)){
  if(!qual)return null;
  kind=/REINSTATED/.test(t)?'LAP RESTORED':'LAP DELETED';head=cars;detail=reason||kind;
 }
 else if(/BLACK AND WHITE|WARNING|REPRIMAND/.test(t)){kind='WARNING';head=cars;detail=reason||kind}
 else if(/WILL (?:RESUME|START) AT|ROLLING START|RESTART/.test(t)){kind='RESTART';head=raw;detail='';}
 else if(/MARSHALS ON TRACK|RECOVERY VEHICLE|DEBRIS ON TRACK|TRACK BLOCKED/.test(t)){kind='TRACK HAZARD';head=raw;detail=''}
 else if(cat==='SafetyCar'||/^(?:VIRTUAL SAFETY CAR|SAFETY CAR|VSC) (?:DEPLOYED|ENDING|IN THIS LAP)/.test(t)){
  kind='TRACK STATUS';head=raw.replace(/VIRTUAL SAFETY CAR/i,'VSC').replace(/SAFETY CAR/i,'SC');important=false;
 }
 else if(cat==='SessionStatus'||/^(?:RED FLAG|CHEQUERED FLAG|TRACK CLEAR)$/.test(t)){kind='TRACK STATUS';head=raw;important=false}
 else if(cat==='Flag'||cat==='Drs'||/DRS |OVERTAKE (?:ENABLED|DISABLED)|\bBLUE FLAG\b|TRACK SECTOR|GRIP CONDITIONS|PASS HOLDERS|PIT EXIT OPEN/.test(t))return null;
 else if(/ORDER FOR RESTART|AWNINGS MAY|PUSH CARS/.test(t))return null;
 else {kind='NOTICE';head=raw;important=false}
 // Display driver and decision first, then the reason in reading-sized chunks.
 let compact;
 const shortReason=reason.replace(/\s*\(\d{2}:\d{2}:\d{2}\)\s*$/,'').replace(/CAUSING A COLLISION/ig,'COLLISION').replace(/SAFETY CAR INFRINGEMENT/ig,'SC INFRINGE').replace(/YELLOW FLAG INFRINGEMENT/ig,'YELLOW FLAG').replace(/FAILING TO FOLLOW RACE DIRECTORS INSTRUCTIONS/ig,'DIRECTOR RULES');
 if(cars&&(kind==='PENALTY'||kind==='PENALTY SERVED')&&width(head)<=55){
  const lines=wrap(shortReason||detail||kind,14);
  // Always repeat the driver and penalty while cycling the reasons.
  compact=lines.map(line=>[head,line]);
 }else if(cars&&width(cars)<=55&&['NO ACTION','POST SESSION','INVESTIGATION','INCIDENT NOTED','LAP DELETED','LAP RESTORED','WARNING'].includes(kind)){
  compact=[[cars,kind==='POST SESSION'?'INVEST LATER':kind]];
 }else compact=pageGroups(wrap(head||raw,14),2);
 return {e,kind,raw,important,compact,headline:(kind==='PENALTY'||kind==='PENALTY SERVED')&&cars&&width(head)<=59?head:kind};
}
function controlEvents(events,qual=false){
 const selected=(events||[]).map(e=>controlMessage(e,qual)).filter(Boolean);
 const meaningful=selected.filter(x=>x.important);
 // Keep the real decisions visible; routine status changes have their own box.
 return (meaningful.length?meaningful:selected).slice(-4).reverse();
}
function pageGroups(lines,count){const out=[];for(let i=0;i<lines.length;i+=count)out.push(lines.slice(i,i+count));return out.length?out:[[]]}
function controlPlan(events,qual=false){
 const messages=controlEvents(events,qual);
 const compact=messages[0]?messages[0].compact:[[]];
 const pages=[];
 messages.forEach((msg,index)=>{
  const blocks=pageGroups(wrap(msg.raw,31),5);
  blocks.forEach((lines,i)=>pages.push({msg,index,lines,part:i+1,parts:blocks.length,total:messages.length}));
 });
 return {messages,compact,pages};
}
const msgTime=e=>{const t=Math.max(0,Math.floor(e?.[0]||0));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
function controlCompact(b,m){
 const plan=m.controlPlan||controlPlan(m.events,m.qual),msg=plan.messages[0];
 if(!msg){b.text(69,47,'RACE CONTROL',C.yellow,1,58);b.text(69,53,'NO UPDATES',C.muted,1,58);return}
 const index=Math.floor(Math.max(0,m.controlAge||0)/4000)%plan.compact.length;
 const lap=msg.e[4],timestamp=lap!=null?'L'+lap:msgTime(msg.e);
 // Preserve the 2-line space: clear category/age and explicit page count.
 const header=plan.compact.length>1?'RC '+timestamp+' '+(index+1)+'/'+plan.compact.length:'CONTROL '+timestamp;
 b.text(69,47,header,C.yellow,1,58);
 plan.compact[index].forEach((line,i)=>b.text(69,53+i*6,line,C.white,1,58));
}
function renderClassicBoard(b,m){
 const rows=m.rows||[],limit=[5,8,10].includes(m.limit)?m.limit:5,c=m.lapArchive;
 if(limit===10){b.text(0,0,'LAPS',C.muted,1,24);b.text(26,0,m.readout,C.white,1,40);b.text(69,0,m.title,C.white,1,59)}
 else{header(b,m,m.title);b.text(1,9,m.readout,C.muted,1,65)}
 b.rect(66,limit===10?5:8,1,59,C.line);
 const y0=limit===10?5:16,dy=limit===10?6:Math.floor((64-y0)/limit);
 rows.slice(0,limit).forEach((x,i)=>{
  const y=y0+i*dy;
  if(x.followed)b.rect(0,y,1,5,C.orange);
  b.text(2,y,x.position!=null?String(x.position):'-',C.white,1,9,'right');
  b.text(13,y,x.code,colour(x.color),1,16);
  b.text(30,y,c.grid?(x.position===1?'POLE':'-'):val(x),C.white,1,35,'right');
 });
 b.text(69,9,m.followTitle||'FOLLOWING',C.orange,1,58);
 (m.follow||[]).slice(0,2).forEach((x,i)=>{const y=15+i*6;b.text(69,y,x.code,colour(x.color),1,16);b.text(86,y,pos(x),C.white,1,15);b.text(103,y,c.grid?'-':x.shortValue??val(x),C.white,1,24,'right')});
 b.rect(68,27,60,1,C.line);
 b.text(69,29,c.timed?'BEST LAP':'POSITIONS ONLY',C.blue,1,58);
 if(c.timed&&m.fastest){b.text(69,36,m.fastest.code,C.purple,1,16);b.text(86,36,m.fastest.value,C.white,1,41,'right')}
 else if(!c.timed)b.text(69,36,'NO LAP TIMES',C.muted,1,58);
 b.rect(68,44,60,1,C.line);
 b.text(69,46,'LAP ARCHIVE',C.orange,1,58);
 b.text(69,52,'NO FLAG FEED',C.muted,1,58);
 b.text(69,58,c.pitAvailable?'PITS RECORDED':'NO PIT DATA',C.muted,1,58);
}
function renderBoard(b,m){
 if(m.lapArchive){renderClassicBoard(b,m);return}
 const rows=m.rows||[],limit=[5,8,10].includes(m.limit)?m.limit:5;
 if(limit===10){
  // Ten 5-pixel rows plus 1-pixel row gaps occupy 59 of the 64 rows.
  // Compact single-line header frees the full remaining height.
  b.text(0,0,m.stale?'STALE':m.source||'REPLAY',m.stale?C.yellow:C.muted,1,27);
  b.text(29,0,m.readout||'ORDER',C.white,1,37);
  b.text(69,1,'TRACK',C.muted,1,21);statusBox(b,m);
  b.rect(66,5,1,59,C.line);
 }else{
  header(b,m,m.title,true);b.rect(66,8,1,56,C.line);
  if(m.readout)b.text(1,9,m.readout,C.muted,1,64);
 }
 const rowTop=16,dy=Math.floor((64-rowTop)/limit);
 const top=limit===10?5:rowTop,spacing=limit===10?6:dy;
 rows.slice(0,limit).forEach((x,i)=>{
  const y=top+i*spacing,tc=colour(x.color);
  if(x.followed)b.rect(0,y,1,5,C.orange);
  b.text(2,y,x.position&&x.position<99?String(x.position):'-',C.white,1,8,'right');
  b.text(13,y,x.code||'-',tc,1,15);
  b.text(30,y,val(x),C.white,1,35,'right');
 });
 const following=m.follow||[];
 b.text(69,9,m.followTitle||'FASTEST LAP',C.orange,1,58);
 if(following.length)following.slice(0,2).forEach((x,i)=>{const y=15+i*6;b.text(69,y,x.code,colour(x.color),1,15);b.text(86,y,pos(x),C.white,1,15);b.text(103,y,x.shortValue??val(x),C.white,1,24,'right')});
 else if(m.fastest){b.text(69,16,m.fastest.code||'-',C.purple,1,15);b.text(86,16,m.fastest.value,C.purple,1,41,'right')}
 else b.text(69,16,'NO TIMING',C.muted,1,58);
 b.rect(68,27,60,1,C.line);
 b.text(69,28,'CONDITIONS',C.blue,1,58);
 b.text(69,34,'AIR '+temp(m.weather?.[1]),C.white,1,58);
 b.text(69,40,'TRK '+temp(m.weather?.[2]),C.white,1,36);
 // Match the adjacent temperatures: 3×5 font, same baseline and height.
 const condition=conditionLabel(m.weather);
 b.text(105,40,condition==='UNKNOWN'?'N/A':condition,conditionColour(condition),1,23,'right');

 b.rect(68,46,60,1,C.line);
 controlCompact(b,m);
}
function follow(b,m){
 header(b,m,m.followTitle||'FOLLOWING');
 const rows=m.follow||[];if(!rows.length){b.big(0,24,'NO TIMING',C.muted,128,2);return}
 const w=rows.length>1?63:128;
 rows.slice(0,2).forEach((x,i)=>{const x0=i*64,tc=colour(x.color);if(i)b.rect(63,10,1,50,C.line);b.big(x0,10,x.code,tc,w,3);b.big(x0,25,pos(x),C.white,w,4);b.big(x0,47,m.lapArchive?.grid?(x.position===1?'POLE':'-'):val(x),C.white,w,2);if(!x.unavailable&&!m.qual)b.text(x0,59,'PIT STOPS '+(x.pit??'-'),C.muted,1,w,'center');else b.text(x0,59,x.unavailable?'NO TIMING':'BEST LAP',C.muted,1,w,'center')});
}
// Shared strategy readout: use the existing timing stint and lap data.
// The age includes the current lap, consistent with the dashboard.
const strategyCompounds={SOFT:['S','#ff454c'],MEDIUM:['M','#ffd252'],HARD:['H','#f4f5f7'],INTERMEDIATE:['I','#54e2a1'],WET:['W','#58aaff']};
function strategyInfo(x){
 const name=String(x.st?.[2]||'').toUpperCase(),known=strategyCompounds[name];
 const validAge=known&&Number.isInteger(x.lap)&&x.lap>=1&&Number.isInteger(x.st?.[0])&&x.st[0]<=x.lap&&Number.isInteger(x.st?.[3])&&x.st[3]>=0;
 return {compound:known?name:'TYRE UNKNOWN',letter:known?known[0]:'?',hex:known?known[1]:'#8e9aa6',age:validAge?x.lap-x.st[0]+1+x.st[3]:null,pit:Number.isInteger(x.pit)&&x.pit>=0?x.pit:null};
}
function strategy(b,m){
 header(b,m,'TYRE STRATEGY');
 const rows=(m.follow||[]).slice(0,2);if(!rows.length){b.big(0,26,'NO FOLLOWED',C.muted,128,2);b.big(0,40,'DRIVERS',C.muted,128,2);return}
 rows.forEach((x,i)=>{
  const left=rows.length===1?32:i*64,w=63,info=strategyInfo(x),c=colour(info.hex);
  if(i)b.rect(63,10,1,54,C.line);
  b.big(left,10,x.code,colour(x.color),w,2);
  if(x.unavailable){b.text(left,34,'NO TIMING',C.muted,1,w,'center');return}
  // Native pixels, not rasterized browser graphics.
  for(let dy=-10;dy<=10;dy++)for(let dx=-10;dx<=10;dx++){const r=dx*dx+dy*dy;if(r<=100&&r>=58)b.dot(left+15+dx,33+dy,c)}
  b.big(left+5,30,info.letter,c,21,1);
  b.big(left+30,23,info.age??'-',C.white,33,3);
  b.text(left+30,39,'LAPS',C.muted,1,33,'center');
  b.text(left,47,info.compound,c,1,w,'center');
  b.text(left,58,'PIT STOPS '+(info.pit??'-'),C.white,1,w,'center');
 });
}
// Circuit path and car points are projected from the same real coordinate
// system; missing car samples are never replaced with imaginary movement.
function circuitMap(b,m){
 header(b,m,m.title||'CIRCUIT MAP');
 const circuit=m.circuit||{},box={x:3,y:10,w:122,h:44};
 const fit=root.PitWallCircuit?.projection(circuit.trace,box);
 if(!fit){
  b.big(0,20,'CIRCUIT MAP',C.white,128,2);
  b.text(0,39,circuit.status||'MAP UNAVAILABLE',C.muted,1,128,'center');
  b.text(0,58,m.readout||'SESSION',C.muted,1,128,'center');return;
 }
 const line=(a,z,c)=>{
  let [x,y]=a,[tx,ty]=z,dx=Math.abs(tx-x),dy=-Math.abs(ty-y),sx=x<tx?1:-1,sy=y<ty?1:-1,err=dx+dy;
  while(true){b.dot(x,y,c);if(x===tx&&y===ty)break;const e=2*err;if(e>=dy){err+=dy;x+=sx}if(e<=dx){err+=dx;y+=sy}}
 };
 for(let i=1;i<fit.path.length;i++)line(fit.path[i-1],fit.path[i],[91,105,118]);
 line(fit.path.at(-1),fit.path[0],[91,105,118]);
 // Draw ordinary cars first, then highlight followed drivers. Never offset
 // a marker to avoid overlap; coincident coordinates are genuinely coincident.
 const drivers=new Map((m.rows||[]).map(x=>[Number(x.n),x]));
 const markers=(m.stale?[]:circuit.points||[]).map(([n,x,y])=>({d:drivers.get(Number(n)),xy:fit.project([x,y])})).filter(p=>p.d&&p.xy[0]>=2&&p.xy[0]<126&&p.xy[1]>=9&&p.xy[1]<55);
 const follow=(m.follow||[]).filter(x=>!x.unavailable).slice(0,2);
 const symbol=(x,y,c,i)=>{
  if(i===0)b.rect(x-1,y-1,3,3,C.white);
  else{b.dot(x-1,y,C.white);b.dot(x+1,y,C.white);b.dot(x,y-1,C.white);b.dot(x,y+1,C.white)}
  b.dot(x,y,c);
 };
 markers.sort((a,z)=>Number(!!a.d.followed)-Number(!!z.d.followed));
 for(const {d,xy:[x,y]} of markers){
  const c=colour(d.color);
  if(d.followed)symbol(x,y,c,follow.findIndex(f=>f.n===d.n));
  else{b.rect(x,y,2,2,c)}
 }
 b.rect(0,55,128,1,C.line);
 b.text(1,58,m.readout||'SESSION',C.white,1,49);
 if(!markers.length){b.text(51,58,m.stale?'STALE DATA':circuit.status==='READY'?'NO LOCATIONS':circuit.status||'NO LOCATIONS',C.muted,1,77,'right');return}
 // Distinct matching square/cross keys identify the two followed cars.
 follow.forEach((x,i)=>{
  const left=51+i*39,c=colour(x.color);
  symbol(left+1,60,c,i);b.text(left+4,58,x.code+' '+(markers.some(p=>p.d.n===x.n)?pos(x):'-'),c,1,34,'center');
 });
 if(!follow.length)b.text(51,58,markers.length+' CARS',C.muted,1,76,'right');
}
function weather(b,m){
 header(b,m,'CONDITIONS');
 b.text(0,12,'AIR TEMP',C.blue,1,63,'center');b.text(64,12,'TRACK TEMP',C.orange,1,64,'center');b.rect(63,10,1,32,C.line);
 b.big(0,22,temp(m.weather?.[1]),C.white,63,3);b.big(64,22,temp(m.weather?.[2]),C.white,64,3);
 const condition=conditionLabel(m.weather);
 b.rect(10,42,108,1,C.line);b.big(0,48,condition==='UNKNOWN'?'NO DATA':condition,conditionColour(condition),128,2);
}
function control(b,m){
 header(b,m,'RACE CONTROL');
 const plan=m.controlPlan||controlPlan(m.events,m.qual);
 if(!plan.pages.length){b.big(0,26,'NO UPDATES',C.muted,128,2);return}
 const p=plan.pages[Math.floor(Math.max(0,m.controlAge||0)/7000)%plan.pages.length],msg=p.msg,lap=msg.e[4];
 const meta=(lap!=null?'LAP '+lap+'  ':'')+msgTime(msg.e)+'  MSG '+(p.index+1)+'/'+p.total+(p.parts>1?'  '+p.part+'/'+p.parts:'');
 b.text(1,10,meta,C.muted,1,126);
 b.big(0,18,msg.headline,['PENALTY','WARNING'].includes(msg.kind)?C.yellow:C.orange,128,2);
 p.lines.forEach((line,j)=>b.text(1,30+j*6,line,C.white,1,126));
}
function countdown(b,m){
 header(b,m,'NEXT GRAND PRIX');
 if(!m.next){b.big(0,23,'CALENDAR',C.orange,128,2);b.big(0,37,'UPDATE NEEDED',C.white,128,2);return}
 const n=m.next,dt=Date.parse(n.start||n.date),s=Math.max(0,Math.floor((dt-(m.now??Date.now()))/1000));
 b.big(0,10,n.circuit||n.name||n.country||'GRAND PRIX',C.white,128,2);
 const units=[[Math.floor(s/86400),'DAYS'],[Math.floor(s/3600)%24,'HRS'],[Math.floor(s/60)%60,'MIN'],[s%60,'SEC']];
 units.forEach(([v,u],i)=>{const x=i*32;b.big(x,28,String(v).padStart(2,'0'),C.orange,31,3);b.text(x,45,u,C.muted,1,31,'center')});
 b.text(0,58,m.source==='DEMO'?'DEMO SESSION':'SCHEDULED START',C.muted,1,128,'center');
}
function standings(b,m){
 const titles={drivers:(m.year?m.year+' ':'')+'DRIVER STANDINGS',teams:(m.year?m.year+' ':'')+'TEAM STANDINGS',results:m.year&&m.event?m.year+' '+m.event+' RESULT':'LAST RACE'};
 const rows=m.rows||[],limit=m.limit||5,dy=limit===10?6:Math.floor(55/limit);
 if(limit===10){b.text(1,0,m.source||'SAVED',C.muted,1,31);b.text(34,0,titles[m.page],C.white,1,93)}else header(b,m,titles[m.page]);
 rows.slice(0,limit).forEach((x,i)=>{const y=(limit===10?5:9)+i*dy;if(x.followed)b.rect(0,y,1,5,C.orange);b.text(2,y,String(x.position??'-'),C.white,1,10,'right');b.text(16,y,x.code,colour(x.color),1,74);b.text(94,y,val(x),C.white,1,33,'right')});
}
function weekend(b,m){
 const w=m.weekend;
 header(b,m,w?(w.country==='United States'?w.circuit:w.country):'WEEKEND SCHEDULE');
 if(!w){b.big(0,25,'NO UPCOMING RACE',C.white,128,2);return}
 b.text(1,9,w.dateLabel,C.muted,1,91);b.text(92,9,'UK TIME',C.blue,1,35,'right');
 if(!w.sessions?.length){b.big(0,27,'TIMES UNAVAILABLE',C.white,128,2);return}
 w.sessions.slice(0,5).forEach((x,i)=>{
  const y=17+i*9,c=x.next?C.orange:x.past?C.muted:C.white;
  if(x.next)b.rect(0,y,2,5,C.orange);
  b.text(4,y,x.day,c,1,17);b.text(23,y,x.label,c,1,72);b.text(99,y,x.time,c,1,28,'right');
 });
}
function favourites(b,m){
 const f=m.focus||{drivers:[]};
 header(b,m,(f.year||'')+' CHAMPIONSHIP');
 b.text(1,10,'FAVOURITE TEAM',C.muted,1,126);
 b.text(1,18,f.teamName||'NOT SELECTED',C.orange,1,91);
 b.text(94,18,f.team?'P'+f.team.pos:'-',C.white,1,33,'right');
 b.text(1,25,f.team?(f.team.points+' PTS'):'NO STANDINGS',C.white,1,126);
 b.rect(0,32,128,1,C.line);
 b.text(1,35,'DRIVER',C.muted,1,30);b.text(33,35,'CHAMP',C.muted,1,31);b.text(65,35,'PTS',C.muted,1,30,'right');b.text(98,35,'LAST GP',C.muted,1,30,'right');
 if(!f.drivers.length){b.text(1,48,'SELECT DRIVERS TO FOLLOW',C.white,1,126);return}
 f.drivers.slice(0,2).forEach((x,i)=>{
  const y=44+i*10;
  b.text(1,y,x.code,colour(x.color),1,30);b.text(33,y,x.position?'P'+x.position:'-',C.white,1,30);b.text(65,y,x.points??'-',C.white,1,30,'right');b.text(98,y,x.last||'-',C.white,1,29,'right');
 });
}
function podium(b,m){
 header(b,m,m.year+' '+m.event);
 b.text(1,10,'LAST RACE PODIUM',C.muted,1,126,'center');
 const rows=m.rows||[];
 [2,1,3].forEach((p,i)=>{
  const x=i*43,row=rows.find(r=>r.position===p),y=p===1?19:27,w=i===2?42:43;
  const c=p===1?C.yellow:p===2?C.white:C.orange;
  b.text(x,y,'P'+p,c,1,w,'center');
  b.big(x,y+9,row?.code||'-',colour(row?.color),w,3);
  b.rect(x+2,p===1?47:52,w-4,p===1?15:10,C.line);
  b.text(x,p===1?52:55,p===1?'WINNER':p===2?'2ND':'3RD',c,1,w,'center');
 });
}
function clock(b,m){
 const c=m.clock;if(!c)return;
 b.text(1,2,'UK TIME',C.muted,1,90);b.text(92,2,c.zone,C.muted,1,35,'right');
 b.big(0,13,c.time,C.white,128,4);
 b.big(0,40,c.day+' '+c.date,C.orange,128,2);
}
function alert(b,m,a){
 // Timing popups use their own compact three-tier layout at native resolution.
 if(a.type==='timing'){
  const c=a.style==='fastest'?C.purple:C.orange;
  b.rect(0,0,128,2,c);b.rect(0,62,128,2,c);b.text(1,4,m.source||'REPLAY',C.muted,1,126,'center');
  b.big(1,a.style==='fastest'?10:12,a.title,c,126,2);
  if(a.style==='fastest'){
   b.big(1,22,a.driver||'',C.white,126,2);
   b.big(2,34,a.value||'',c,124,4);
   b.text(0,56,[a.context,a.improvement].filter(Boolean).join(' '),C.white,1,128,'center');
  }else{
   b.big(1,28,(a.driver||'')+' P1',C.white,126,4);
   b.text(0,54,a.previous?'PREVIOUS: '+a.previous:(m.readout||''),c,1,128,'center');
  }
  return;
 }
 const c=a.style==='red'?C.red:a.style==='green'?C.green:['yellow','sc'].includes(a.style)?C.yellow:a.style==='position'?C.orange:C.white;
 b.rect(0,0,128,2,c);b.rect(0,62,128,2,c);b.text(1,4,m.source||'REPLAY',C.muted,1,126,'center');
 const title=a.title==='VIRTUAL SC'?'VSC':a.title;
 b.big(2,17,title,c,124,3);
 const detail=a.style==='red'?'SESSION SUSPENDED':a.title==='VIRTUAL SC'?'VIRTUAL SAFETY CAR':a.style==='chequered'&&m.flag==='CHEQUERED'&&!m.qual&&m.rows?.[0]?.position===1?'P1 '+m.rows[0].code:a.detail||'';
 wrap(detail,30).slice(0,2).forEach((line,i)=>b.text(1,40+i*6,line,C.white,1,126,'center'));
 b.text(0,55,m.readout|| (a.style==='red'?'AWAIT RESTART':''),c,1,128,'center');
}
function frame(m){
 const b=make();
 if(m.alert&&!m.stale&&m.alerts&&(!m.alert.expectedFlag||m.alert.expectedFlag===m.flag))alert(b,m,m.alert);
 else if(m.page==='leaderboard'&&m.waiting){header(b,m,m.title,true);b.big(0,23,'AWAITING',C.white,128,2);b.big(0,38,'TIMING',C.muted,128,2)}
 else ({leaderboard:renderBoard,team:follow,strategy,map:circuitMap,weather,control,countdown,weekend,favourites,podium,clock,drivers:standings,teams:standings,results:standings}[m.page]||renderBoard)(b,m);
 return b;
}
function draw(canvas,buffer){
 if(!canvas?.getContext)return;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const pitch=6;if(canvas.width!==W*pitch)canvas.width=W*pitch;if(canvas.height!==H*pitch)canvas.height=H*pitch;ctx.fillStyle='#07090b';ctx.fillRect(0,0,canvas.width,canvas.height);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const p=(y*W+x)*3,r=buffer[p],g=buffer[p+1],b=buffer[p+2],on=r||g||b;
  ctx.fillStyle=on?'rgb('+r+','+g+','+b+')':'#16191c';
  ctx.beginPath();ctx.arc(x*pitch+3,y*pitch+3,on?2.35:1.45,0,Math.PI*2);ctx.fill();
 }
}
root.PitWallLED={W,H,C,frame,draw,clean,wrap,controlEvents,controlPlan,conditionLabel,strategyInfo};
})(globalThis);
