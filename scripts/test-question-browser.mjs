// Browser integration against isolated PostgreSQL. All non-local network is blocked.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createLocalDb } from './local-db.mjs';
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE || 'playwright');
const {db,call,host}=await createLocalDb({flow:true});
const prompts=JSON.parse(await readFile(new URL('../src/prompts.json',import.meta.url),'utf8'));
const promptsNb=JSON.parse(await readFile(new URL('../src/prompts-nb.json',import.meta.url),'utf8'));
const output=fileURLToPath(new URL('../qa/',import.meta.url));await mkdir(output,{recursive:true});
const webRoot=path.resolve(fileURLToPath(new URL('../dist/client/',import.meta.url)));
const server=createServer(async(req,res)=> {
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);
    let p=path.resolve(webRoot,'.'+pathname);if(p!==webRoot && !p.startsWith(webRoot+path.sep))throw new Error('Path');
    if((await stat(p)).isDirectory())p=path.join(p,'index.html');
    const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(p)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':type});res.end(await readFile(p));
  }catch {res.writeHead(404);res.end('Not found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const serverless=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE ? (await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default : null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(serverless ? await serverless.executablePath() : undefined),headless:true,args:serverless ? serverless.args.filter(arg=>arg!=='--single-process') : ['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];let intercepted=0;
function ok(r){assert.equal(r.status,200,JSON.stringify(r));return r.data;}
async function context({hostToken='',token='',code='',tv=false,width=390,uiLanguage='en'}={}) {
  const c=await browser.newContext({viewport:tv?{width:1920,height:1080}:{width,height:844},deviceScaleFactor:1});
  await c.addInitScript(({hostToken,token,code,uiLanguage})=> {
    // Init scripts also run on an initial opaque about:blank document.
    try {if(hostToken)sessionStorage.setItem('mortplash-host-session',hostToken);
    if(token)localStorage.setItem('mortplash-'+code,token);if(uiLanguage)localStorage.setItem('mortplash-ui-language',uiLanguage);} catch {}
    const observeResults=()=>{const observer=new MutationObserver(()=>{if(!window.__resultObservedAt&&document.querySelector('.winner-celebration'))window.__resultObservedAt=Date.now();});observer.observe(document.body,{childList:true,subtree:true});};
    if(document.body)observeResults();else document.addEventListener('DOMContentLoaded',observeResults,{once:true});
    const RealAudio=window.AudioContext;
    if(RealAudio)window.AudioContext=class extends RealAudio {createOscillator(){window.__tones=(window.__tones||0)+1;return super.createOscillator();}};
  },{hostToken,token,code,uiLanguage});
  await c.route('**/*',async route=> {
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin)return route.continue();
    if(url.pathname==='/functions/v1/mortplash-web') {
      intercepted++;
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
async function phase(page,name) {await page.waitForFunction(n=>document.querySelector('main')?.dataset.round===String(n),name,{timeout:15000});}
async function visible(page,text) {await page.getByText(text,{exact:true}).first().waitFor({state:'visible',timeout:15000});}

async function refreshPage(page){await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));}
async function make(humanCount,name){const h=await host(name),code=ok(await call({action:'create',rounds:3},h)).code,players=[];for(let i=0;i<humanCount;i++){const joined=ok(await call({action:'join',code,nickname:'Spiller'+i}));const p={token:joined.token};p.id=ok(await call({action:'state',code},p)).me.id;players.push(p);}return{h,code,players};}
async function writers(room){const all=await Promise.all(room.players.map(async p=>({p,s:ok(await call({action:'state',code:room.code},p))})));return all.filter(x=>x.s.me.canAnswer).map(x=>x.p);}
async function voteAll(room){const active=ok(await call({action:'state',code:room.code},room.h));for(const p of room.players){const own=ok(await call({action:'state',code:room.code},p));if(own.matchup?.canVote)ok(await call({action:'vote',code:room.code,expectedRound:own.room.round,matchupId:own.matchup.id,answerId:active.answers[0].id},p));}}
try{
 const room=await make(3,'SequentialBrowser'),lobby=ok(await call({action:'state',code:room.code},room.h));assert.equal(lobby.stats.autoBots,1);const bot=lobby.players.find(p=>p.isAutoBot);assert.ok(bot&&!/^Bot \d+$/.test(bot.nickname));
 const display=ok(await call({action:'screen_link',code:room.code},room.h)),tc=await context({tv:true,uiLanguage:'nb'}),tv=await tc.newPage();await tv.goto(`${origin}/screen?room=${room.code}#${display.screenToken}`);
 await tv.getByRole('button',{name:'Start spillet',exact:true}).waitFor();assert.equal(await tv.getByRole('button',{name:'Start spillet',exact:true}).isEnabled(),true);await tv.screenshot({path:path.join(output,'flow-tv-lobby.png')});
 const vc=await context({token:room.players[0].token,code:room.code,uiLanguage:'nb'}),vip=await vc.newPage();await vip.goto(origin+'/?room='+room.code);await vip.getByRole('button',{name:'Start spillet',exact:true}).waitFor();assert.equal(await vip.locator('.vip-label').count(),1);
 const fourth=ok(await call({action:'join',code:room.code,nickname:'Spiller3'}));const fourthPlayer={token:fourth.token};fourthPlayer.id=ok(await call({action:'state',code:room.code},fourthPlayer)).me.id;room.players.push(fourthPlayer);await refreshPage(vip);await vip.waitForFunction(()=>document.querySelectorAll('.player>.bot-label').length===0);
 await vip.getByRole('button',{name:'Start spillet',exact:true}).click();await tv.waitForFunction(()=>document.querySelector('main')?.dataset.phase==='write');
 let s=ok(await call({action:'state',code:room.code},room.h));assert.equal(s.room.questionNumber,1);assert.equal(await tv.locator('.tv-current-question .prompt-card').count(),1);assert.equal(await tv.locator('.tv-current-question h2').innerText(),s.room.questionText);
 assert.ok(await tv.locator('.tv-big-timer>strong').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))>=40);await tv.screenshot({path:path.join(output,'flow-tv-writing.png')});
 const firstColor=await tv.locator('.ambient-gradient').evaluate(el=>getComputedStyle(el).backgroundImage),activeWriters=await writers(room);assert.equal(activeWriters.length,2);
 const ac=await context({token:activeWriters[0].token,code:room.code,uiLanguage:'nb'}),author=await ac.newPage();await author.goto(origin+'/?room='+room.code);await author.getByLabel('Svaret ditt',{exact:true}).fill('En kopp rød melk.');await author.getByRole('button',{name:'Send svar',exact:true}).click();await author.getByRole('button',{name:'Kos med katten',exact:true}).waitFor();
 for(let i=0;i<4;i++){await author.getByRole('button',{name:'Kos med katten',exact:true}).click();await author.waitForTimeout(450);}
 assert.match(await author.locator('.cat-break-heading>strong').innerText(),/\+4\/20/);assert.equal(ok(await call({action:'state',code:room.code},activeWriters[0])).me.catPoints,4);await author.screenshot({path:path.join(output,'flow-cat-break.png')});
 s=ok(await call({action:'state',code:room.code},room.h));ok(await call({action:'answer',code:room.code,expectedRound:1,matchupId:s.matchup.id,answer:'Habibi i sofaen.'},activeWriters[1]));
 await refreshPage(tv);await tv.waitForFunction(()=>document.querySelector('main')?.dataset.phase==='vote');assert.equal(await tv.locator('.tv-answers .answer-option').count(),2);assert.equal(await tv.locator('.tv-answers .bot-label').count(),0);assert.equal(await tv.locator('.tv-big-timer small').innerText(),'STEM');await tv.screenshot({path:path.join(output,'flow-tv-voting.png')});
 await voteAll(room);await refreshPage(tv);await refreshPage(author);await tv.locator('.winner-celebration').waitFor();const revealAt=await tv.evaluate(()=>window.__resultObservedAt);assert.match(await tv.locator('.winner-stamp').innerText(),/SPØRSMÅL 1/);assert.equal(await tv.locator('.result-question').count(),1);assert.equal(await tv.locator('.tv-result-navigation').count(),0);await tv.screenshot({path:path.join(output,'flow-tv-question-result.png')});
 await tv.waitForFunction(()=>document.querySelector('main')?.dataset.phase==='write'&&document.querySelector('main')?.dataset.question==='2',null,{timeout:18000});assert.ok(Date.now()-revealAt>=10000,'The question winner stays visible for ten seconds before automatic advance');
 assert.notEqual(await tv.locator('.ambient-gradient').evaluate(el=>getComputedStyle(el).backgroundImage),firstColor);assert.equal(await tv.locator('.tv-current-question .prompt-card').count(),1);await tv.screenshot({path:path.join(output,'flow-tv-question-two.png')});
 await author.waitForFunction(()=>document.querySelector('main')?.dataset.question==='2');assert.equal(await author.locator('.answer-form').count(),0);assert.equal(await author.getByRole('button',{name:'Kos med katten',exact:true}).count(),1,'Completed writers can pet while later duels write');
 await author.setViewportSize({width:320,height:640});assert.equal(await author.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 // An independent room starts from the TV without a host login on that device.
 const tvRoom=await make(3,'TvStartBrowser'),link=ok(await call({action:'screen_link',code:tvRoom.code},tvRoom.h));const sc=await context({tv:true,uiLanguage:'nb'}),screen=await sc.newPage();await screen.goto(`${origin}/screen?room=${tvRoom.code}#${link.screenToken}`);await screen.getByRole('button',{name:'Start spillet',exact:true}).click();await screen.waitForFunction(()=>document.querySelector('main')?.dataset.phase==='write');assert.equal(ok(await call({action:'state',code:tvRoom.code},tvRoom.h)).room.round,1);
 const stress=await make(12,'TvTimer12'),stressLink=ok(await call({action:'screen_link',code:stress.code},stress.h));ok(await call({action:'start',code:stress.code,expectedRound:0},stress.players[0]));await screen.goto(`${origin}/screen?room=${stress.code}#${stressLink.screenToken}`);await screen.locator('.tv-big-timer').waitFor();assert.equal(await screen.locator('.score-row').count(),12);assert.ok(await screen.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+5),'Twelve scores and the large timer fit in the TV viewport');await screen.screenshot({path:path.join(output,'flow-tv-twelve.png')});
 await ac.close();await vc.close();await tc.close();await sc.close();assert.deepEqual(errors,[]);
 console.log(`PASS: VIP start without host login, TV-only start, automatic odd bot and removal for a human, one question, active-duel forms, anonymous outsider voting, ten-second automatic advance, new question colors, server-awarded cat points and 320px controls, and large 1080p TV timer with twelve scores. ${intercepted} local API requests; live services untouched.`);
}catch(error){console.error(error.message);for(const c of browser.contexts())for(const p of c.pages())if(!p.isClosed())console.error((await p.locator('body').innerText().catch(()=>'' )).slice(0,650));throw error;}
finally{await browser.close();await db.close();await new Promise(resolve=>server.close(resolve));}
