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
 const intro=await context({uiLanguage:'nb'}),ip=await intro.newPage();await inspectAudio(intro);
 for(const [width,height]of [[390,844],[844,390],[1920,1080]]){
  await ip.setViewportSize({width,height});await ip.goto(origin+'/play');await ip.locator('.royal-studio svg').waitFor();
  const geometry=await ip.evaluate(()=>{const a=document.querySelector('.royal-studio svg').getBoundingClientRect(),b=document.querySelector('.royal-left').getBoundingClientRect(),c=document.querySelector('.royal-right').getBoundingClientRect(),d=document.querySelector('.royal-reveal').getBoundingClientRect();return{logoX:a.x+a.width/2,logoY:a.y+a.height/2,seamLeft:b.right,seamRight:c.left,revealX:d.x+d.width/2,revealY:d.y+d.height/2};});
  for(const value of [geometry.logoX,geometry.revealX,geometry.seamLeft,geometry.seamRight])assert.ok(Math.abs(value-width/2)<1,JSON.stringify(geometry));assert.ok(Math.abs(geometry.logoY-height/2)<1);assert.ok(Math.abs(geometry.revealY-height/2)<1);
  await ip.screenshot({path:path.join(output,`centered-intro-${width}.png`)});
 }
 await intro.close();
 const h=await host('ViewportLogoHost'),code=ok(await call({action:'create',rounds:3,botCount:0},h)).code,players=[];for(let i=0;i<4;i++)players.push(ok(await call({action:'join',code,nickname:'Player'+i,avatarId:i})));
 const hc=await context({hostToken:h.hostToken,tv:true,uiLanguage:'nb'});await inspectAudio(hc);const hostPage=await hc.newPage();await hostPage.goto(origin+'/host?room='+code);await skipIntro(hostPage);await hostPage.locator('.tv-player-list').waitFor();for(const [width,height]of [[1920,1080],[390,844]]){await hostPage.setViewportSize({width,height});const center=await hostPage.locator('.tv-topbar>.image-logo').evaluate(e=>{const b=e.getBoundingClientRect();return b.x+b.width/2;});assert.ok(Math.abs(center-width/2)<1);await hostPage.screenshot({path:path.join(output,`centered-lobby-${width}.png`)});}
 const pc=await context({token:players[0].token,code,uiLanguage:'nb'});
 await pc.addInitScript(()=>{const v=new EventTarget();Object.assign(v,{width:390,height:640,offsetTop:0,offsetLeft:0,scale:1});window.__testViewport=v;Object.defineProperty(window,'visualViewport',{configurable:true,value:v});});
 const phone=await pc.newPage();await phone.goto(origin+'/play?room='+code);await skipIntro(phone);await phone.locator('html[data-round-viewport]').waitFor();assert.ok(await phone.locator('.topbar').isVisible());const center=await phone.locator('.topbar>.image-logo').evaluate(e=>{const b=e.getBoundingClientRect();return b.x+b.width/2;});assert.ok(Math.abs(center-195)<1);
 ok(await call({action:'start',code},h));await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[code]);ok(await call({action:'state',code},h));await refreshPage(phone);await phone.locator('.party-writing textarea').first().waitFor();
 for(const round of [1,3]){
  if(round===3){await db.query('select mortplash_private.remix_begin($1,3)',[code]);await refreshPage(phone);await phone.waitForFunction(()=>document.querySelectorAll('.party-writing textarea').length===3);}
  for(const v of [{width:390,height:640,top:0,layoutHeight:844},{width:390,height:730,top:0,layoutHeight:844},{width:390,height:320,top:210,layoutHeight:844},{width:320,height:460,top:44,layoutHeight:568},{width:844,height:230,top:80,layoutHeight:390}]){
   await phone.setViewportSize({width:v.width,height:v.layoutHeight});await phone.evaluate(v=>{Object.assign(window.__testViewport,{width:v.width,height:v.height,offsetTop:v.top});window.__testViewport.dispatchEvent(new Event('resize'));window.__testViewport.dispatchEvent(new Event('scroll'));},v);await phone.locator('.party-writing textarea').first().fill('Et lesbart svar');
   await phone.waitForFunction(v=>{const b=document.querySelector('.party-writing .button').getBoundingClientRect();return b.bottom<=v.top+v.height+1&&b.top>=v.top;},v);
   const app=await phone.locator('.mort-app').boundingBox();assert.ok(Math.abs(app.y-v.top)<1&&Math.abs(app.height-v.height)<1,JSON.stringify({app,v}));const fields=await phone.locator('.party-writing textarea').all();for(const field of fields){const b=await field.boundingBox();assert.ok(b.y>=v.top&&b.y+b.height<=v.top+v.height+1);}
   await phone.mouse.wheel(0,600);assert.equal(await phone.evaluate(()=>window.scrollY),0);assert.ok(await phone.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));await phone.screenshot({path:path.join(output,`viewport-round-${round}-${v.width}-${v.height}-${v.top}.png`)});
  }
 }
 await phone.goto(origin);assert.equal(await phone.locator('html[data-round-viewport]').count(),0);assert.deepEqual(errors,[]);await pc.close();await hc.close();console.log('PASS: intro curtain seam and logo centres, desktop/mobile lobby centres, lobby viewport lock, simulated browser toolbar and keyboard offsets, portrait/landscape, three finale fields, no document scroll and normal menu restored.');
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
