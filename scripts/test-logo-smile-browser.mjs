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
async function settled(page){await page.waitForFunction(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3')&&r.playing&&Math.abs(r.el.volume-.12)<.001));}try{
 const {context,page}=await entry({route:'/'});await page.locator('.animated-mort-logo').waitFor();
 assert.ok(await page.locator('.animated-mort-logo image').evaluateAll(es=>es.some(e=>e.getAttribute('href')==='/brand/mortplash-logo-v4.webp')));
 const smile=page.locator('.mort-logo-smile');
 async function frame(time){return smile.evaluate((e,time)=>{const a=e.getAnimations()[0];a.pause();a.currentTime=time;return Number(getComputedStyle(e).opacity);},time);}
 assert.equal(await frame(0),0);assert.equal(await frame(6100),1);assert.equal(await frame(7200),0);
 const duration=await smile.evaluate(e=>{const a=e.getAnimations()[0];let shown=0;for(let t=0;t<9000;t+=50){a.currentTime=t;if(Number(getComputedStyle(e).opacity)>.01)shown+=50;}a.currentTime=0;return shown;});assert.ok(duration>400&&duration<1000,'Smile lasts less than one second per nine-second cycle');
 await frame(0);await page.screenshot({path:'qa/logo-resting.png'});await frame(6100);await page.screenshot({path:'qa/logo-brief-smile.png'});
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await smile.evaluate(e=>getComputedStyle(e).display),'none');
 await page.emulateMedia({reducedMotion:'no-preference'});await page.goto(origin+'/play');await page.locator('.royal-intro').waitFor();assert.equal(await page.locator('.royal-reveal .mort-logo-smile').evaluate(e=>getComputedStyle(e).animationPlayState),'paused');
 await context.close();assert.deepEqual(errors,[]);console.log('PASS: resting logo is default; toothy smile is visible for less than one second per nine-second cycle; reduced motion keeps resting expression; intro smile waits for the reveal.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
