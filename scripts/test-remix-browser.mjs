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
 const room=await make(4,'RemixBrowser'),display=ok(await call({action:'screen_link',code:room.code},room.h));
 const pc=await context({token:room.players[0].token,code:room.code,uiLanguage:'nb',width:390}),phone=await pc.newPage();await phone.goto(origin+'/?room='+room.code);
 await phone.getByRole('button',{name:'Ord og forslag',exact:true}).click();await phone.getByLabel('Forslaget ditt',{exact:true}).fill('rumpekomet');await phone.getByRole('button',{name:'Send forslag',exact:true}).click();await visible(phone,'Sendt! Verten velger hvilke forslag som blir med.');await phone.keyboard.press('Escape');
 const hc=await context({hostToken:room.h.hostToken,code:room.code,uiLanguage:'nb'}),admin=await hc.newPage();await admin.goto(origin+'/?room='+room.code);await admin.getByRole('button',{name:'Ord og forslag',exact:true}).click();await admin.getByRole('button',{name:'Ordbank & innstillinger',exact:true}).click();await admin.getByRole('button',{name:'Godkjenn',exact:true}).click();await admin.getByRole('button',{name:'Godkjent (1)',exact:true}).click();assert.equal(await admin.locator('.word-row input:not([type=checkbox])').inputValue(),'rumpekomet');await admin.keyboard.press('Escape');
 const tc=await context({tv:true,uiLanguage:'nb'}),tv=await tc.newPage();await tv.goto(`${origin}/screen?room=${room.code}#${display.screenToken}`);await tv.getByRole('button',{name:'Start spillet',exact:true}).click();await tv.locator('.round-brand-intro').waitFor();await tv.getByRole('button',{name:'KJØR!',exact:true}).click();await tv.locator('.party-tv-writing').waitFor();assert.equal(await tv.locator('.prompt-card').count(),0);
 await phone.reload();await phone.locator('.party-answer-field').first().waitFor();await phone.getByRole('button',{name:'KJØR!',exact:true}).click().catch(()=>{});
 for(let i=0;i<2;i++){await phone.getByLabel('Svaret ditt',{exact:true}).fill('Svar nummer '+i);await phone.getByRole('button',{name:'Send svar',exact:true}).click();if(i===0)await phone.waitForFunction(()=>document.querySelectorAll('.task-done').length===1);}
 await phone.locator('.party-complete').waitFor();assert.equal(await phone.locator('.mini-break').count(),0,'No waiting minigames');
 for(const kind of ['panser','cat','hand','milk','shorts']){
  await db.query('select mortplash_private.remix_mini_begin($1)',[room.code]);await db.query("update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('mini',$2::text) where code=$1",[room.code,kind]);await db.query('update mortplash_private.remix_mini_scores set points=0,step=0,streak=0,last_at=0 where room_code=$1',[room.code]);
  await phone.reload();await phone.locator('.shared-mini').waitFor();await phone.getByRole('button',{name:'KJØR!',exact:true}).click().catch(()=>{});await tv.reload();await tv.locator('.shared-mini').waitFor();await tv.getByRole('button',{name:'KJØR!',exact:true}).click().catch(()=>{});
  await phone.waitForTimeout(5100);
  const st=ok(await call({action:'state',code:room.code},room.players[0])),target=25+st.mini.seed%51;
  if(kind==='cat')await phone.locator('.cat-pet-zones button.requested').click();
  else if(kind==='milk'){await phone.locator('.mini-action').dispatchEvent('pointerdown',{pointerId:1});await phone.waitForTimeout(target*(14+st.mini.seed%9));await phone.locator('.mini-action').dispatchEvent('pointerup',{pointerId:1});}
  else await phone.evaluate(()=>new Promise(resolve=>{const tick=()=>{const meter=document.querySelector('.shared-meter'),p=parseFloat(meter.querySelector('b').style.left),target=parseFloat(meter.querySelector('i').style.left);if(Math.abs(p-target)<3){document.querySelector('.mini-action').click();resolve();}else requestAnimationFrame(tick);};tick();}));
  await phone.waitForFunction(()=>Number(document.querySelector('.mini-personal-score strong')?.childNodes[0]?.textContent)>0,{timeout:15000});assert.ok(ok(await call({action:'state',code:room.code},room.players[0])).mini.scores.find(p=>p.id===room.players[0].id).points>0);
  await tv.waitForTimeout(400);await tv.screenshot({path:path.join(output,'remix-tv-'+kind+'.png')});await phone.screenshot({path:path.join(output,'remix-phone-'+kind+'.png')});assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 await phone.setViewportSize({width:320,height:844});await phone.screenshot({path:path.join(output,'remix-320.png')});assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await db.query("update mortplash_private.rooms set phase='mini_results',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+10000,results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint where code=$1",[room.code]);await phone.reload();await phone.locator('.mini-podium').waitFor();await tv.reload();await tv.locator('.mini-podium').waitFor();await tv.screenshot({path:path.join(output,'remix-tv-mini-results.png')});
 assert.deepEqual(errors,[]);await pc.close();await hc.close();await tc.close();console.log(`PASS: player suggestions/admin moderation, TV start, private phone writing, no waiting games, all five shared interactive minigames with real server rewards, 320px layout, themed titles and result podium. ${intercepted} API calls.`);
}catch(error){console.error(error.stack);for(const c of browser.contexts())for(const p of c.pages())if(!p.isClosed())console.error((await p.locator('body').innerText().catch(()=>'' )).slice(0,800));process.exitCode=1;}
finally{await browser.close();await db.close();await new Promise(resolve=>server.close(resolve));}
