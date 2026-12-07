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

async function skipIntro(page){await page.locator('.royal-skip').click();if(new URL(page.url()).pathname==='/play'){await page.waitForTimeout(2100);await page.evaluate(()=>{window.__audioCreates=0;window.__audioPlays=0;});}}

async function inspectAudio(c){await c.addInitScript(()=>{window.__audioCreates=0;window.__audioPlays=0;const A=window.Audio;window.Audio=function(...args){window.__audioCreates++;return new A(...args);};HTMLMediaElement.prototype.play=function(){window.__audioPlays++;return Promise.resolve();};});}
async function refreshPage(p){await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));}try{
 const h=await host('AvatarBankHost'),code=ok(await call({action:'create',rounds:3,botCount:0},h)).code;
 const first=ok(await call({action:'join',code,nickname:'CatalogCheck',avatarId:0}));
 for(let id=0;id<=27;id++){ok(await call({action:'avatar',code,avatarId:id},{token:first.token}));const state=ok(await call({action:'state',code},{token:first.token}));assert.equal(state.me.avatarId,id);}
 const sets=new Set();
 for(const uiLanguage of ['nb','en']){
 const c=await context({uiLanguage});await inspectAudio(c);await c.addInitScript(()=>{try{if(localStorage.getItem('mortplash-avatar')===null)localStorage.setItem('mortplash-avatar','27');}catch{}});
 const p=await c.newPage();await p.goto(origin+'/play');await skipIntro(p);
 const ids=()=>p.locator('.avatar-grid input').evaluateAll(xs=>xs.map(x=>Number(x.value)));
 const choices=await ids();sets.add(choices.join(','));assert.equal(choices.length,8);assert.equal(new Set(choices).size,8);assert.ok(choices.includes(27));await p.locator('input[value="27"]').waitFor({state:'attached'});assert.ok(await p.locator('input[value="27"]').isChecked());
 await p.locator('#room-code').fill(code.toLowerCase());await p.locator('#player-nickname').fill('Avatar'+uiLanguage);assert.deepEqual(await ids(),choices);
 await p.locator('.entry-menu summary').click();await p.getByLabel('Språk / Language').selectOption(uiLanguage==='nb'?'en':'nb');await p.locator('.entry-menu summary').click();assert.deepEqual(await ids(),choices);
 const next=choices.find(id=>id>=0&&id!==27)??choices[0];await p.locator('input[value="'+next+'"]').check();assert.deepEqual(await ids(),choices);await p.locator('input[value="27"]').check();
 for(const [width,height]of [[390,660],[320,460]]){await p.setViewportSize({width,height});assert.deepEqual(await ids(),choices);const b=await p.locator('.join-card>.button').boundingBox();assert.ok(b.y+b.height<=height);assert.ok(await p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));await p.waitForFunction(()=>Array.from(document.querySelectorAll('.avatar-grid img')).every(i=>i.complete&&i.naturalWidth===768));await p.screenshot({path:path.join(output,`avatar-bank-entry-${uiLanguage}-${width}.png`)});}
 await p.locator('.join-card>.button').click();await p.locator('.my-avatar-card [data-avatar-id="27"]').waitFor();assert.ok((await p.locator('.my-avatar-card img').getAttribute('src')).split('?')[0].endsWith('snowman.webp'));assert.equal(await p.evaluate(()=>localStorage.getItem('mortplash-avatar')),'27');
 const token=await p.evaluate(code=>localStorage.getItem('mortplash-'+code),code);assert.equal(ok(await call({action:'state',code},{token})).me.avatarId,27);
 await p.locator('.my-avatar-card>.text-button').click();await p.locator('.avatar-editor .avatar-grid').waitFor();const editor=await ids();assert.equal(editor.length,8);assert.ok(editor.includes(27));sets.add(editor.join(','));await refreshPage(p);await p.waitForTimeout(2200);assert.deepEqual(await ids(),editor,'Polling must not reshuffle');
 const changed=editor.find(id=>id!==27);await p.locator('input[value="'+changed+'"]').check();await p.locator('.avatar-editor>.button').click();await p.locator('.avatar-editor').waitFor({state:'detached'});assert.equal(ok(await call({action:'state',code},{token})).me.avatarId,changed);
 await p.reload();await skipIntro(p);await p.locator('.my-avatar-card [data-avatar-id="'+changed+'"]').waitFor();assert.equal(await p.evaluate(()=>Number(localStorage.getItem('mortplash-avatar'))),changed);
 await c.close();
 }
 assert.ok(sets.size>=2,'Separate picker visits draw different samples');
 const hc=await context({hostToken:h.hostToken,tv:true}),tv=await hc.newPage();await inspectAudio(hc);await tv.goto(origin+'/host?room='+code);await skipIntro(tv);await tv.locator('.tv-player-list').waitFor();assert.ok(await tv.locator('.tv-player-list [data-avatar-id="27"]').count()>0);await tv.waitForFunction(()=>Array.from(document.querySelectorAll('.tv-player-list img')).every(i=>i.complete&&i.naturalWidth===768));await tv.screenshot({path:path.join(output,'avatar-bank-tv-lobby.png')});
 // Verify all twenty-eight alpha assets decode in the browser, including non-sampled choices.
 const urls=(await readFile(new URL('../src/avatar-files.ts',import.meta.url),'utf8')).match(/\/avatars\/poo\/[^"]+\.webp/g);assert.equal(urls.length,28);
 const art=await tv.evaluate(async urls=>Promise.all(urls.map(async src=>{
   const img=new Image();img.src=src;await img.decode();
   const c=document.createElement('canvas');c.width=256;c.height=256;const ctx=c.getContext('2d'),hashes=[];
   let transparent=true;
   for(let frame=0;frame<3;frame++){
     ctx.clearRect(0,0,256,256);ctx.drawImage(img,frame*256,0,256,256,0,0,256,256);
     const pixels=ctx.getImageData(0,0,256,256).data;
     transparent&&=[3,255*4+3,(255*256)*4+3,(256*256-1)*4+3].every(i=>pixels[i]===0);
     let hash=2166136261;for(const v of pixels)hash=Math.imul(hash^v,16777619);hashes.push(hash);
   }
   return {dimensions:img.width===768&&img.height===256,transparent,distinct:new Set(hashes).size};
 })),urls);
 assert.ok(art.every(a=>a.dimensions&&a.transparent&&a.distinct===3),JSON.stringify(art));
 const sprite=tv.locator('.avatar-frames').first();
 assert.equal(await sprite.evaluate(el=>getComputedStyle(el).animationName),'none','Reduced motion shows a still frame');
 await tv.emulateMedia({reducedMotion:'no-preference'});
 const frames=await sprite.evaluate(el=>{
   const animation=el.getAnimations().find(a=>a.animationName==='avatar-idle');
   if(!animation)throw Error('Missing idle animation');
   animation.pause();animation.effect.updateTiming({delay:0,duration:8000});
   return [0,5200,6600].map(t=>{animation.currentTime=t;return new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;});
 });
 assert.ok(Math.abs(frames[0])<.1);assert.ok(frames[1]<-1);assert.ok(Math.abs(frames[2]-2*frames[1])<.2,'Three frames advance by exactly one square');
 await tv.evaluate(()=>{document.documentElement.dataset.motionPaused='';});
 assert.equal(await sprite.evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
 await tv.evaluate(()=>{delete document.documentElement.dataset.motionPaused;});

 await hc.close();assert.deepEqual(errors,[]);console.log('PASS: all twenty-eight IDs survive backend save/read; random unique eights stay stable through typing/language/selection/polling, saved avatar pinned, change/reload works, compact mobile form fits, TV shows same identity, and twenty-eight transparent assets decode.');
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
