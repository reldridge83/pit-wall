/* Independent VM browser contexts with real shared-state API; no common localStorage.
   Tests application event handlers and the real phone controller without a browser dependency. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createRemoteHandler,fileStore} from '../server/remote-service.mjs';
const root=fileURLToPath(new URL('..',import.meta.url)),dir=await mkdtemp(join(tmpdir(),'pitwall-integration-')),key='independent-test-key-01234567890';
const server=createRemoteHandler({key,store:fileStore(join(dir,'profile.json')),local:true});
const read=f=>readFileSync(join(root,f),'utf8');
const apiFetch=async(url,opts={})=>{
 if(url.startsWith('/api/remote'))return server(new Request('http://localhost'+url,opts));
 if(url.startsWith('/api/live'))return {ok:true,json:async()=>({configured:false,unlocked:false})};
 return {ok:true,json:async()=>JSON.parse(read(url))};
};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function eventually(fn,msg){for(let i=0;i<100;i++){if(fn())return;await wait(10)}throw Error(msg)}
function browser(){
 const storage=new Map(),intervals=[],elements={},tabs=[];
 class Element{
  constructor(id='',tag='DIV'){this.id=id;this.tagName=tag;this.value='';this.innerHTML='';this.textContent='';this.dataset={};this.style={setProperty(){}};this.checked=false;this.hidden=false;this.disabled=false;this.open=false;this.children=[];this.classList={toggle(){}};this.scrollTop=0;}
  addEventListener(type,fn){this['on'+type]=fn}
  setAttribute(k,v){this[k]=v} showModal(){this.open=true} close(){this.open=false} focus(){}
  append(...args){this.children.push(...args);for(const el of args)if(el.id)elements[el.id]=el}
  replaceChildren(...args){this.children=[];this.append(...args)}
  querySelectorAll(){return Object.values(elements).filter(e=>['INPUT','SELECT'].includes(e.tagName))}
 }
 const el=id=>elements[id]??=new Element(id);
 function Option(label,value){this.textContent=label;this.value=value;}
 const context=vm.createContext({console,Date,Intl,Map,Number,Math,JSON,Array,String,AbortController,AbortSignal,Option,confirm:()=>true,alert(){},fetch:apiFetch,setTimeout,performance:{now:()=>100},setInterval:fn=>{intervals.push(fn);return intervals.length},document:{body:{dataset:{},classList:{toggle(){}}},getElementById:el,querySelectorAll:s=>s==='[data-tab]'?tabs:[],querySelector:()=>el('brand'),createElement:tag=>new Element('',tag.toUpperCase()),addEventListener(){},visibilityState:'visible',documentElement:{},activeElement:{tagName:'BODY'}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},navigator:{},location:{protocol:'http:'}});
 return {storage,intervals,el,run:s=>vm.runInContext(s,context),load:f=>vm.runInContext(read(f),context)}
}
try{
 const display=browser();for(const f of ['archive.js','season.js','circuit.js','led.js','remote-shared.js','app.js'])display.load(f);await eventually(()=>display.run('!!data.race'),'Race failed to load');
 display.run('run.race.t=2400;toggleDisplay();settings.displayAuto=false;persistSettings();renderDisplay()');
 display.el('remoteKey').value=key;display.el('linkRemote').onclick();
 await eventually(()=>display.el('remoteLinkStatus').textContent==='Linked · phone settings synced','Display link failed');
 const phone=browser();phone.load('remote-shared.js');phone.load('remote-ui.js');phone.el('pairKey').value=key;phone.el('pairForm').onsubmit({preventDefault(){}});
 await eventually(()=>phone.el('connectionTitle').textContent==='Display connected','Phone pair failed');
 assert.equal(phone.el('team').value,'McLaren');assert.equal(phone.el('displayAuto').checked,false);assert.equal(Number(phone.el('rotation-map').value),15);
 // Independent phone sends changes through API, not its localStorage.
 phone.el('followMode').value='drivers';phone.el('followDriver1').value='PIA';phone.el('followDriver2').value='NOR';
 phone.el('brightness').value='65';phone.el('nightSleep').checked=true;phone.el('timingAlerts').checked=false;phone.el('rotation-map').value='30';phone.el('rotation-clock').value='0';phone.el('rotation-weekend').value='45';phone.el('settingsForm').oninput();
 assert.equal(phone.el('save').disabled,false);
 await phone.el('settingsForm').onsubmit({preventDefault(){}});
 assert.match(phone.el('saveStatus').textContent,/Saved/);
 assert.equal(display.run('settings.brightness'),100);
 await display.run('syncRemoteDisplay()');assert.equal(display.run('settings.brightness'),65);assert.equal(display.run('settings.nightSleep'),true);assert.equal(display.run('settings.timingAlerts'),false);
 assert.equal(display.run('settings.followDrivers.join(" + ")'),'PIA + NOR');assert.equal(display.run('rotationDuration("map")'),30);assert.equal(display.run('rotationDuration("clock")'),0);assert.equal(display.run('rotationDuration("weekend")'),45);
 assert.equal(display.run('run.race.t'),2400);assert.equal(display.run('mode'),'race');assert.equal(display.run('settings.display'),true);
 assert.equal(display.run('nightSleeping(new Date(2026,11,21,23,0))'),true);
 assert.equal(display.run('nightSleeping(new Date(2026,11,22,12,0))'),false);
 assert.equal(display.run('nightSleeping(new Date(2026,11,21,23,0),{...settings,display:false})'),false);
 // Acknowledgement travels back on the next display heartbeat; the next phone poll sees it.
 await display.run('syncRemoteDisplay()');await wait(1100);await phone.intervals[0]();
 await eventually(()=>phone.el('saveStatus').textContent==='Applied to display','No display receipt');
 // Local settings edits are reflected on the remote.
 display.el('brightness').value='80';display.el('brightness').oninput();await display.run('syncRemoteDisplay()');
 const state=await (await apiFetch('/api/remote?op=read',{method:'POST',headers:{Authorization:'Bearer '+key},body:'{}'})).json();assert.equal(state.state.settings.brightness,80);
 // A separate phone edit of an old profile must conflict instead of silently replacing the newer state.
 phone.el('nightBrightness').value='25';phone.el('settingsForm').oninput();await phone.el('settingsForm').onsubmit({preventDefault(){}});
 assert.match(phone.el('saveStatus').textContent,/Review your changes/);assert.equal(Number(phone.el('brightness').value),80);assert.equal(Number(phone.el('nightBrightness').value),25);
 await phone.el('settingsForm').onsubmit({preventDefault(){}});await display.run('syncRemoteDisplay()');
 assert.equal(display.run('settings.nightBrightness'),25);assert.equal(display.run('settings.brightness'),80);
 const rotated=display.run('displayRotated');await display.run('syncRemoteDisplay()');assert.equal(display.run('displayRotated'),rotated);
 assert.notEqual(display.storage,phone.storage);assert.equal(phone.storage.has('pitwall-v1-settings'),false);
 console.log('PASS: independent display and phone contexts, secure linking, saved settings and acknowledgements, local edits, conflict review, night blackout and unchanged replay/rotation clocks.');
}finally{await rm(dir,{recursive:true,force:true})}
