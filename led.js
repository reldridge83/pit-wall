/* 128 x 64 framebuffer. Rendering functions deliberately have no DOM dependency
   so the same pixel layouts can be used as a reference for the Pi renderer. */
(function(root){
'use strict';
const W=128,H=64;
const C={white:[245,245,238],muted:[142,154,166],dim:[54,65,76],line:[30,43,55],orange:[255,130,30],green:[38,235,110],yellow:[255,203,32],red:[255,36,45],purple:[202,115,255],blue:[77,173,255]};
const glyphs={
 A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34653',H:'55755',I:'72227',J:'11153',K:'55655',L:'44447',M:'57755',N:'57775',O:'25552',P:'65644',Q:'25573',R:'65655',S:'34616',T:'72222',U:'55557',V:'55552',W:'55775',X:'55255',Y:'55222',Z:'71247',
 '0':'75557','1':'26227','2':'71147','3':'71617','4':'55711','5':'74617','6':'74657','7':'71111','8':'75757','9':'75717',
 ' ':'00000','.':'00002',':':'02020','-':'00700','+':'02720','/':'11244','%':'51245','?':'71202','#':'57575','>':'42124','=':'07070','!':'22202',"'":'22000','°':'62000','~':'03500','_':'00007','&':'25453'
};
const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[—–−]/g,'-').replace(/→/g,'>').replace(/…/g,'...').replace(/[^A-Z0-9 .:\-+/%?#>=!'°~_&]/g,' ').replace(/\s+/g,' ').trim();
const colour=x=>/^#[0-9a-f]{6}$/i.test(x||'')?[1,3,5].map(i=>parseInt(x.slice(i,i+2),16)):C.white;
const width=(s,z=1)=>Math.max(0,(clean(s).length*4-1)*z);
function crop(s,n){s=clean(s);return s.length>n?(n>3?s.slice(0,n-3)+'...':s.slice(0,n)):s}
function wrap(s,n){const a=clean(s).split(' '),out=[];let line='';for(let word of a){while(word.length>n){if(line){out.push(line);line=''}out.push(word.slice(0,n));word=word.slice(n)}if(!word)continue;if(line&&(line.length+1+word.length>n)){out.push(line);line=word}else line+=(line?' ':'')+word}if(line)out.push(line);return out}
function make(){
 const pixels=new Uint8Array(W*H*3),entries=[];
 function dot(x,y,c){if(x>=0&&y>=0&&x<W&&y<H){let p=(y*W+x)*3;pixels.set(c,p)}}
 function rect(x,y,w,h,c){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)dot(i,j,c)}
 function text(x,y,s,c=C.white,z=1,max=W-x,align='left'){
  s=crop(s,Math.max(0,Math.floor((max+z)/(4*z))));if(!s)return;
  let len=width(s,z);if(align==='right')x+=max-len;else if(align==='center')x+=Math.floor((max-len)/2);
  entries.push(s);
  for(let k=0;k<s.length;k++){const g=glyphs[s[k]]||glyphs['?'];for(let j=0;j<5;j++)for(let i=0;i<3;i++)if(Number(g[j])&(4>>i))rect(x+k*4*z+i*z,y+j*z,z,z,c)}
 }
 function big(x,y,s,c,max,z=3,align='center'){while(z>1&&width(s,z)>max)z--;text(x,y,s,c,z,max,align)}
 return {pixels,entries,dot,rect,text,big};
}
const flagLabel={GREEN:'GREEN',RED:'RED FLAG',YELLOW:'YELLOW',SC:'SC',VSC:'VSC',CHEQUERED:'FINISH'};
const flagColour=f=>f==='RED'?C.red:['SC','VSC','YELLOW'].includes(f)?C.yellow:f==='GREEN'?C.green:C.white;
const pos=x=>x.position&&x.position<99?'P'+x.position:'-';
const val=x=>x.value??'-';
const temp=x=>typeof x==='number'&&Number.isFinite(x)?Math.round(x)+'°C':'--';
const conditions=w=>w?.[3]==null?'RAIN UNKNOWN':w[3]?'RAIN':'NO RAIN';
const label=(s)=>clean(s);
function header(b,m,title){
 const tag=m.stale?'STALE':m.source||'REPLAY';
 // Left source, middle circuit/page, right live flag. All at true native resolution.
 b.text(1,1,tag,m.stale?C.yellow:C.muted,1,31);
 b.text(34,1,title||m.title||'PIT WALL',C.white,1,m.flag||m.stale?61:93);
 b.text(97,1,m.stale?'STALE':flagLabel[m.flag]||'',flagColour(m.flag),1,30,'right');
 b.rect(0,7,W,1,C.line);
}
function renderBoard(b,m){
 const rows=m.rows||[],limit=[5,8,10].includes(m.limit)?m.limit:5;
 if(limit===10){
  // Ten 5-pixel rows plus 1-pixel row gaps occupy 59 of the 64 rows.
  // Compact single-line header frees the full remaining height.
  b.text(0,0,m.stale?'STALE':m.source||'REPLAY',m.stale?C.yellow:C.muted,1,27);
  b.text(29,0,m.readout||'ORDER',C.white,1,37);
  b.text(69,0,m.title||'PIT WALL',C.white,1,38);
  b.text(107,0,m.stale?'STALE':m.flag==='RED'?'RED':m.flag==='CHEQUERED'?'FIN':flagLabel[m.flag]||'',flagColour(m.flag),1,21,'right');
  b.rect(66,5,1,59,C.line);
 }else{
  header(b,m,m.title);b.rect(66,8,1,56,C.line);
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
 b.text(107,40,m.weather?.[3]==null?'?':m.weather[3]?'RAIN':'NO RN',m.weather?.[3]?C.blue:C.muted,1,21,'right');

 b.rect(68,46,60,1,C.line);
 b.text(69,47,'RACE CONTROL',C.yellow,1,58);
 const event=m.events?.at(-1)?.[1]||'NO MESSAGES';
 const lines=wrap(event,14);b.text(69,53,lines[0]||'',C.white,1,58);if(lines.length>1)b.text(69,59,lines[1]+(lines.length>2?' ...':''),C.white,1,58);
}
function follow(b,m){
 header(b,m,m.followTitle||'FOLLOWING');
 const rows=m.follow||[];if(!rows.length){b.big(0,24,'NO TIMING',C.muted,128,2);return}
 const w=rows.length>1?63:128;
 rows.slice(0,2).forEach((x,i)=>{const x0=i*64,tc=colour(x.color);if(i)b.rect(63,10,1,50,C.line);b.big(x0,11,x.code,tc,w,2);b.big(x0,25,pos(x),C.white,w,4);b.big(x0,47,val(x),C.white,w,2);if(!x.unavailable&&!m.qual)b.text(x0,59,(x.tyre||'TYRE -')+' PIT '+(x.pit??'-'),C.muted,1,w,'center');else b.text(x0,59,x.unavailable?'NO TIMING':'BEST LAP',C.muted,1,w,'center')});
}
function weather(b,m){
 header(b,m,'CONDITIONS');
 b.text(0,12,'AIR TEMP',C.blue,1,63,'center');b.text(64,12,'TRACK TEMP',C.orange,1,64,'center');b.rect(63,10,1,32,C.line);
 b.big(0,22,temp(m.weather?.[1]),C.white,63,3);b.big(64,22,temp(m.weather?.[2]),C.white,64,3);
 b.rect(10,42,108,1,C.line);b.big(0,48,conditions(m.weather),m.weather?.[3]?C.blue:C.white,128,2);
}
function control(b,m){
 header(b,m,'RACE CONTROL');
 const events=(m.events||[]).slice(-2).reverse();if(!events.length){b.big(0,26,'NO MESSAGES',C.muted,128,2);return}
 let y=10;
 for(const e of events){
  if(y>51)break;
  const t=Math.max(0,Math.floor(e[0]||0));
  b.text(1,y,String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0'),C.yellow,1,126);y+=6;
  const lines=wrap(e[1],31),max=Math.floor((64-y)/6)+1;
  lines.slice(0,max).forEach((line,j)=>{if(y<=59){b.text(1,y,line+(j===max-1&&lines.length>max?' ...':''),C.white,1,126);y+=6}});
  if(y<52){b.rect(0,y,128,1,C.line);y+=2}
 }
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
 const titles={drivers:'DRIVER STANDINGS',teams:'TEAM STANDINGS',results:'LAST RACE'};
 const rows=m.rows||[],limit=m.limit||5,dy=limit===10?6:Math.floor(55/limit);
 if(limit===10){b.text(1,0,m.source||'SAVED',C.muted,1,31);b.text(34,0,titles[m.page],C.white,1,93)}else header(b,m,titles[m.page]);
 rows.slice(0,limit).forEach((x,i)=>{const y=(limit===10?5:9)+i*dy;if(x.followed)b.rect(0,y,1,5,C.orange);b.text(2,y,String(x.position),C.white,1,10,'right');b.text(16,y,x.code,colour(x.color),1,74);b.text(94,y,val(x),C.white,1,33,'right')});
}
function alert(b,m,a){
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
 if(m.flag==='RED'&&!m.stale&&m.alerts)alert(b,m,{title:'RED FLAG',style:'red'});
 else if(m.alert&&!m.stale&&m.alerts)alert(b,m,m.alert);
 else if(m.page==='leaderboard'&&m.waiting){header(b,m,m.title);b.big(0,23,'AWAITING',C.white,128,2);b.big(0,38,'TIMING',C.muted,128,2)}
 else ({leaderboard:renderBoard,team:follow,weather,control,countdown,drivers:standings,teams:standings,results:standings}[m.page]||renderBoard)(b,m);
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
root.PitWallLED={W,H,C,frame,draw,clean,wrap};
})(globalThis);
