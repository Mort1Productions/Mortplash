// Browser integration against isolated PostgreSQL. All non-local network is blocked.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createLocalDb } from './local-db.mjs';
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE || 'playwright');
const {db,call,host}=await createLocalDb();
const prompts=JSON.parse(await readFile(new URL('../src/prompts.json',import.meta.url),'utf8'));
const promptsNb=JSON.parse(await readFile(new URL('../src/prompts-nb.json',import.meta.url),'utf8'));
const output=fileURLToPath(new URL('../qa/',import.meta.url));await mkdir(output,{recursive:true});
const webRoot=path.resolve(fileURLToPath(new URL('../dist/client/',import.meta.url)));
const server=createServer(async(req,res)=> {
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);
    let p=path.resolve(webRoot,'.'+pathname);if(p!==webRoot && !p.startsWith(webRoot+path.sep))throw new Error('Path');
    if((await stat(p)).isDirectory())p=path.join(p,'index.html');
    const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(p)]||'application/octet-stream';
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
try {
  const h=await host('TvLayoutQA'),code=ok(await call({action:'create',rounds:3},h)).code,players=[];
  for(let i=0;i<12;i++)players.push(ok(await call({action:'join',code,nickname:`MischiefMaker_${String(i+1).padStart(2,'0')}`,avatarId:i%10})));
  const display=ok(await call({action:'screen_link',code},h));ok(await call({action:'start',code,expectedRound:0},h));
  const text='A waffle-powered spaceship that only flies backwards, plays the banjo, and demands a tiny crown before every landing. '.repeat(2).slice(0,180);
  for(const p of players){const s=ok(await call({action:'state',code},p));ok(await call({action:'answer',code,expectedRound:1,matchupId:s.me.matchupId,answer:text},p));}
  for(;;){const s=ok(await call({action:'state',code},players[0]));if(s.room.phase!=='vote')break;for(const p of players){const ps=ok(await call({action:'state',code},p));if(ps.matchup?.id===s.matchup.id&&ps.matchup.canVote)ok(await call({action:'vote',code,expectedRound:1,matchupId:s.matchup.id,answerId:s.answers[0].id},p));}}
  const ctx=await context({tv:true}),page=await ctx.newPage();await page.goto(`${origin}/screen?room=${code}#${display.screenToken}`);await page.locator('.winning-answer').first().waitFor();
  await page.screenshot({path:path.join(output,'tv-layout-current.png')});
  const metrics=await page.evaluate(()=>{const selectors=".tv-topbar,.tv-status,.winner-celebration,.winning-answer,.winner-points,.tv-result-navigation,.tv-vote-note,.tv-leaderboard";return {height:document.documentElement.scrollHeight,viewport:innerHeight,elements:Array.from(document.querySelectorAll(selectors),el=>{const box=el.getBoundingClientRect();return {class:el.className,top:Math.round(box.top),height:Math.round(box.height),padding:getComputedStyle(el).padding};})};});
  console.log(JSON.stringify(metrics));
  assert.equal(await page.locator('.winning-answer').count(),6);assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+5),'All six full-length winners and twelve scores fit');
  console.log('PASS: TV full-length joint winners and twelve scores fit without scrolling.');
} finally {await browser.close();await db.close();await new Promise(resolve=>server.close(resolve));}
