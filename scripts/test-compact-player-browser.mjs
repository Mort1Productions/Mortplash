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

try {
 const h=await host('CompactPhone'),code=ok(await call({action:'create',rounds:3},h)).code,players=[];
 for(let i=0;i<4;i++)players.push(ok(await call({action:'join',code,nickname:'Player'+i,avatarId:i})));
 ok(await call({action:'start',code},h));await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[code]);ok(await call({action:'state',code},h));
 const c=await context({token:players[0].token,code,uiLanguage:'nb'}),page=await c.newPage();await page.goto(origin+'/?room='+code);await page.locator('.royal-skip').click();await page.locator('.party-writing textarea').first().waitFor();
 for(const round of [1,3]){
  if(round===3){await db.query('select mortplash_private.remix_begin($1,3)',[code]);await page.reload();await page.locator('.royal-skip').click();await page.locator('.party-writing textarea').first().waitFor();}
  for(const size of [{width:390,height:844},{width:320,height:568},{width:390,height:330},{width:844,height:390}]){
   await page.setViewportSize(size);await page.locator('.party-writing textarea').first().fill('A readable answer');
   await page.waitForFunction(()=>{const e=document.querySelector('.party-writing .button');return e&&e.getBoundingClientRect().bottom<=visualViewport.height+1;});
   assert.equal(await page.locator('.round-brand-intro').count(),0,'Round introduction belongs on TV, not over the phone form');
   const field=await page.locator('.party-writing textarea').first().boundingBox(),submit=await page.locator('.party-writing .button').boundingBox(),timer=await page.locator('.mobile-countdown').boundingBox();
   assert.ok(field.y>=0&&submit.y+submit.height<=size.height+1);assert.ok(timer.width<=38&&timer.height<=38);
   await page.mouse.wheel(0,600);assert.equal(await page.evaluate(()=>window.scrollY),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
   assert.equal(await page.locator('.topbar').isVisible(),false);assert.equal(await page.locator('.player-tools .game-tools').isVisible(),false);
   await page.screenshot({path:path.join(output,`compact-round-${round}-${size.width}-${size.height}.png`)});
  }
 }
 assert.equal(await page.locator('.player-tools,[data-music-toggle],[data-sound-toggle]').count(),0);
 assert.deepEqual(errors,[]);await c.close();console.log('PASS: 38px clock; prompt, writable fields and submit fit at 320/390px, landscape and keyboard-sized heights, including triple finale; no document scroll; player audio controls remain absent.');
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
