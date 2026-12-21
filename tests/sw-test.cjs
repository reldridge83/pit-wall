/* Check the offline base app can install even with supplementary replay assets missing. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const listeners={},required=[],optional=[];let installed=false;
const cache={async addAll(paths){required.push(...paths)},async add(file){optional.push(file);throw Error('Not deployed (404)')}};
const ctx=vm.createContext({self:{addEventListener(type,handler){listeners[type]=handler},skipWaiting(){installed=true}},caches:{async open(){return cache}},Promise,URL});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8'),ctx);
(async()=>{let done;listeners.install({waitUntil(p){done=p}});await done;assert.equal(installed,true);assert.ok(required.includes('./app.js'));assert.ok(required.includes('./led.js'));assert.ok(required.includes('./circuit.js'));assert.ok(required.includes('./data/race.json'));assert.equal(required.includes('./data/archive.json'),false);assert.deepEqual(optional,['./data/replays/11326.json','./data/replays/9636.json','./data/circuits/9947.json','./data/circuits/9943.json','./data/circuits/11326.json','./data/circuits/9636.json']);console.log('PASS: v1.3.1 service worker installs base cache even when supplementary replay files are missing.');})().catch(e=>{console.error(e);process.exit(1)});
