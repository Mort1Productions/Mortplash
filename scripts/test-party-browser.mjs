// Browser integration against isolated PostgreSQL. All non-local network is blocked.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createLocalDb } from './local-db.mjs';
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE || 'playwright');
const {db,call,host}=await createLocalDb({party:true});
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
const errors=[];let intercepted=0;
function ok(r){assert.equal(r.status,200,JSON.stringify(r));return r.data;}
async function context({hostToken='',token='',code='',tv=false,width=390,uiLanguage='en'}={}) {
  const c=await browser.newContext({viewport:tv?{width:1920,height:1080}:{width,height:844},deviceScaleFactor:1});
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
async function voteAll(room){const active=ok(await call({action:'state',code:room.code},room.h));for(const p of room.players){const own=ok(await call({action:'state',code:room.code},p));if(own.matchup?.canVote&&!own.me.vote)ok(await call({action:'vote',code:room.code,expectedRound:own.room.round,matchupId:own.matchup.id,answerId:active.answers[0].id},p));}}
try{
 const pickerContext=await context({uiLanguage:'en'}),picker=await pickerContext.newPage();await picker.goto(origin);await picker.locator('.avatar-choice').last().waitFor();assert.equal(await picker.locator('.avatar-choice').count(),10);assert.equal(await picker.locator('.avatar-choice svg[data-avatar-id] image[href="/avatars/mort1-faces.png"]').count(),10);await picker.screenshot({path:path.join(output,'draft-face-picker.png')});await pickerContext.close();
 const room=await make(12,'PartyBrowser');const display=ok(await call({action:'screen_link',code:room.code},room.h));
 const tc=await context({tv:true,uiLanguage:'nb'}),tv=await tc.newPage();await tv.goto(`${origin}/screen?room=${room.code}#${display.screenToken}`);
 await tv.getByRole('button',{name:'Start spillet',exact:true}).click();await tv.waitForFunction(()=>document.querySelector('main')?.dataset.phase==='write');
 assert.equal(await tv.locator('.prompt-card').count(),0,'TV must not leak writing prompts');assert.equal(await tv.locator('.party-tv-writing').count(),1);assert.ok(await tv.locator('.tv-big-timer>strong').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))>=40);
 assert.equal(await tv.locator('.score-row').count(),12);assert.ok(await tv.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+5));await tv.waitForFunction(()=>!document.querySelector('.round-intro')||getComputedStyle(document.querySelector('.round-intro')).opacity==='0');await tv.screenshot({path:path.join(output,'party-tv-writing.png')});
 const pc=await context({token:room.players[0].token,code:room.code,uiLanguage:'nb'}),phone=await pc.newPage();await phone.goto(origin+'/?room='+room.code);
 for(let i=0;i<2;i++){await phone.getByLabel('Svaret ditt',{exact:true}).fill('Et svar fra mobilen '+i);await phone.getByRole('button',{name:'Send svar',exact:true}).click();if(i===0)await phone.waitForFunction(()=>document.querySelectorAll('.task-done').length===1);}
 await phone.locator('.mini-break').waitFor();assert.equal(ok(await call({action:'state',code:room.code},room.players[0])).me.canPet,true);
 const tested=new Set();
 for(let i=0;i<room.players.length;i++){
  const p=room.players[i];let s=ok(await call({action:'state',code:room.code},p));if(tested.has(s.me.minigame))continue;
  for(const task of s.me.tasks.filter(t=>!t.submitted))ok(await call({action:'answer',code:room.code,expectedRound:1,matchupId:task.id,lines:['Minispill snart']},p));
  // Reuse the same mobile page with a different valid player token.
  await phone.evaluate(({code,token})=>localStorage.setItem('mortplash-'+code,token),{code:room.code,token:p.token});await phone.reload();await phone.locator('.mini-break').waitFor();
  const kind=await phone.locator('.mini-break').getAttribute('data-minigame');tested.add(kind);
  await phone.locator('.mini-action').scrollIntoViewIfNeeded();
  if(['panser','hand','shorts'].includes(kind)){
    await phone.evaluate(()=>new Promise(resolve=>{const tick=()=>{const left=parseFloat(document.querySelector('.mini-meter>b')?.style.left||'-100');if(left>43&&left<57){document.querySelector('.mini-action').click();resolve();}else requestAnimationFrame(tick);};tick();}));
  }else if(kind==='milk'){const b=phone.locator('.mini-action');await b.hover();await phone.mouse.down();await phone.waitForTimeout(1400);await phone.mouse.up();}
  else{const clicks=kind==='corsa'?3:1;for(let k=0;k<clicks;k++)await phone.locator('.mini-action').click();}
  await phone.waitForFunction(()=>document.querySelector('.mini-break header>strong')?.textContent?.includes('+1'));
  assert.equal(ok(await call({action:'state',code:room.code},p)).me.catPoints,1);
  await phone.setViewportSize({width:320,height:700});assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await phone.waitForFunction(()=>!document.querySelector('.round-intro')||getComputedStyle(document.querySelector('.round-intro')).opacity==='0');await phone.screenshot({path:path.join(output,'party-mini-'+kind+'.png'),fullPage:true});await phone.setViewportSize({width:390,height:844});
 }
 assert.equal(tested.size,5);assert.ok(!tested.has('corsa'));assert.equal(await tv.getByText('Everyone writes together · Three answers in the finale',{exact:true}).count(),0);
 // Complete everyone else's two answers; writing must transition to voting.
 for(const p of room.players){const s=ok(await call({action:'state',code:room.code},p));for(const task of s.me.tasks?.filter(t=>!t.submitted)??[])ok(await call({action:'answer',code:room.code,expectedRound:1,matchupId:task.id,lines:['Resten svarer']},p));}
 await refreshPage(tv);await tv.waitForFunction(()=>document.querySelector('main')?.dataset.phase==='vote');assert.equal(await tv.locator('.tv-answers .answer-option').count(),2);await tv.screenshot({path:path.join(output,'party-tv-vote.png')});
 let s=ok(await call({action:'state',code:room.code},room.h));
 // A non-author gets a minigame immediately after voting, without reload.
 let chosen;
 for(const p of room.players){const own=ok(await call({action:'state',code:room.code},p));if(own.matchup.canVote){chosen=p;break;}}
 await phone.evaluate(({code,token})=>localStorage.setItem('mortplash-'+code,token),{code:room.code,token:chosen.token});await phone.reload();await phone.locator('.answer-option').first().click();await phone.getByRole('button',{name:'Stem',exact:true}).click();await phone.locator('.mini-break').waitFor();assert.equal(ok(await call({action:'state',code:room.code},chosen)).me.canPet,true);
 await voteAll(room);await refreshPage(tv);await tv.locator('.winner-celebration').waitFor();await tv.screenshot({path:path.join(output,'party-tv-winner.png')});
 // Advance to the final round in an independent fixture by preparing it server-side.
 await db.query("update mortplash_private.rooms set phase='results',result_kind='round',deadline=0,round=2 where code=$1",[room.code]);await call({action:'state',code:room.code},room.h);
 let final=ok(await call({action:'state',code:room.code},room.players[0]));assert.equal(final.room.finalRound,true);assert.equal(final.room.writeSeconds,120);
 await phone.evaluate(({code,token})=>localStorage.setItem('mortplash-'+code,token),{code:room.code,token:room.players[0].token});await phone.reload();await phone.locator('.party-answer-field').nth(2).waitFor();assert.equal(await phone.locator('.party-answer-field').count(),3);
 for(let i=0;i<3;i++)await phone.getByLabel('Svar '+(i+1),{exact:true}).fill('Finalesvar nummer '+(i+1));await phone.getByRole('button',{name:'Send alle tre',exact:true}).click();await phone.locator('.mini-break').waitFor();
 for(const p of room.players.slice(1)){const own=ok(await call({action:'state',code:room.code},p)),task=own.me.tasks[0];ok(await call({action:'answer',code:room.code,expectedRound:3,matchupId:task.id,lines:['En lang setning som skal fungere på TV med tolv spillere.','En annen lang setning som må få plass inne på svarkortet','En tredje lang setning som vises i svarpakken på TV.']},p));}
 await tv.reload();await tv.locator('.tv-answers .triple-answer').first().waitFor();assert.equal(await tv.locator('.tv-answers .triple-answer').count(),2);assert.equal(await tv.locator('.tv-answers .triple-answer li').count(),6);assert.ok(await tv.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+5),'Finale fits TV');await tv.screenshot({path:path.join(output,'party-tv-finale.png')});
 await phone.emulateMedia({reducedMotion:'reduce'});await phone.reload();assert.equal(await phone.locator('.triple-answer li').first().evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.deepEqual(errors,[]);await pc.close();await tc.close();console.log(`PASS: real phone submissions, five interactive minigames/server bonuses, 320px fit, private TV writing, TV start/timer/12 scores, post-vote minigame, winner effects, three-field finale, two triple-answer cards, 1080p fit and reduced motion. ${intercepted} local API calls.`);
}catch(error){console.error(error.message);for(const c of browser.contexts())for(const p of c.pages())if(!p.isClosed())console.error((await p.locator('body').innerText().catch(()=>'' )).slice(0,650));process.exitCode=1;}
finally{await browser.close();await db.close();await new Promise(resolve=>server.close(resolve));}
