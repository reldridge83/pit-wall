(()=>{
 const R=globalThis.PitWallRemote,$=id=>document.getElementById(id);
 let key=R.getKey('phone'),state=null,baseline=null,baselineRevision=0,draft=null,roster=[],fallback=[],busy=false,epoch=0,nextPoll=0,pollSeconds=12,wantedRevision=0,dirty=false;
 const enums=['team','followMode','followTeam','displayRows','displayStyle','nightStart','nightEnd'];
 const checks=['displayAuto','raceAlerts','timingAlerts','keepAwake','nightDimming','nightSleep'];
 const numbers=['brightness','delay','nightBrightness'];
 function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el}
 function setMessage(msg,tone=''){const el=$('saveStatus');el.textContent=msg;el.dataset.tone=tone}
 function connection(title,detail,tone=''){ $('connectionTitle').textContent=title;$('connectionDetail').textContent=detail;$('connectionDot').className='dot '+tone }
 function options(el,items,value,placeholder){
  const list=items.slice();if(value&&!list.some(x=>x.value===value))list.unshift({value,label:value+' (not in current session)'});
  el.replaceChildren();if(placeholder)el.append(new Option(placeholder,''));
  for(const item of list)el.append(new Option(item.label,item.value));
  el.value=value||'';
 }
 function makeRotations(){
  for(const p of Object.keys(R.rotation)){
   const label=node('label',undefined,'field');label.htmlFor='rotation-'+p;
   const title=node('span',R.labels[p]),select=node('select');select.id=label.htmlFor;
   for(const n of R.durations)select.append(new Option(n===0?'Off':n+' sec',String(n)));
   label.append(title,select);$(['countdown','weekend','drivers','teams','favourites','podium','results','clock'].includes(p)?'seasonRotation':'raceRotation').append(label);
  }
 }
 function rosterNow(){return roster.length?roster:fallback}
 function teamChoices(){
  return Array.from(new Set([...rosterNow().map(x=>x.team),'McLaren','Ferrari','Mercedes','Red Bull Racing','Williams'])).sort().map(x=>({value:x,label:x}))
 }
 function driverChoices(){
  return rosterNow().slice().sort((a,b)=>a.name.localeCompare(b.name)).map(x=>({value:x.code,label:x.name+' ('+x.code+')'}))
 }
 function paintForm(s){
  const teams=teamChoices(),drivers=driverChoices();
  options($('team'),[...teams,{value:'none',label:'None'}],s.team);
  options($('followTeam'),teams,s.followTeam,'Choose a team');
  options($('followDriver1'),drivers,s.followDrivers[0]||'','Choose a driver');
  options($('followDriver2'),drivers,s.followDrivers[1]||'','None');
  for(const k of enums.filter(k=>!['team','followTeam'].includes(k)))$(k).value=s[k];
  for(const k of checks)$(k).checked=s[k];
  for(const k of numbers)$(k).value=s[k];
  for(const p of Object.keys(R.rotation))$('rotation-'+p).value=s.rotationSeconds[p];
  repaint(s);
 }
 function getForm(){
  const s={};for(const k of enums)s[k]=$(k).value;for(const k of checks)s[k]=$(k).checked;for(const k of numbers)s[k]=Number($(k).value);
  s.followDrivers=[$('followDriver1').value,$('followDriver2').value].filter(Boolean);
  s.rotationSeconds=Object.fromEntries(Object.keys(R.rotation).map(p=>[p,Number($('rotation-'+p).value)]));return s
 }
 function repaint(s){
  $('followTeamRow').hidden=s.followMode!=='team';$('followDriverRows').hidden=s.followMode!=='drivers';
  $('nightControls').hidden=!s.nightDimming;$('nightRange').hidden=s.nightSleep;
  $('brightnessOut').textContent=s.brightness+'%';$('nightBrightnessOut').textContent=s.nightBrightness+'%';$('delayOut').textContent=s.delay+' s';
  const area=$('focusPreview');area.replaceChildren(node('div','ON YOUR DISPLAY','preview-label'));
  const team=s.followMode==='team'?s.followTeam:s.team;
  const chosen=s.followMode==='drivers'?s.followDrivers.map(code=>rosterNow().find(x=>x.code===code)||{code}):rosterNow().filter(x=>x.team===team).slice(0,2);
  const group=node('div',undefined,'preview-drivers');
  if(chosen.length){for(const driver of chosen){const chip=node('div',driver.code,'driver-chip');chip.style.setProperty('--team-color',driver.color||'#9ca3af');group.append(chip)}area.append(group)}
  const caption=s.followMode==='drivers'?(s.followDrivers.length?s.followDrivers.join(' + '):'Choose your drivers'):team==='none'?'Fastest lap only':team||'Choose a team';
  area.append(node('strong',caption));
  const schedule=$('schedulePreview');schedule.replaceChildren(node('div','DISPLAY SCHEDULE','preview-label'));
  schedule.append(node('strong',!s.nightDimming||s.nightStart===s.nightEnd?'Night schedule off':s.nightStart+' – '+s.nightEnd+' · '+(s.nightSleep?'Blank':Math.min(s.brightness,s.nightBrightness)+'% brightness')));
 }
 function setDirty(){
  if(!baseline)return;
  draft=getForm();repaint(draft);dirty=Object.keys(R.diff(baseline,draft)).length>0;
  $('save').disabled=busy||!dirty;$('discard').disabled=busy||!dirty;
  if(dirty)setMessage('Unsaved changes · apply to send to the display');else receipt();
 }
 function receipt(){
  if(!state)return;
  const d=state.display,applied=d?.appliedRevision>=wantedRevision&&d?.appliedRevision>=state.revision;
  const active=d&&Date.now()-Date.parse(d.seenAt)<Math.max(45000,pollSeconds*4000);
  if(wantedRevision&&applied&&active)setMessage('Applied to display','success');
  else if(wantedRevision)setMessage('Saved · waiting for the display to receive settings');
  else setMessage('No unsaved changes');
 }
 function showConnection(){
  if(!state)return;
  const d=state.display,active=d&&Date.now()-Date.parse(d.seenAt)<Math.max(45000,pollSeconds*4000);
  if(active)connection('Display connected',[d.mode,d.page,d.brightness===0?'Asleep':d.brightness!=null?d.brightness+'% brightness':''].filter(Boolean).join(' · '),'online');
  else connection('Display offline','Settings are saved on the server. They will apply when the linked display reconnects.','waiting');
 }
 function accept(value,first=false){
  if(!value?.state)throw Error('Link the display first using its Settings → Phone remote section.');
  const previous=state,oldRoster=JSON.stringify(roster);
  state=value.state;pollSeconds=value.pollSeconds||12;roster=R.roster(state.display?.roster||[]);
  $('pairForm').hidden=true;$('manageLink').hidden=false;$('controls').hidden=false;
  showConnection();
  if(first||!baseline||(!dirty&&(previous?.revision!==state.revision||oldRoster!==JSON.stringify(roster)))){
   baseline=R.snapshot(state.settings);baselineRevision=state.revision;draft=R.snapshot(baseline);dirty=false;paintForm(draft);
  }
  $('save').disabled=busy||!dirty;$('discard').disabled=busy||!dirty;
  if(!dirty)receipt();
 }
 async function connect(input){
  if(busy)return;const current=++epoch;busy=true;$('pairButton').disabled=true;connection('Connecting…','Checking your private display profile.','waiting');
  try{
   if(input.length<24)throw Error('Enter the full private pairing key (at least 24 characters).');
   const value=await R.request('read',input);
   if(current!==epoch)return;accept(value,true);key=input;R.setKey('phone',key);$('pairKey').value='';nextPoll=Date.now()+pollSeconds*1000;
  }catch(e){if(current!==epoch)return;connection('Not linked',e.message,'error');$('pairForm').hidden=false;$('manageLink').hidden=true;$('controls').hidden=true;key='';R.setKey('phone','')}
  finally{busy=false;$('pairButton').disabled=false}
 }
 async function poll(){
  if(!key||busy||document.visibilityState==='hidden'||Date.now()<nextPoll)return;
  const current=epoch;busy=true;nextPoll=Date.now()+pollSeconds*1000;
  try{const value=await R.request('read',key);if(current===epoch)accept(value)}
  catch(e){if(current===epoch){connection('Connection unavailable',e.message,'error');if(!dirty)setMessage('Connection lost · last known settings retained','error')}}
  finally{busy=false;$('save').disabled=!dirty;$('discard').disabled=!dirty}
 }
 async function save(e){
  e.preventDefault();if(busy||!key||!dirty)return;
  let change;
  try{
   draft=getForm();R.patch(draft);R.check(draft);change=R.diff(baseline,draft);
   if(['followMode','followTeam','followDrivers'].some(k=>Object.hasOwn(change,k)))for(const k of ['followMode','followTeam','followDrivers'])change[k]=draft[k];
  }catch(err){setMessage(err.message,'error');return}
  const current=epoch;busy=true;$('save').disabled=true;$('discard').disabled=true;setMessage('Sending settings…');
  const form=$('settingsForm');for(const el of form.querySelectorAll('input,select'))el.disabled=true;
  try{
   const value=await R.request('patch',key,{expectedRevision:baselineRevision,patch:change});
   if(current!==epoch)return;wantedRevision=value.state.revision;dirty=false;accept(value,true);receipt();nextPoll=Date.now()+1000;
  }catch(err){
   if(current!==epoch)return;
   if(err.status===409&&err.state){state=err.state;baseline=R.snapshot(state.settings);baselineRevision=state.revision;draft={...baseline,...change};paintForm(draft);dirty=Object.keys(R.diff(baseline,draft)).length>0;showConnection();setMessage('Settings changed on another device. Review your changes and apply again.','error')}
   else setMessage(err.message+' · your edits have not been discarded.','error');
  }finally{busy=false;for(const el of form.querySelectorAll('input,select'))el.disabled=false;$('save').disabled=!dirty;$('discard').disabled=!dirty}
 }
 $('manageLink').onclick=()=>{if(dirty&&!confirm('Discard unsaved changes and disconnect this phone?'))return;if(busy)return;epoch++;key='';R.setKey('phone','');state=baseline=draft=null;dirty=false;wantedRevision=0;connection('Not linked','Enter the same private key used on your display.');$('pairForm').hidden=false;$('manageLink').hidden=true;$('controls').hidden=true};
 $('pairForm').onsubmit=e=>{e.preventDefault();connect($('pairKey').value.trim())};
 $('settingsForm').onsubmit=save;$('settingsForm').oninput=setDirty;$('settingsForm').onchange=setDirty;
 $('discard').onclick=()=>{if(!state||busy)return;baseline=R.snapshot(state.settings);baselineRevision=state.revision;draft=R.snapshot(baseline);dirty=false;paintForm(draft);setDirty()};
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{for(const tab of document.querySelectorAll('[data-tab]')){const selected=tab===b;tab.classList.toggle('selected',selected);tab.setAttribute('aria-pressed',String(selected));$('panel-'+tab.dataset.tab).hidden=!selected}});
 makeRotations();
 fetch('data/season.json').then(r=>r.ok?r.json():null).then(d=>{fallback=R.roster(d?.drivers||[]);if(state&&!dirty&&!roster.length){draft=baseline;paintForm(draft)}}).catch(()=>{});
 if(key)connect(key);
 setInterval(poll,1000);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){nextPoll=0;poll()}});
 if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
