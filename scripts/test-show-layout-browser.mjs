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
 const h=await host('ShowHost');
 async function roomWith(n){const code=ok(await call({action:'create',rounds:3,botCount:0,theme:'t12'},h)).code;const people=[];for(let i=0;i<n;i++)people.push(ok(await call({action:'join',code,nickname:['Lord Mort','Mortzilla','Mortini','Mortacus','Mortinator','Mortissimo','LangtSpillernavn12'][i%7]+(i>6?i:''),avatarId:i%8})));await db.query('update mortplash_private.rooms set round=1 where code=$1',[code]);await db.query('select mortplash_private.remix_mini_begin($1)',[code]);await db.query("update mortplash_private.rooms set remix_data=jsonb_set(jsonb_set(remix_data,'{mini}','\"shorts\"'),'{miniStart}',to_jsonb(floor(extract(epoch from clock_timestamp())*1000)::bigint-1000)),deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 where code=$1",[code]);const ids=(await db.query('select id from mortplash_private.players where room_code=$1 order by slot',[code])).rows;for(let i=0;i<ids.length;i++)await db.query('update mortplash_private.remix_mini_scores set points=$2,step=3 where player_id=$1',[ids[i].id,[210,160,90,180,30,120][i%6]]);return {code,people,ids};}
 const six=await roomWith(6),hc=await context({hostToken:h.hostToken,tv:true,uiLanguage:'nb'});await inspectAudio(hc);const page=await hc.newPage();await page.goto(origin+'/host?room='+six.code);await skipIntro(page);await page.locator('.race-lane').first().waitFor();
 assert.equal(await page.locator('.shared-meter,.shared-mini-scene,.mini-action,.tv-leaderboard').count(),0);
 assert.equal(await page.locator('.tv-status').isVisible(),false);
 for(const kind of ['shorts','milk','panser','hand','cat']){
  await db.query("update mortplash_private.rooms set remix_data=jsonb_set(remix_data,'{mini}',to_jsonb($2::text)),deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 where code=$1",[six.code,kind]);await refreshPage(page);await page.locator('.mini-race-show[data-minigame='+kind+']').waitFor();
  for(const [width,height]of [[1920,1080],[1280,720]]){await page.setViewportSize({width,height});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+2),kind+' viewport '+width);const centered=await page.locator('.race-show-title .round-title').evaluate(e=>{const a=e.getBoundingClientRect(),b=e.closest('.mini-race-show').getBoundingClientRect();return Math.abs(a.x+a.width/2-(b.x+b.width/2));});assert.ok(centered<2,kind+' centered');await page.screenshot({path:path.join(output,`show-${kind}-${width}.png`)});}
 }
 const clock=Number(await page.locator('.race-show-clock strong').textContent());await page.waitForTimeout(1300);assert.ok(Number(await page.locator('.race-show-clock strong').textContent())<clock);
 await db.query('update mortplash_private.remix_mini_scores set points=240,step=4 where player_id=$1',[six.ids[0].id]);await refreshPage(page);await page.locator('.race-reaction').waitFor();assert.equal(await page.locator('.race-reaction').first().textContent(),'PERFEKT!');await page.locator('.race-reaction').waitFor({state:'detached',timeout:2500});
 const pc=await context({token:six.people[0].token,code:six.code,uiLanguage:'nb'}),phone=await pc.newPage();await phone.goto(origin+'/play?room='+six.code);await skipIntro(phone);await phone.locator('.shared-mini-scene').waitFor();assert.equal(await phone.locator('.mini-race-show').count(),0);assert.ok(await phone.locator('.cat-pet-zones button').count()>0);
 const twelve=await roomWith(12);await page.goto(origin+'/host?room='+twelve.code);await skipIntro(page);await page.locator('.race-lanes-dense').waitFor();for(const [width,height]of [[1920,1080],[1280,720]]){await page.setViewportSize({width,height});assert.equal(await page.locator('.race-lane').count(),12);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+2),'12-player viewport '+width);await page.screenshot({path:path.join(output,`show-12-${width}.png`)});}
 await db.query('update mortplash_private.remix_mini_scores set points=300 where player_id=$1',[twelve.ids[0].id]);await refreshPage(page);await page.locator('.race-winner').waitFor();assert.ok((await page.locator('.race-winner').textContent()).includes('VINNER'));assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+2));await page.screenshot({path:path.join(output,'show-results-1280.png')});
 assert.deepEqual(errors,[]);console.log('PASS: five TV minigames, 6/12 players, 720p/1080p without scrolling, centered artwork, live progress/reactions/countdown, winner reveal and mobile controller preserved.');await pc.close();await hc.close();
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
