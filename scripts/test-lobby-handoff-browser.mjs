// Actual media playback in Chromium; emulate iOS fixed-volume capability
// separately from real device testing. No game/network credentials involved.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE||'playwright');
const runtime=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const js=(await build({stdin:{contents:'import * as m from "./src/lobby-music"; window.music=m; document.querySelector("button").onclick=()=>m.setLobbyMusic(true);',resolveDir:process.cwd()},bundle:true,write:false,platform:'browser'})).outputFiles[0].text;
const media=new Map();
for(const file of ['mortplash-lobby-v2.mp3','mortplash-start.mp3'])media.set('/music/'+file,await readFile('public/music/'+file));
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/'){res.setHeader('Content-Type','text/html');res.end('<button>Play</button><script src="/test.js"></script>');return;}
 if(pathname==='/test.js'){res.setHeader('Content-Type','application/javascript');res.end(js);return;}
 const data=media.get(pathname);
 if(!data){res.writeHead(404);res.end();return;}
 const respond=()=>{
  if(res.destroyed)return;
  const range=/bytes=(\d+)-(\d*)/.exec(req.headers.range||'');
  if(range){const first=Number(range[1]),last=range[2]?Math.min(Number(range[2]),data.length-1):data.length-1;if(first>last){res.writeHead(416,{'Content-Range':'bytes */'+data.length});res.end();return;}res.writeHead(206,{'Accept-Ranges':'bytes','Content-Range':'bytes '+first+'-'+last+'/'+data.length,'Content-Length':last-first+1,'Content-Type':'audio/mpeg'});res.end(data.subarray(first,last+1));}
  else {res.writeHead(200,{'Accept-Ranges':'bytes','Content-Length':data.length,'Content-Type':'audio/mpeg'});res.end(data);}
 };
 // Mimic a cold start-track request on a slow connection.
 if(pathname.endsWith('mortplash-start.mp3'))setTimeout(respond,1500);else respond();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(runtime?await runtime.executablePath():undefined),headless:true,args:runtime?runtime.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const fixed of [false,true]){
  const context=await browser.newContext(fixed?{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'}:{});
  const p=await context.newPage();await p.goto(origin);
  await p.getByRole('button',{name:'Play'}).click();
  await p.waitForFunction(()=>window.music.musicDiagnostics().status==='playing'&&window.music.lobbyTrack().currentTime>.25);
  await p.evaluate(()=>{window.old=window.music.lobbyTrack();window.before=window.old.currentTime;window.music.setShowMusic('start',.35,'test',Date.now()+18000);});
  await p.waitForTimeout(600);
  const before=await p.evaluate(()=>({paused:window.old.paused,delta:window.old.currentTime-window.before,status:window.music.musicDiagnostics().status}));
  assert.equal(before.paused,false,'Old lobby music must still be playing during incoming load');
  assert.ok(before.delta>.25,JSON.stringify(before));
  await p.waitForFunction(()=>window.music.musicDiagnostics().track==='mortplash-start.mp3'&&window.music.musicDiagnostics().status==='playing',{},{timeout:9000});
  assert.ok(await p.evaluate(()=>window.old.paused&&!window.music.lobbyTrack().paused));
  await p.evaluate(()=>window.music.setShowMusic(null));assert.ok(await p.evaluate(()=>window.music.lobbyTrack().paused));
  console.log('PASS real Chromium media handoff, '+(fixed?'fixed-volume/iPhone UA fallback':'volume crossfade')+', no silent gap during a delayed start track.');
  await context.close();
 }
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
