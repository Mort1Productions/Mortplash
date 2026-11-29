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
async function entry({blocked=false,musicOff=false,muted=false}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'no-preference'});
 await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await context.addInitScript(({blocked,musicOff,muted})=>{
  try{if(musicOff)localStorage.setItem('mortplash-music-phone','off');if(muted)localStorage.setItem('mortplash-sound','off');}catch{}
  window.__media=[];window.__allowAudio=!blocked;
  function record(el){if(!el.__rec){const r={el,url:el.src,playing:false,plays:0,pauses:0};el.__rec=r;window.__media.push(r);Object.defineProperty(el,'paused',{configurable:true,get:()=>!r.playing});Object.defineProperty(el,'currentTime',{configurable:true,writable:true,value:7});}return el.__rec;}
  HTMLMediaElement.prototype.play=function(){const r=record(this);r.plays++;if(!window.__allowAudio)return Promise.reject(new DOMException('Blocked','NotAllowedError'));r.playing=true;return Promise.resolve();};
  HTMLMediaElement.prototype.pause=function(){const r=record(this);r.pauses++;r.playing=false;};
 },{blocked,musicOff,muted});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/host?view=admin');
 return {context,page};
}
async function settled(page){await page.waitForFunction(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3')&&r.playing&&Math.abs(r.el.volume-.12)<.001));}

try{
 await mkdir('qa',{recursive:true});
 // An earlier stored mute must not suppress the newly requested audible intro.
 const {context,page}=await entry({muted:true});await page.locator('.royal-playing').waitFor();const started=await page.evaluate(()=>performance.now());
 assert.ok(await page.evaluate(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-intro.mp3')&&r.playing&&!r.el.muted&&r.el.autoplay)));
 assert.equal(await page.evaluate(()=>localStorage.getItem('mortplash-sound')),'on');
 for(const width of [320,1280,1920]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const skip=await page.locator('.royal-skip').boundingBox();assert.ok(skip.y+skip.height<=900);}
 await page.waitForFunction(()=>document.querySelector('.royal-intro')?.dataset.stage==='reveal',{},{timeout:10000});await page.screenshot({path:'qa/short-intro-reveal.png'});
 await page.waitForFunction(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3')&&r.playing),{},{timeout:10000});
 const before=await page.evaluate(()=>window.__media.findLast(r=>r.url.endsWith('/music/mortplash-intro.mp3')).el.volume);
 await page.waitForTimeout(650);
 assert.ok(await page.evaluate(before=>{const intro=window.__media.findLast(r=>r.url.endsWith('/music/mortplash-intro.mp3'));const lobby=window.__media.find(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3'));return intro.playing&&intro.el.volume>0&&intro.el.volume<before&&lobby.playing&&lobby.el.volume>0&&lobby.el.volume<.12;},before));
 await page.locator('.royal-intro').waitFor({state:'detached',timeout:5000});const elapsed=await page.evaluate(start=>performance.now()-start,started);assert.ok(elapsed>=16000&&elapsed<20500,'Intro ends after roughly 18 seconds, not 25');await settled(page);
 assert.ok(await page.evaluate(()=>{const lobby=window.__media.filter(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3'));return lobby.length===1&&lobby[0].el.currentTime===7&&window.__media.filter(r=>r.url.endsWith('/music/mortplash-intro.mp3')).every(r=>!r.playing);}));
 assert.ok(await page.evaluate(()=>window.__media.some(r=>r.url.endsWith('/intro/sfx/curtain.mp3'))&&window.__media.some(r=>r.url.endsWith('/intro/sfx/mortplash-announcer.mp3'))));
 await page.reload();await page.locator('.royal-intro').waitFor();assert.equal(await page.locator('.royal-intro').count(),1);await context.close();
 const skipped=await entry();await skipped.page.getByRole('button',{name:/Hopp over/}).click();await skipped.page.waitForTimeout(200);assert.ok(await skipped.page.evaluate(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-intro.mp3')&&r.playing&&r.el.volume>0&&r.el.volume<.35)));await settled(skipped.page);await skipped.context.close();
 const silent=await entry();await silent.page.locator('.royal-sound').click();await silent.page.getByRole('button',{name:/Hopp over/}).click();assert.ok(await silent.page.evaluate(()=>window.__media.every(r=>!r.playing||r.el.muted)));assert.equal(await silent.page.evaluate(()=>localStorage.getItem('mortplash-sound')),'off');await silent.context.close();
 const opted=await entry({musicOff:true});await opted.page.getByRole('button',{name:/Hopp over/}).click();await opted.page.waitForTimeout(2100);assert.ok(await opted.page.evaluate(()=>window.__media.filter(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3')).every(r=>!r.playing)));assert.equal(await opted.page.evaluate(()=>localStorage.getItem('mortplash-music-phone')),'off');await opted.context.close();
 const blocked=await entry({blocked:true});await blocked.page.locator('.royal-audio-hint').waitFor();await blocked.page.evaluate(()=>window.__allowAudio=true);await blocked.page.locator('.royal-sound').click();await blocked.page.locator('.royal-audio-hint').waitFor({state:'detached'});await blocked.page.getByRole('button',{name:/Hopp over/}).click();await settled(blocked.page);await blocked.context.close();
 assert.deepEqual(errors,[]);console.log('PASS: automatic unmuted intro, 18-second timeline, responsive mobile/PC/TV, smooth natural/skip fades, one continuous lobby playhead, manual mute, music preference, entry replay and blocked-autoplay recovery.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
