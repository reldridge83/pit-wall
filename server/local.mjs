/* Home-network server. No paid services or dependencies, Node 22+.
   Run from the extracted project with node server/local.mjs. */
import http from 'node:http';
import {networkInterfaces,homedir} from 'node:os';
import {resolve,join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {createRemoteHandler,fileStore} from './remote-service.mjs';
import {GET as liveGET,POST as livePOST} from '../api/live.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const home=process.env.PITWALL_STATE_DIR||join(homedir(),'.pitwall');
await mkdir(home,{recursive:true,mode:0o700});
const keyFile=join(home,'pairing-key');
let key=process.env.PITWALL_REMOTE_KEY;
if(!key){try{key=(await readFile(keyFile,'utf8')).trim()}catch(e){if(e.code!=='ENOENT')throw e;key=randomBytes(18).toString('base64url');await writeFile(keyFile,key,{mode:0o600,flag:'wx'})}}
if(key.length<24||key.length>256)throw Error('Pairing key must be 24–256 characters.');
const remote=createRemoteHandler({key,store:fileStore(join(home,'remote-state.json')),local:true});
const ports=Number(process.env.PORT||8765);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png'};
const allowed=new Set(['index.html','remote.html','styles.css','remote.css','remote-ui.js','remote-shared.js','app.js','archive.js','season.js','circuit.js','led.js','sw.js','manifest.webmanifest','remote.webmanifest']);
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://'+(req.headers.host||'localhost:'+ports));
  if(url.pathname==='/api/remote'||url.pathname==='/api/live'){
   const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>25000){res.writeHead(413);res.end();return}chunks.push(c)}
   const request=new Request(url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
   const response=url.pathname==='/api/remote'?await remote(request):await(req.method==='POST'?livePOST:liveGET)(request);
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
  let p=decodeURIComponent(url.pathname).replace(/^\//,'');if(!p)p='index.html';if(p==='remote')p='remote.html';if(p==='index')p='index.html';
  if(!(allowed.has(p)||/^(?:data\/(?:replays\/|circuits\/)?[a-zA-Z0-9_-]+\.json|icons\/[a-zA-Z0-9_-]+\.png)$/.test(p))){res.writeHead(404);res.end('Not found');return}
  const path=resolve(root,p);if(!(await stat(path)).isFile())throw Error('not found');
  res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
  res.end(req.method==='HEAD'?undefined:await readFile(path));
 }catch{if(!res.headersSent)res.writeHead(404);res.end('Unavailable')}
});
server.listen(ports,'0.0.0.0',()=>{
 console.log('\nPIT WALL home-network server\nDisplay: http://localhost:'+ports+'/');
 try{for(const entries of Object.values(networkInterfaces()))for(const a of entries||[])if(a.family==='IPv4'&&!a.internal)console.log('iPhone: http://'+a.address+':'+ports+'/remote.html')}catch{console.log('iPhone: http://<computer LAN IP>:'+ports+'/remote.html (Use ipconfig on Windows to find the IPv4 address.)')}
 console.log('Private pairing key: '+key+'\nKeep this terminal open. Use a trusted private Wi-Fi network only; do not forward this port.\n');
});
