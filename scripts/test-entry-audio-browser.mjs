import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve('dist/client');
const server=createServer(async(req,res)=>{
 try{
  let file=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);
  if(!file.startsWith(root+path.sep)&&file!==root)throw Error('Path');
  if((await stat(file)).isDirectory())file=path.join(file,'index.html');
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg'})[path.extname(file)]||'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const runtime=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(runtime?await runtime.executablePath():undefined),args:runtime?runtime.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
async function entry({blocked=false,musicOff=false,muted=false,route="/host"}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'no-preference'});
 await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await context.addInitScript(({blocked,musicOff,muted})=>{
  try{if(musicOff)localStorage.setItem('mortplash-music-phone','off');if(muted)localStorage.setItem('mortplash-sound','off');}catch{}
  window.__media=[];window.__allowAudio=!blocked;
  function record(el){if(!el.__rec){const r={el,url:el.src,playing:false,plays:0,pauses:0};el.__rec=r;window.__media.push(r);Object.defineProperty(el,'paused',{configurable:true,get:()=>!r.playing});Object.defineProperty(el,'currentTime',{configurable:true,writable:true,value:7});}return el.__rec;}
  HTMLMediaElement.prototype.play=function(){const r=record(this);r.plays++;if(!window.__allowAudio)return Promise.reject(new DOMException('Blocked','NotAllowedError'));r.playing=true;return Promise.resolve();};
  HTMLMediaElement.prototype.pause=function(){const r=record(this);r.pauses++;r.playing=false;};
 },{blocked,musicOff,muted});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+route);
 return {context,page};
}
async function settled(page){await page.waitForFunction(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3')&&r.playing&&Math.abs(r.el.volume-.12)<.001));}
try{
 const h=await entry();await h.page.locator('.royal-intro').waitFor();
 await h.page.waitForFunction(()=>window.__media.some(r=>r.el.src.endsWith('/intro/sfx/mortplash-announcer.mp3')&&r.playing),{},{timeout:11000});
 assert.equal(await h.page.locator('.royal-intro').getAttribute('data-stage'),'reveal');
 await h.page.locator('.royal-intro').waitFor({state:'detached',timeout:13000});await settled(h.page);
 await h.page.evaluate(()=>window.__media.find(r=>r.el.src.endsWith('/music/mortplash-lobby-v2.mp3')).el.dispatchEvent(new Event('ended')));
 assert.ok(await h.page.evaluate(()=>window.__media.some(r=>r.el.src.endsWith('/music/mortplash-lobby-2.mp3')&&r.playing)));
 await h.page.evaluate(()=>window.__media.find(r=>r.el.src.endsWith('/music/mortplash-lobby-2.mp3')).el.dispatchEvent(new Event('ended')));
 assert.ok(await h.page.evaluate(()=>window.__media.some(r=>r.el.src.endsWith('/music/mortplash-lobby-v2.mp3')&&r.playing)));
 await h.page.reload();await h.page.locator('.royal-intro').waitFor();await h.page.getByRole('button',{name:/Hopp over/}).click();await h.context.close();
 const p=await entry({route:'/play?room=ABCD'});await p.page.locator('.royal-intro').waitFor();
 await p.page.waitForFunction(()=>window.__media.some(r=>r.el.src.endsWith('/intro/sfx/mortplash-announcer.mp3')&&r.playing),{},{timeout:11000});
 await p.page.getByRole('button',{name:/Hopp over/}).click();await p.page.waitForTimeout(2100);
 assert.ok(await p.page.evaluate(()=>window.__media.every(r=>!r.playing)));
 assert.equal(await p.page.evaluate(()=>window.__media.some(r=>r.el.src.includes('lobby'))),false);
 await p.page.reload();await p.page.locator('.royal-intro').waitFor();await p.context.close();
 const m=await entry({route:'/'});assert.equal(await m.page.locator('.royal-intro').count(),0);await m.page.getByRole('link',{name:/Spill Mortplash/}).click();await m.page.locator('.royal-intro').waitFor();await m.context.close();
 assert.deepEqual(errors,[]);console.log('PASS: announcer synchronized to logo; both lobby tracks alternate; host/player entry and reload always show intro; menu navigation shows intro; player returns to silence.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
