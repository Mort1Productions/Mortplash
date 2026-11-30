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
 const h=await host('EntryHost'),code=ok(await call({action:'create',rounds:3,botCount:0},h)).code;
 for(const uiLanguage of ['nb','en']){
 const c=await context({uiLanguage}),p=await c.newPage();await p.goto(origin+'/play');await skipIntro(p);
 for(const [width,height] of [[390,660],[320,460],[375,550],[480,700],[844,390]]){
 await p.setViewportSize({width,height});
 const g=await p.evaluate(()=>{const rect=s=>{const b=document.querySelector(s).getBoundingClientRect();return{x:b.x,y:b.y,width:b.width,height:b.height,bottom:b.bottom}};return{logo:rect('.topbar>.image-logo'),button:rect('.join-card>.button'),code:rect('#room-code'),name:rect('#player-nickname'),avatars:rect('.avatar-fieldset'),scroll:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight};});
 assert.ok(Math.abs(g.logo.x+g.logo.width/2-width/2)<1,JSON.stringify(g));assert.equal(g.logo.width,205);assert.ok(g.code.y<g.name.y&&g.name.y<g.avatars.y);assert.ok(g.scroll<=width);
 if(height>=460)assert.ok(g.button.bottom<=height&&g.scrollHeight<=height,JSON.stringify({width,height,g}));
 assert.equal(await p.getByRole('radio').count(),8);await p.screenshot({path:path.join(output,`entry-${uiLanguage}-${width}.png`)});
 }
 await p.setViewportSize({width:390,height:660});await p.getByRole('button',{name:uiLanguage==='nb'?'Bli med':'Join game',exact:true}).isDisabled().then(v=>assert.ok(v));
 await p.locator('#room-code').fill(code.toLowerCase());assert.equal(await p.locator('#room-code').inputValue(),code);await p.locator('#player-nickname').fill('Entry'+uiLanguage);const picked=Number(await p.getByRole('radio').nth(6).getAttribute('value'));await p.getByRole('radio').nth(6).check();
 await p.locator('.entry-menu summary').click();await p.getByLabel('Språk / Language').selectOption(uiLanguage==='nb'?'en':'nb');assert.ok(await p.locator('.entry-menu .release-version').isVisible());await p.locator('.entry-menu summary').click();
 await p.locator('.join-card>.button').click();await p.locator('.my-avatar-card').waitFor();assert.equal(await p.locator('.my-avatar-card [data-avatar-id="'+picked+'"]').count(),1);await c.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS: entry centered 205px logo, room/name/avatar order, 8 avatars, visible join at 320x460/375x550/390x660/480x700, landscape reachability, both languages, menu, validation and real join.');
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
