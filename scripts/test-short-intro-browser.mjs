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
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/');
 return {context,page};
}
async function settled(page){await page.waitForFunction(()=>window.__media.filter(r=>new URL(r.url,location.href).pathname.endsWith('/music/mortplash-intro.mp3')).every(r=>!r.playing));}
try{
 await mkdir('qa',{recursive:true});
 const {context,page}=await entry();await page.locator('.royal-playing').waitFor();const started=await page.evaluate(()=>performance.now());
 assert.ok(await page.evaluate(()=>window.__media.some(r=>new URL(r.url,location.href).pathname.endsWith('/music/mortplash-intro.mp3')&&r.playing&&!r.el.muted&&r.el.autoplay)));
 for(const width of [320,1280,1920]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const skip=await page.locator('.royal-skip').boundingBox();assert.ok(skip.y+skip.height<=900);}
 await page.waitForFunction(()=>document.querySelector('.royal-intro')?.dataset.stage==='reveal',{},{timeout:10000});await page.screenshot({path:'qa/short-intro-reveal.png'});
 await page.locator('.royal-intro').waitFor({state:'detached',timeout:16000});const elapsed=await page.evaluate(start=>performance.now()-start,started);assert.ok(elapsed>=16000&&elapsed<20500,`Intro elapsed: ${elapsed}ms`);
 await settled(page);assert.ok(await page.evaluate(()=>window.__media.every(r=>!r.playing)));await page.locator('.main-menu').waitFor();
 await page.reload();await page.locator('.main-menu').waitFor();assert.equal(await page.locator('.royal-intro').count(),0);await context.close();
 const skipped=await entry();await skipped.page.locator('.royal-skip').click();await skipped.page.locator('.main-menu').waitFor();await settled(skipped.page);await skipped.page.goto(origin+'/host?view=admin');await skipped.page.locator('.admin-panel').waitFor();assert.equal(await skipped.page.locator('.royal-intro').count(),0);await skipped.page.goto(origin+'/');await skipped.page.locator('.main-menu').waitFor();assert.equal(await skipped.page.locator('.royal-intro').count(),0);await skipped.context.close();
 for(const route of ['/host?view=admin','/host','/play','/play?room=ABCD','/screen?room=ABCD']){
 const direct=await browser.newContext();await direct.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());const p=await direct.newPage();await p.goto(origin+route);await p.locator('#root > *').first().waitFor();assert.equal(await p.locator('.royal-intro').count(),0);await direct.close();}
 const silent=await entry({muted:true});await silent.page.locator('.royal-skip').click();await silent.page.locator('.main-menu').waitFor();assert.ok(await silent.page.evaluate(()=>window.__media.every(r=>!r.playing||r.el.muted)));await silent.context.close();
 const blocked=await entry({blocked:true});await blocked.page.locator('.royal-audio-hint').waitFor();await blocked.page.evaluate(()=>window.__allowAudio=true);await blocked.page.locator('.royal-sound').click();await blocked.page.locator('.royal-audio-hint').waitFor({state:'detached'});await blocked.page.locator('.royal-skip').click();await settled(blocked.page);await blocked.context.close();
 assert.deepEqual(errors,[]);console.log('PASS main-page intro once per tab, direct route bypass, fade to silent menu, mute and blocked autoplay recovery');
}finally{await browser.close();await new Promise(r=>server.close(r));}
