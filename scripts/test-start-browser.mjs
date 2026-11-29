// Browser integration against isolated PostgreSQL. All non-local network is blocked.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createLocalDb } from './local-db.mjs';
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE || 'playwright');
const {db,call,host}=await createLocalDb({studio:true});
const prompts=JSON.parse(await readFile(new URL('../src/prompts.json',import.meta.url),'utf8'));
const promptsNb=JSON.parse(await readFile(new URL('../src/prompts-nb.json',import.meta.url),'utf8'));
const output=fileURLToPath(new URL('../qa/',import.meta.url));await mkdir(output,{recursive:true});
const webRoot=path.resolve(fileURLToPath(new URL('../dist/client/',import.meta.url)));
const server=createServer(async(req,res)=> {
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);
    let p=path.resolve(webRoot,'.'+pathname);if(p!==webRoot && !p.startsWith(webRoot+path.sep))throw new Error('Path');
    if((await stat(p)).isDirectory())p=path.join(p,'index.html');
    const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'}[path.extname(p)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':type});res.end(await readFile(p));
  }catch {res.writeHead(404);res.end('Not found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const serverless=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE ? (await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default : null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(serverless ? await serverless.executablePath() : undefined),headless:true,args:serverless ? serverless.args.filter(arg=>arg!=='--single-process') : ['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];let intercepted=0,voteCalls=0;
function ok(r){assert.equal(r.status,200,JSON.stringify(r));return r.data;}
async function context({hostToken='',token='',code='',tv=false,width=390,uiLanguage='en'}={}) {
  const c=await browser.newContext({viewport:tv?{width:1920,height:1080}:{width,height:844},deviceScaleFactor:1,reducedMotion:'reduce'});
  await c.addInitScript(({hostToken,token,code,uiLanguage})=> {
    // Init scripts also run on an initial opaque about:blank document.
    try {if(hostToken)sessionStorage.setItem('mortplash-host-session',hostToken);
    if(token&&!localStorage.getItem('mortplash-'+code))localStorage.setItem('mortplash-'+code,token);if(uiLanguage)localStorage.setItem('mortplash-ui-language',uiLanguage);} catch {}
    const observeResults=()=>{const observer=new MutationObserver(()=>{if(!window.__resultObservedAt&&document.querySelector('.winner-celebration'))window.__resultObservedAt=Date.now();});observer.observe(document.body,{childList:true,subtree:true});};
    if(document.body)observeResults();else document.addEventListener('DOMContentLoaded',observeResults,{once:true});
    const RealAudio=window.AudioContext;
    if(RealAudio)window.AudioContext=class extends RealAudio {createOscillator(){window.__tones=(window.__tones||0)+1;return super.createOscillator();}};
  },{hostToken,token,code,uiLanguage});
  await c.route('**/*',async route=> {
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin)return route.continue();
    if(url.pathname==='/functions/v1/mortplash-web') {
      intercepted++;if(req.method()==='POST'&&req.postDataJSON().action==='vote')voteCalls++;
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS'}});
      try {
        const h=req.headers(),result=await call(req.postDataJSON(),{hostToken:h['x-mortplash-host']||'',token:(h.authorization||'').replace(/^Bearer /,'')});
        if(result.data?.room){result.data.room.prompt=Number.isInteger(result.data.room.promptId)?prompts[result.data.room.promptId]:null;delete result.data.room.promptId;}
        return route.fulfill({status:result.status,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'},body:JSON.stringify(result.data)});
      }catch(e){errors.push(String(e));return route.fulfill({status:500,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({error:'Local test error'})});}
    }
    return route.abort();
  });
  if(c.routeWebSocket)await c.routeWebSocket('**/*',socket=>socket.close());
  c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  return c;
}

async function mediaContext(options={}) {
 const c=await context(options);
 await c.addInitScript(()=>{
  window.__media=[];window.__allowAudio=true;
  function record(el){if(!el.__rec){const rec={el,url:el.src,playing:false,plays:0};el.__rec=rec;window.__media.push(rec);Object.defineProperty(el,'paused',{configurable:true,get:()=>!rec.playing});Object.defineProperty(el,'currentTime',{configurable:true,writable:true,value:7});}return el.__rec;}
  HTMLMediaElement.prototype.play=function(){const rec=record(this);rec.plays++;if(!window.__allowAudio)return Promise.reject(new DOMException('Blocked','NotAllowedError'));rec.playing=true;return Promise.resolve();};
  HTMLMediaElement.prototype.pause=function(){record(this).playing=false;};
 });
 return c;
}
const lobbyPlaying=()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3')&&r.playing);
try {
 const h=await host('StartCueQA'),code=ok(await call({action:'create',botCount:4},h)).code;
 const p=ok(await call({action:'join',code,nickname:'CuePlayer',avatarId:4}));
 const screen=ok(await call({action:'screen_link',code},h));
 const pc=await mediaContext({token:p.token,code,uiLanguage:'nb'}),phone=await pc.newPage();await phone.goto(origin+'/?room='+code);await phone.waitForFunction(lobbyPlaying);
 assert.equal(await phone.locator('.game-start-screen').count(),0,'No start screen in lobby');
 const tc=await mediaContext({tv:true,hostToken:h.hostToken,uiLanguage:'nb'}),tv=await tc.newPage();await tv.goto(origin+'/screen?room='+code+'#'+screen.screenToken);await tv.waitForFunction(lobbyPlaying);
 ok(await call({action:'screen_start',code,screenToken:screen.screenToken}));
 for(const page of [phone,tv]){await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await page.locator('.game-start-screen').waitFor();await page.waitForFunction(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-start.mp3')&&r.playing&&r.el.volume>0));assert.equal(await page.evaluate(lobbyPlaying),false);}
 await tv.screenshot({path:path.join(output,'game-start-tv.png')});await phone.setViewportSize({width:320,height:844});await phone.screenshot({path:path.join(output,'game-start-phone.png')});assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await tv.locator('.game-start-fading').waitFor({timeout:12000});await tv.waitForFunction(()=>{const e=document.querySelector('.game-start-fading');return e&&Number(getComputedStyle(e).opacity)<.95;});
 await tv.locator('.theme-spin').waitFor({timeout:4000});assert.equal(ok(await call({action:'state',code},h)).room.phase,'theme_roll','Writing has not started behind the screen');
 // Join late during the tail: seek to elapsed server time, not a fresh 18s cue.
 await db.query('update mortplash_private.rooms set deadline=$2 where code=$1',[code,Date.now()+2300]);
 const lc=await mediaContext({tv:true,uiLanguage:'en'}),late=await lc.newPage();await late.goto(origin+'/screen?room='+code+'#'+screen.screenToken);await late.waitForFunction(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-start.mp3')&&r.playing&&r.el.currentTime>15&&r.el.volume<.35));
 for(const page of [phone,tv])await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await phone.locator('main[data-phase=write]').waitFor({timeout:7000});await tv.locator('main[data-phase=write]').waitFor({timeout:7000});await phone.waitForFunction(lobbyPlaying);await tv.waitForFunction(lobbyPlaying);
 const state=ok(await call({action:'state',code},h));assert.ok(state.room.deadline-state.serverTime>85000,'Full answer time starts after opening');
 assert.ok(await tv.evaluate(()=>window.__media.filter(r=>r.url.endsWith('/music/mortplash-start.mp3')).every(r=>!r.playing)));
 assert.ok(await phone.evaluate(()=>{const rows=window.__media.filter(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3'));return rows.length===1&&rows[0].el.currentTime===7&&Math.abs(rows[0].el.volume-.075)<.001;}),'Writing reuses the same lobby playhead at quiet volume');
 await phone.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));assert.equal(await phone.evaluate(()=>window.__media.filter(r=>r.url.endsWith('/music/mortplash-start.mp3')).length),1,'Polling does not replay the start cue');
 await tv.getByRole('link',{name:'Administrer spill',exact:true}).click();await tv.locator('main:not(.tv-display)[data-phase=write]').waitFor();await tv.waitForFunction(lobbyPlaying);assert.equal(await tv.evaluate(()=>window.__media.filter(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3')).length),1,'SPA controller navigation keeps one playing lobby track');
 await phone.getByRole('button',{name:'Slå av musikk',exact:true}).click();await phone.waitForFunction(()=>!window.__media.some(r=>r.url.endsWith('/music/mortplash-lobby-v2.mp3')&&r.playing));await phone.getByRole('button',{name:'Slå på musikk',exact:true}).click();await phone.waitForFunction(lobbyPlaying);
 // Explicit mute is retained, and an autoplay rejection recovers on a gesture.
 const muted=await mediaContext({uiLanguage:'nb'});await muted.addInitScript(()=>{try{localStorage.setItem('mortplash-music-phone','off');}catch{}});const mp=await muted.newPage();await mp.goto(origin+'/play');await mp.locator('.avatar-grid').waitFor();assert.equal(await mp.evaluate(lobbyPlaying),false);
 const blocked=await mediaContext({uiLanguage:'nb'});await blocked.addInitScript(()=>{window.__allowAudio=false;});const bp=await blocked.newPage();await bp.goto(origin+'/play');await bp.locator('.avatar-grid').waitFor();assert.equal(await bp.evaluate(lobbyPlaying),false);await bp.evaluate(()=>{window.__allowAudio=true;});await bp.getByLabel('Kallenavn',{exact:true}).click();await bp.waitForFunction(lobbyPlaying);
 assert.deepEqual(errors,[]);console.log('PASS: automatic lobby/writing music on player and TV; synchronized opening and visual fade, one non-looping start cue, late-join seek and quiet fade tail, full writing timer, shared lobby playhead, no poll replay, stored mute and autoplay recovery.');
 for(const c of [pc,tc,lc,muted,blocked])await c.close();
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
