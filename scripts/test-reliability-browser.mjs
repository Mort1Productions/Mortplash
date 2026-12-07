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
async function refreshPage(p){await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));}
try{
 const h=await host('ScheduledBots'),code=ok(await call({action:'create',botCount:4},h)).code;
 const hc=await context({hostToken:h.hostToken,tv:true,uiLanguage:'nb'});
 // A healthy silent channel: the old 30-second watchdog would miss these limits.
 await hc.route('**/assets/dist-*.js',route=>route.fulfill({contentType:'text/javascript',body:`export function createClient(){return {channel(){const c={on(){return c},subscribe(fn){setTimeout(()=>fn('SUBSCRIBED'),0);return c}};return c},removeChannel(){return Promise.resolve()}}}`}));
 const page=await hc.newPage();await page.goto(origin+'/host?room='+code);await skipIntro(page);await page.locator('.tv-player-list').waitFor();
 await page.getByRole('button',{name:'Start spillet',exact:true}).click();await page.locator('.host-start-stop').waitFor();
 const box=await page.locator('.host-start-stop').boundingBox();assert.ok(await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('.host-start-stop'),{x:box.x+box.width/2,y:box.y+box.height/2}),'Owner stop is clickable above the opening');
 const display={screenToken:await page.evaluate(code=>sessionStorage.getItem('mortplash-tv-'+code),code)},shared=await context({tv:true}),sp=await shared.newPage();await sp.goto(origin+'/host?room='+code+'#'+display.screenToken);await skipIntro(sp);assert.equal(await sp.locator('.host-start-stop').count(),0,'Read-only TV cannot stop');await shared.close();
 await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[code]);ok(await call({action:'state',code},h));await page.reload();await skipIntro(page);await page.locator('main[data-phase=write]').waitFor();
 let at=Date.now();await page.locator('main[data-phase=vote]').waitFor({timeout:10000});const writing=Date.now()-at;
 at=Date.now();await page.locator('main[data-phase=results]').waitFor({timeout:8000});const voting=Date.now()-at;
 // Cancel while results are still locked, through the actual room-list control.
 const roomList=await hc.newPage();await roomList.goto(origin+'/host?view=admin');await skipIntro(roomList);roomList.once('dialog',d=>d.accept());await roomList.getByRole('button',{name:'Avslutt spill '+code,exact:true}).click();await roomList.getByRole('button',{name:'Avslutt spill '+code,exact:true}).waitFor({state:'detached'});assert.equal(ok(await call({action:'state',code},h)).room.aborted,true);
 // A second room is stopped using the emergency control in the actual opening.
 const next=ok(await call({action:'create',botCount:4},h)).code;await page.goto(origin+'/host?room='+next);await skipIntro(page);await page.locator('.tv-player-list').waitFor();await page.getByRole('button',{name:'Start spillet',exact:true}).click();page.once('dialog',d=>d.accept());await page.locator('.host-start-stop').click();await page.locator('main[data-phase=finished]').waitFor({timeout:5000});assert.equal(await page.locator('.game-start-screen,.theme-spin').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS: healthy silent Realtime, real-time bot writing/voting without deadline acceleration during those phases, room-list cancellation during locked results, owner opening stop above overlay, shared TV denial and immediate stopped screen.',JSON.stringify({writingMs:writing,votingMs:voting}));await hc.close();
}catch(e){console.error(e.stack,errors);for(const c of browser.contexts())for(const p of c.pages())console.error('PAGE',await p.locator('main').getAttribute('data-phase'),(await p.locator('body').innerText()).slice(0,400));process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
