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

try{
 const h=await host('MemeQA'),code=ok(await call({action:'create',botCount:4},h)).code;
 const c=await context({uiLanguage:'nb'});await c.addInitScript(()=>{try{if(localStorage.getItem('mortplash-avatar')===null)localStorage.setItem('mortplash-avatar','32777');}catch{}});
 const page=await c.newPage();await page.goto(origin+'/play');await page.locator('.avatar-grid').waitFor();
 assert.equal(await page.locator('.figure-builder,.figure-art').count(),0);
 assert.equal(await page.getByRole('radio').count(),8);
 assert.equal(await page.getByRole('radio',{name:'Sjokkert',exact:true}).isChecked(),true);
 assert.equal(await page.evaluate(()=>localStorage.getItem('mortplash-avatar')),'1');
 const faces=await page.locator('.avatar-choice img.avatar-portrait').evaluateAll(async es=>Promise.all(es.map(async im=>{await im.decode();const canvas=document.createElement('canvas');canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;const ctx=canvas.getContext('2d');ctx.drawImage(im,0,0);const pixel=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);return {url:im.getAttribute('src'),width:im.naturalWidth,height:im.naturalHeight,corner:pixel(0,0),middle:pixel(192,192),fit:getComputedStyle(im).objectFit};})));
 assert.equal(new Set(faces.map(x=>x.url)).size,8);
 assert.ok(faces.every(x=>x.url.startsWith('/avatars/memes/')&&x.width===384&&x.height===384&&x.corner[3]===0&&x.middle[3]>=250&&x.fit==='contain'),'Eight distinct portraits with real alpha and no stretching: '+JSON.stringify(faces));
 assert.equal(await page.locator('.avatar-selected-preview').count(),0,'No duplicate avatar preview or expression label');
 assert.equal(await page.locator('.nickname-input').getAttribute('placeholder'),null,'Nickname label is not duplicated in placeholder');
 await page.getByLabel('Romkode',{exact:true}).fill(code);await page.locator('.nickname-input').first().fill('ClassicTester');await page.getByRole('radio',{name:'Latterkrampe',exact:true}).check();
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.ok((await page.locator('.avatar-fieldset').boundingBox()).height<330);await page.locator('.avatar-fieldset').screenshot({path:path.join(output,`meme-picker-${width}.png`)});}
 for(const radio of await page.getByRole('radio').all())await radio.check();await page.getByRole('radio',{name:'Latterkrampe',exact:true}).check();
 await page.getByRole('button',{name:'Bli med',exact:true}).click();await page.locator('.my-avatar-card [data-avatar-id="4"]').waitFor();
 let state=ok(await call({action:'state',code},h));const player=state.players.find(p=>p.nickname==='ClassicTester');assert.equal(player.avatarId,4);
 await page.getByRole('button',{name:'Bytt',exact:true}).click();await page.getByRole('radio',{name:'Sjokkert',exact:true}).check();await page.getByRole('button',{name:'Lagre figur',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.avatar-editor'));
 await page.reload();await page.locator('.my-avatar-card [data-avatar-id="1"]').waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('mortplash-avatar')),'1');
 const legacy=ok(await call({action:'join',code,nickname:'LegacyFigure',avatarId:32777}));
 const lc=await context({token:legacy.token,code,uiLanguage:'nb'}),lp=await lc.newPage();await lp.goto(origin+'/?room='+code);await lp.locator('.my-avatar-card [data-avatar-id="1"]').waitFor();
 assert.equal(ok(await call({action:'state',code},{token:legacy.token})).me.avatarId,32777,'Display rollback preserves existing player data');
 await lp.getByRole('button',{name:'Bytt',exact:true}).click();assert.equal(await lp.getByRole('radio',{name:'Sjokkert',exact:true}).isChecked(),true);
 const screen=ok(await call({action:'screen_link',code},h)),tc=await context({tv:true}),tv=await tc.newPage();await tv.goto(origin+'/screen?room='+code+'#'+screen.screenToken);await tv.locator('[data-avatar-id="1"]').first().waitFor();assert.equal(await tv.locator('.figure-art').count(),0);await tv.screenshot({path:path.join(output,'meme-tv.png')});
 assert.deepEqual(errors,[]);console.log('PASS: eight meme portraits with transparent corners and opaque faces; compact 320/390/1280 picker without duplicate text; join, save/reload, legacy ID migration, preserved room data and shared TV portraits.');await c.close();await lc.close();await tc.close();
}catch(e){console.error(e.stack,errors);process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
