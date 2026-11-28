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
async function phase(page,name) {await page.waitForFunction(n=>document.querySelector('main')?.dataset.round===String(n),name,{timeout:15000});}
async function visible(page,text) {await page.getByText(text,{exact:true}).first().waitFor({state:'visible',timeout:15000});}

async function refreshPage(page){await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));}
async function make(humanCount,name){const h=await host(name),code=ok(await call({action:'create',rounds:3},h)).code,players=[];for(let i=0;i<humanCount;i++){const joined=ok(await call({action:'join',code,nickname:'Spiller'+i}));const p={token:joined.token};p.id=ok(await call({action:'state',code},p)).me.id;players.push(p);}return{h,code,players};}
async function writers(room){const all=await Promise.all(room.players.map(async p=>({p,s:ok(await call({action:'state',code:room.code},p))})));return all.filter(x=>x.s.me.canAnswer).map(x=>x.p);}
async function voteAll(room){const active=ok(await call({action:'state',code:room.code},room.h));for(const p of room.players){const own=ok(await call({action:'state',code:room.code},p));if(own.matchup?.canVote&&!own.me.vote)ok(await call({action:'vote',code:room.code,expectedRound:own.room.round,matchupId:own.matchup.id,answerId:active.answers[0].id},p));}}
try{
 const h=await host('BuilderBrowser'),code=ok(await call({action:'create',botCount:4},h)).code;
 const c=await context({uiLanguage:'nb'}),page=await c.newPage();await page.goto(origin);await page.locator('.figure-builder').waitFor();
 await page.getByLabel('Romkode',{exact:true}).fill(code);await page.locator('.nickname-input').first().fill('BuilderTester');
 await page.getByRole('button',{name:'Svarte briller, hvite glass',exact:true}).click();
 await page.getByRole('tab',{name:'Munn',exact:true}).click();await page.getByRole('button',{name:'Svart bart og hakeskjegg',exact:true}).click();
 await page.getByRole('tab',{name:'Hår',exact:true}).click();await page.getByRole('button',{name:'Langt',exact:true}).click();await page.getByRole('button',{name:'Hudtone 6',exact:true}).click();
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.locator('.figure-builder').screenshot({path:path.join(output,`figure-builder-${width}.png`)});}
 await page.getByRole('button',{name:'Bli med',exact:true}).click();await page.locator('.my-avatar-card').waitFor();
 const state=ok(await call({action:'state',code},h));const player=state.players.find(p=>p.nickname==='BuilderTester');assert.equal(player.avatarId,21392);
 assert.equal(await page.locator('.my-avatar-card [data-avatar-id="21392"]').count(),1);
 assert.equal(await page.evaluate(()=>localStorage.getItem('mortplash-avatar')),'21392');
 await page.getByRole('button',{name:'Bytt',exact:true}).click();await page.getByRole('tab',{name:'Munn',exact:true}).click();await page.getByRole('button',{name:'Brun bart',exact:true}).click();await page.getByRole('button',{name:'Lagre figur',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.avatar-editor'));
 const changed=ok(await call({action:'state',code},h)).players.find(p=>p.id===player.id);assert.equal(changed.avatarId,21328);
 await page.reload();await page.locator('.my-avatar-card [data-avatar-id="21328"]').waitFor();
 const st=ok(await call({action:'screen_link',code},h));const tvc=await context({tv:true}),tv=await tvc.newPage();await tv.goto(origin+'/screen?room='+code+'#'+st.screenToken);await tv.locator('[data-avatar-id="21328"]').first().waitFor();await tv.screenshot({path:path.join(output,'figure-tv.png')});
 const art=await page.locator('.my-avatar-card .figure-art').first();assert.equal(await art.locator('.figure-rig>[data-figure-layer]').count(),5);
 await page.emulateMedia({reducedMotion:'no-preference'});assert.equal(await art.locator('.figure-rig').evaluate(e=>getComputedStyle(e).animationName),'figure-sway');await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await art.locator('.figure-rig').evaluate(e=>getComputedStyle(e).animationName),'none');
 const assets=await page.evaluate(async()=>{const paths=['head','eyes','nose','mouth','hair'].flatMap(k=>Array.from({length:8},(_,i)=>'/avatars/parts-v2/'+k+'-'+i+'.webp'));return Promise.all(paths.map(src=>new Promise(resolve=>{const i=new Image();i.onload=()=>resolve(i.naturalWidth>0);i.onerror=()=>resolve(false);i.src=src;})));});assert.ok(assets.every(Boolean));
 assert.deepEqual(errors,[]);console.log('PASS: mobile 320/390 and desktop 1280 editor, selection, join, persistence, lobby edits and shared TV figure.');await c.close();await tvc.close();
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
