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
 const h=await host('UnifiedHost'),code=ok(await call({action:'create',rounds:3},h)).code,players=[];
 for(let i=0;i<4;i++)players.push(ok(await call({action:'join',code,nickname:'QuietPlayer'+i,avatarId:i})));
 const hc=await context({hostToken:h.hostToken,tv:true,uiLanguage:'nb'});await inspectAudio(hc);const hostPage=await hc.newPage();await hostPage.goto(origin+'/host');await skipIntro(hostPage);await hostPage.locator('.tv-player-list').waitFor();assert.equal(new URL(hostPage.url()).pathname,'/host');assert.equal(await hostPage.locator('.host-lights span').count(),2);
 await hostPage.getByLabel('Host-meny',{exact:true}).click();await hostPage.getByRole('button',{name:'Administrasjon',exact:true}).click();await hostPage.locator('dialog[open].word-dialog .admin-tabs').waitFor();assert.equal(await hostPage.locator('dialog[open] .lobby-settings').count(),0);await hostPage.locator('.admin-tabs').getByRole('button',{name:'Rom',exact:true}).click();await hostPage.locator('.admin-room').first().waitFor();assert.equal(new URL(hostPage.url()).pathname,'/host');await hostPage.getByRole('button',{name:'Lukk administrasjon',exact:true}).click();await hostPage.locator('.host-admin-dialog').waitFor({state:'detached'});
 await hostPage.screenshot({path:path.join(output,'unified-host-lobby.png')});
 await hostPage.emulateMedia({reducedMotion:'no-preference'});
 const frames=await hostPage.evaluate(()=>new Promise(resolve=>{const samples=[];let previous=performance.now(),start=previous;const tick=now=>{samples.push(now-previous);previous=now;if(now-start>=1000)resolve(samples.sort((a,b)=>a-b));else requestAnimationFrame(tick);};requestAnimationFrame(tick);}));console.log('Host lights frame sample (ms):',JSON.stringify({median:frames[Math.floor(frames.length/2)],p95:frames[Math.floor(frames.length*.95)],frames:frames.length}));await hostPage.emulateMedia({reducedMotion:'reduce'});

 const pc=await context({hostToken:h.hostToken,token:players[0].token,code,uiLanguage:'nb'});await inspectAudio(pc);const phone=await pc.newPage();await phone.goto(origin+'/play?room='+code);await skipIntro(phone);await phone.locator('.my-avatar-card').waitFor();assert.equal(await phone.locator('[data-music-toggle],[data-sound-toggle],.host-controls,.host-lights').count(),0);assert.equal(await phone.getByRole('button',{name:'Start spillet',exact:true}).count(),0);assert.equal(await phone.evaluate(()=>window.__audioCreates),0);assert.equal(ok(await call({action:'state',code},{token:players[0].token})).isHost,false);
 await hostPage.getByRole('button',{name:'Start spillet',exact:true}).click();await refreshPage(hostPage);await hostPage.locator('.game-start-screen').waitFor();await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[code]);ok(await call({action:'state',code},h));await refreshPage(hostPage);await refreshPage(phone);await phone.locator('.party-writing textarea').first().waitFor();await hostPage.locator('main[data-phase=write]').waitFor();
 assert.equal(await phone.evaluate(()=>window.__audioCreates),0);assert.equal(await phone.evaluate(()=>window.__audioPlays),0);assert.equal(await phone.locator('.host-lights').count(),0);assert.equal(await hostPage.locator('.tv-leaderboard').count(),0);assert.equal(await hostPage.locator('.tv-big-timer').isVisible(),true);
 const lights=await hostPage.locator('.host-lights span').evaluateAll(es=>es.map(e=>({state:getComputedStyle(e).animationPlayState,name:getComputedStyle(e).animationName,filter:getComputedStyle(e).filter})));assert.ok(lights.every(l=>(l.state==='paused'||l.name==='none')&&l.filter==='none'));
 const requests=[];phone.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname.endsWith('mortplash-web'))requests.push(r.headers()['x-mortplash-host']);});await phone.locator('.party-writing textarea').first().fill('Et morsomt svar');await phone.getByRole('button',{name:'Send svar',exact:true}).click();assert.ok(requests.every(x=>!x),'Player requests never send the saved host credential');
 // Finish the other writing tasks through the isolated fixture.
 for(const p of players){let state=ok(await call({action:'state',code},{token:p.token}));for(const task of state.me.tasks??[])if(!task.submitted)ok(await call({action:'answer',code,expectedRound:1,matchupId:task.id,lines:['En stille vits']},{token:p.token}));}
 await refreshPage(hostPage);await hostPage.locator('main[data-phase=vote]').waitFor();assert.equal(await hostPage.locator('.tv-leaderboard').count(),0);await hostPage.screenshot({path:path.join(output,'unified-host-vote.png')});await hostPage.reload();await skipIntro(hostPage);await hostPage.locator('.tv-answers').waitFor();assert.equal(new URL(hostPage.url()).pathname,'/host');
 const link=ok(await call({action:'screen_link',code},h));const legacy=await context({tv:true,uiLanguage:'nb'}),lp=await legacy.newPage();await lp.goto(origin+'/screen?room='+code+'#'+link.screenToken);await skipIntro(lp);await lp.locator('.tv-answers').waitFor();assert.equal(new URL(lp.url()).pathname,'/host');assert.equal(await lp.getByRole('button',{name:'Administrasjon',exact:true}).count(),0);
 const menu=await context(),mp=await menu.newPage();await inspectAudio(menu);await mp.goto(origin);await mp.locator('.main-menu-cards').waitFor();assert.equal(await mp.locator('.main-menu-card').count(),2);assert.equal(await mp.locator('[data-music-toggle],[data-sound-toggle]').count(),0);assert.equal(await mp.evaluate(()=>window.__audioCreates),0);
 const gh=await host('RestrictedBrowserHost');await db.query('update mortplash_private.web_hosts set can_manage_words=false where username=$1',['RestrictedBrowserHost']);
 const gc=await context({hostToken:gh.hostToken,uiLanguage:'nb'}),gp=await gc.newPage();await gp.goto(origin+'/host?view=admin');await skipIntro(gp);await gp.locator('.admin-tabs').waitFor();assert.equal(await gp.locator('.admin-tabs').getByRole('button',{name:'Innhold',exact:true}).count(),0);assert.equal(await gp.locator('.word-hub-toggle').count(),0);
 const gr=ok(await call({action:'create',rounds:3,botCount:4},gh));await gp.goto(origin+'/host?room='+gr.code);await skipIntro(gp);await gp.locator('.tv-join-ticket').waitFor();assert.equal(await gp.locator('.word-hub-toggle').count(),0);await gp.getByLabel('Host-meny',{exact:true}).click();assert.equal(await gp.getByRole('button',{name:'Administrasjon',exact:true}).isVisible(),true);await gc.close();
 assert.deepEqual(errors,[]);console.log('PASS: unified host display/admin dialog/start/reload; player isolation despite saved admin session; zero player media and audio requests; focused voting without leaderboard; two light layers paused while writing/voting; reduced motion; legacy screen links and two-card menu.');for(const c of [hc,pc,legacy,menu])await c.close();
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
