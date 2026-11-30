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
let scenario=null;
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
        if(scenario&&result.data?.room)result.data={...structuredClone(scenario),me:result.data.me,isHost:result.data.isHost,serverTime:Date.now(),room:{...scenario.room,questionText:scenario.room.prompt,resultsRevealUntil:Date.now()+10000,deadline:Date.now()+35000}};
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
 const h=await host('ResultHost'),code=ok(await call({action:'create',rounds:3,botCount:0},h)).code,people=[];
 for(let i=0;i<4;i++)people.push(ok(await call({action:'join',code,nickname:'Player'+i,avatarId:i})));
 const base=ok(await call({action:'state',code},h));
 const players=Array.from({length:12},(_,i)=>({...base.players[i%4],id:'result-'+i,slot:i,nickname:i===0?'Mortalicious':'Spiller'+i,avatarId:i%8,isBot:i===0,score:200,resultGain:200}));
 const reset=()=>{scenario={...structuredClone(base),players,room:{...base.room,phase:'results',round:1,prompt:'Den mest pinlige hemmeligheten om Mordor:',resultKind:'question',questionNumber:1,questionOrdinal:1,flowMode:true,remixMode:true,resultsStartedAt:Date.now(),resultsRevealUntil:Date.now()+10000},roundWinners:[players[0]],answers:[{id:'answer-0',text:'humlepung',isOwn:false,playerId:players[0].id,nickname:players[0].nickname,avatarId:0,isBot:true,votes:2}],matchups:[]};};
 for(const route of ['host','play'])for(const uiLanguage of ['nb','en']){
 reset();const c=await context({hostToken:route==='host'?h.hostToken:'',token:people[0].token,code,uiLanguage});await inspectAudio(c);
 await c.addInitScript(()=>{const v=new EventTarget();Object.assign(v,{width:390,height:660,offsetTop:0,offsetLeft:0,scale:1});window.__testViewport=v;Object.defineProperty(window,'visualViewport',{configurable:true,value:v});});
 const p=await c.newPage();await p.goto(origin+'/'+route+'?room='+code);await skipIntro(p);await p.locator('html[data-result-viewport]').waitFor();
 for(const kind of ['normal','long','tie','partner','no-votes','round']){
 reset();
 if(kind==='long'){scenario.room.prompt='Et veldig langt spørsmål om den pinlige hemmeligheten i Mordor. '.repeat(4);scenario.answers[0].text='Et langt svar med ord og et veldig langt sammenhengendeordutenmellomrom. '.repeat(3);}
 if(kind==='tie'){scenario.roundWinners=players;scenario.answers=players.map((pl,i)=>({...scenario.answers[0],id:'answer-'+i,playerId:pl.id,nickname:pl.nickname,text:'Et delt vinnersvar '+i}));}
 if(kind==='partner'){scenario.answers[0].partnerName='Mortens venstre hånd';scenario.answers[0].secret='rød melk';}
 if(kind==='no-votes'){scenario.roundWinners=[];scenario.answers=[];}
 if(kind==='round'){scenario.room.resultKind='round';scenario.room.questionNumber=2;}
 await refreshPage(p);
 await p.waitForFunction(kind=>document.querySelector('.mort-app').dataset.resultKind===kind,scenario.room.resultKind);
 if(kind==='no-votes')await p.locator('.no-winner').waitFor();else {await p.locator('.winner-celebration').waitFor();await p.waitForFunction(n=>document.querySelectorAll('.winning-answer').length===n,kind==='tie'?12:1);}
 for(const v of [{width:390,height:660,layoutHeight:844,top:0},{width:320,height:460,layoutHeight:568,top:30},{width:844,height:300,layoutHeight:390,top:20}]){
 await p.setViewportSize({width:v.width,height:v.layoutHeight});await p.evaluate(v=>{Object.assign(window.__testViewport,{width:v.width,height:v.height,offsetTop:v.top});window.__testViewport.dispatchEvent(new Event('resize'));},v);
 await p.waitForTimeout(100);
 const selectors=['.winning-answer blockquote','.winning-answer figcaption','.winner-points','.reveal-countdown','.no-winner'];
 for(const selector of selectors)for(const el of await p.locator(selector).all()){if(!await el.isVisible())continue;const b=await el.boundingBox();assert.ok(b.y>=v.top-1&&b.y+b.height<=v.top+v.height+1&&b.x>=0&&b.x+b.width<=v.width+1,JSON.stringify({route,kind,selector,b,v}));}
 await p.mouse.wheel(0,700);assert.equal(await p.evaluate(()=>window.scrollY),0);assert.ok(await p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
 if(kind==='normal'){if(v.width===390){const box=await p.locator('.winning-answer blockquote').boundingBox();assert.ok(box.height>=24,'Normal answer remains readable');}assert.equal(await p.locator('.winner-celebration>h2').isVisible(),false);assert.ok(await p.locator('.reveal-countdown').isVisible());assert.ok(await p.locator('.winner-points').isVisible());}
 if(kind==='round')assert.ok(await p.locator('.scoreboard').isVisible());
 await p.screenshot({path:path.join(output,`result-${route}-${uiLanguage}-${kind}-${v.width}.png`)});
 }
 }
 // Switching to TV restores the usual presentation, and back to mobile locks again.
 await p.setViewportSize({width:1920,height:1080});await p.locator('html[data-result-viewport]').waitFor({state:'detached'});
 if(route==='host'){assert.ok(await p.locator('.winner-celebration>h2').isVisible());await p.screenshot({path:path.join(output,`result-tv-${uiLanguage}.png`)});}
 await p.setViewportSize({width:390,height:660});await p.locator('html[data-result-viewport]').waitFor();await p.goto(origin);assert.equal(await p.locator('html[data-result-viewport]').count(),0);await c.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS: host/player results in both languages; single, long, 12-way tie, partners, secret and no-vote results; round scoreboard retained; visible answers/points/countdown; no document scrolling across toolbar offsets and landscape; TV restored and lock cleaned on exit.');
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
