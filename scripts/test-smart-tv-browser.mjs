// Real browser integration, current isolated database. All external requests are blocked.
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createLocalDb} from './local-db.mjs';
import {kidsTestMigration} from './kids-test-fixture.mjs';
import {capacity} from '../worker/admin-capacity.js';
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE || 'playwright');
const runtime=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(runtime?await runtime.executablePath():undefined),headless:true,args:runtime?runtime.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
const {db,call,host}=await createLocalDb({studio:true,current:true});
if(process.env.MORTPLASH_KIDS_TEST==='1'){await db.exec(await kidsTestMigration());await db.exec(await readFile('backend/anticipation-762.sql','utf8'));}
const root=path.resolve('dist/client');
const server=createServer(async(req,res)=>{
 try{
  let file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(file!==root&&!file.startsWith(root+path.sep))throw Error('Bad path');
  if((await stat(file)).isDirectory())file=path.join(file,'index.html');
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'})[path.extname(file)]||'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const lg='Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.270 Safari/537.36';
const errors=[];
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data};
async function context({smart=false,missing=false,hostToken='',playerToken='',room='',width=1920,height=1080,broken=false}={}){
 const c=await browser.newContext({viewport:{width,height},...(smart?{userAgent:lg}:{})});
 await c.addInitScript(({missing,hostToken,playerToken,room})=>{
  if(missing){
   Object.defineProperty(Crypto.prototype,'randomUUID',{configurable:true,value:undefined});
   Object.defineProperty(AbortSignal,'timeout',{configurable:true,value:undefined});
   const original=window.matchMedia.bind(window);
   window.matchMedia=query=>{const m=original(query);m.addEventListener=undefined;m.removeEventListener=undefined;return m;};
   // Old media interfaces sometimes return no promise. Keep the test offline/silent.
   HTMLMediaElement.prototype.play=function(){return undefined;};
  }
  try{if(hostToken)sessionStorage.setItem('mortplash-host-session',hostToken);if(playerToken)localStorage.setItem('mortplash-'+room,playerToken);}catch{}
 },{missing,hostToken,playerToken,room});
 await c.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===origin&&url.pathname==='/api/admin/capacity'){
   const token=req.headers()['x-mortplash-host']||'';
   const result=await capacity(new Request(url.href,{headers:{'x-mortplash-host':token}}),
     {CF_ANALYTICS_ACCOUNT_ID:'a'.repeat(32),CF_ANALYTICS_TOKEN:'fixture-only'},
     async target=>target.includes('supabase.co')?Response.json((await call({action:'session'},{hostToken:token})).data):Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:1234}}]}]}}}));
   return route.fulfill({status:result.status,contentType:'application/json',body:await result.text()});
  }
  if(url.origin===origin){if(broken&&url.pathname.endsWith('.js'))return route.abort();return route.continue();}
  if(url.pathname==='/functions/v1/mortplash-web'){
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS'}});
   const h=req.headers();
   try{
    const result=await call(req.postDataJSON(),{hostToken:h['x-mortplash-host']||'',token:(h.authorization||'').replace(/^Bearer /,'')});
    return route.fulfill({status:result.status,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(result.data)});
   }catch(e){errors.push(String(e));return route.fulfill({status:500,headers:{'Access-Control-Allow-Origin':'*'},body:'{"error":"Fixture request failed"}'});}
  }
  return route.abort();
 });
 if(c.routeWebSocket)await c.routeWebSocket('**/*',s=>s.close());
 c.on('page',p=>p.on('pageerror',e=>{if(!broken)errors.push(e.message)}));
 return c;
}
async function verifyQR(page,code){
 const data=await page.locator('.room-qr canvas').evaluate(c=>({width:c.width,height:c.height,data:[...c.getContext('2d').getImageData(0,0,c.width,c.height).data]}));
 const decoded=jsQR(Uint8ClampedArray.from(data.data),data.width,data.height);
 assert.equal(decoded?.data,origin+'/play?room='+code);
 assert.equal(await page.locator('.room-qr').getAttribute('href'),origin+'/play?room='+code);
}
async function healthy(page,tv){
 assert.equal(await page.locator('#mortplash-startup-failure').isVisible(),false);
 assert.equal(await page.locator('html').getAttribute('data-smart-tv')!==null,tv);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
}
try{
 await mkdir('qa',{recursive:true});
 if(process.env.MORTPLASH_READY_ONLY!=='1'){
 // Explicit entry, real missing WebCrypto UUID and modern media query listener.
 const c=await context({smart:true,missing:true}),page=await c.newPage();
 await page.goto(origin+'/tv');await page.getByRole('heading',{name:'Host login'}).waitFor();
 await healthy(page,true);assert.equal(await page.locator('.royal-intro').count(),0);
 await page.keyboard.press('ArrowDown');assert.ok(await page.evaluate(()=>document.activeElement!==document.body));
 await page.locator('#host-name').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement.id),'host-name');
 await page.screenshot({path:'qa/smart-tv-login.png'});
 await page.getByLabel('Device options').click();await page.getByLabel('Display mode').selectOption('standard');await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-smart-tv'));await healthy(page,false);
 await page.reload();await page.getByRole('heading',{name:'Host login'}).waitFor();await healthy(page,false);await page.getByLabel('Device options').click();assert.equal(await page.getByLabel('Display mode').inputValue(),'standard');
 await page.getByLabel('Display mode').selectOption('tv');await page.waitForFunction(()=>document.documentElement.hasAttribute('data-smart-tv'));await page.getByLabel('Display mode').selectOption('auto');
 await page.goto(origin+'/');await page.locator('.main-menu').waitFor();await healthy(page,true);
 assert.equal(await page.locator('.royal-intro').count(),0);
 await c.close();
 // Actual browser UI: default on, unlocked by the settings click, mute survives reload,
 // and changing the music preference does not clear the master mute.
 const audioCtx=await context({width:390,height:844}),audioPage=await audioCtx.newPage();
 await audioPage.goto(origin+'/host');await audioPage.getByRole('heading',{name:'Host login'}).waitFor();
 await audioPage.getByLabel('Device options').click();
 const master=audioPage.locator('[data-sound-toggle]'),music=audioPage.locator('[data-music-toggle]');
 assert.equal(await master.getAttribute('aria-pressed'),'true');assert.equal(await music.getAttribute('aria-pressed'),'true');
 if(await master.getAttribute('data-audio-state')==='ready')await master.click();
 await audioPage.waitForFunction(()=>document.querySelector('[data-sound-toggle]')?.dataset.audioState==='on');
 await master.click();assert.equal(await master.getAttribute('data-audio-state'),'muted');
 await music.click();assert.equal(await music.getAttribute('aria-pressed'),'false');
 await music.click();assert.equal(await music.getAttribute('aria-pressed'),'true');
 assert.equal(await master.getAttribute('data-audio-state'),'muted');
 await audioPage.reload();await audioPage.getByRole('heading',{name:'Host login'}).waitFor();await audioPage.getByLabel('Device options').click();
 assert.equal(await master.getAttribute('aria-pressed'),'false');assert.equal(await master.getAttribute('data-audio-state'),'muted');
 assert.equal(await music.getAttribute('aria-pressed'),'true');
 await audioPage.goto(origin+'/play');await audioPage.locator('#room-code').waitFor();assert.equal(await audioPage.locator('[data-sound-toggle]').count(),0);
 await audioCtx.close();
 // Existing PC/phone routes continue to work and do not activate TV mode.
 for(const [width,height] of [[320,568],[390,844],[430,932],[1280,720],[1920,1080]]){
  const regular=await context({width,height}),p=await regular.newPage();
  await p.goto(origin+'/host');await p.getByRole('heading',{name:'Host login'}).waitFor();await healthy(p,false);
  // The settings panel contains the same preferences without a Words shortcut.
  await p.getByLabel('Device options').click();
  const options=p.locator('.device-menu-panel');
  const box=await options.boundingBox();assert.ok(box&&box.x>=0&&box.x+box.width<=width+1,JSON.stringify({width,box}));
  assert.equal(await p.locator('.word-hub-toggle').count(),0);
  assert.equal(await options.locator('[data-sound-toggle]').getAttribute('aria-pressed'),'true');
  assert.equal(await options.locator('[data-music-toggle]').getAttribute('aria-pressed'),'true');
  await p.goto(origin+'/play');await p.locator('#room-code').waitFor();await healthy(p,false);
  if(width===390){
   const full=p.getByRole('button',{name:'Fullscreen',exact:true});await full.click();
   await p.waitForFunction(()=>!!document.fullscreenElement||!!document.querySelector('.fullscreen-help'));
   if(await p.evaluate(()=>!!document.fullscreenElement)){
    await p.getByRole('button',{name:'Exit fullscreen'}).click();await p.waitForFunction(()=>!document.fullscreenElement);
    console.log('PASS native fullscreen entry/exit in '+browser.version());
   }else{await p.getByText('Fullscreen is unavailable right now.',{exact:true}).waitFor();console.log('PASS graceful native fullscreen refusal in '+browser.version());}
  }
  if(width===1280){await p.goto(origin+'/');await p.locator('.royal-intro').waitFor();await p.getByRole('button',{name:/Skip intro/}).click();await p.locator('.main-menu').waitFor();await healthy(p,false);}
  await regular.close();
 }
 // Scoped screen links reuse the authorized data path; no host permissions leaked.
 const owner=await host('Mort1');
 const classic=ok(await call({action:'create',gameMode:'classic',questionLanguage:'nb',botCount:4},owner)).code;
 const human=ok(await call({action:'join',code:classic,nickname:'TVFixture',avatarId:0}));
 const screen=ok(await call({action:'screen_link',code:classic},owner));
 const viewer=await context({smart:true,missing:true}),v=await viewer.newPage();
 await v.goto(origin+'/tv?room='+classic+'#'+screen.screenToken);
 await v.locator('.tv-join-ticket').waitFor();await healthy(v,true);
 assert.equal(await v.locator('.tv-join-ticket strong').textContent(),classic);
 assert.equal(await v.locator('.mode-locked').count(),0);assert.equal(await v.getByRole('radio',{name:'English',exact:true}).count(),0);assert.equal(await v.locator('.lobby-language-status').textContent(),'Norwegian (Bokmål)');
 assert.equal(await v.locator('.tv-status').count(),0);assert.equal(await v.getByRole('button',{name:'More Mortbots'}).count(),0);
 assert.equal((await call({action:'bots',code:classic,count:12,screenToken:screen.screenToken})).status,401);
 assert.equal(await v.getByRole('button',{name:'Admin controls'}).count(),0);
 await verifyQR(v,classic);
 assert.equal(new URL(v.url()).hash,'');
 await v.reload();await v.locator('.tv-join-ticket').waitFor();
 assert.equal(new URL(v.url()).pathname,'/tv');
 await v.screenshot({path:'qa/smart-tv-classic-lobby.png'});
 await viewer.close();
 // Logged-in host reopens a room and stays on the TV route, including reload.
 const own=await context({smart:true,missing:true,hostToken:owner.hostToken}),o=await own.newPage();
 await o.goto(origin+'/tv');await o.locator('.tv-join-ticket').waitFor();await healthy(o,true);await verifyQR(o,classic);
 assert.equal(new URL(o.url()).pathname,'/tv');assert.equal(new URL(o.url()).searchParams.get('room'),classic);
 await o.reload();await o.locator('.tv-join-ticket').waitFor();
 const lang=o.getByRole('radio',{name:'Norwegian (Bokmål)',exact:true}),english=o.getByRole('radio',{name:'English',exact:true});
 await lang.waitFor();assert.equal(await lang.isChecked(),true);
 await english.click();await o.waitForFunction(()=>document.querySelector('input[name="tv-question-language"][value="en"]')?.checked===true);
 assert.equal((await db.query('select question_language from mortplash_private.rooms where code=$1',[classic])).rows[0].question_language,'en');
 await lang.click();await o.waitForFunction(()=>document.querySelector('input[name="tv-question-language"][value="nb"]')?.checked===true);
 await o.reload();await o.locator('.tv-join-ticket').waitFor();await lang.waitFor();assert.equal(await lang.isChecked(),true);
 assert.equal(await o.locator('.quiz-game-options button').count(),3);
 assert.equal(await o.locator('.lobby-room .lobby-room-code').count(),1);assert.equal(await o.locator('.tv-status').count(),0);
 await o.getByRole('button',{name:'More Mortbots'}).click();
 await o.waitForFunction(()=>document.querySelector('.compact-bot-picker output')?.textContent==='5');
 assert.equal(await o.locator('.lobby-room .tv-player-list>div').count(),6);
 await o.getByRole('button',{name:'Fewer Mortbots'}).click();
 await o.waitForFunction(()=>document.querySelector('.compact-bot-picker output')?.textContent==='4');
 assert.equal(await o.locator('.word-hub-toggle').count(),0);await o.screenshot({path:'qa/owner-classic-lobby-762.png'});
 if(process.env.MORTPLASH_KIDS_TEST==='1'){
  const kids=o.getByRole('switch',{name:'Family Friendly'});await kids.waitFor();assert.equal(await kids.isChecked(),false);
  await kids.click();await o.waitForFunction(()=>document.querySelector('input[aria-label="Family Friendly"]')?.checked===true);
  await o.reload();await o.locator('.tv-join-ticket').waitFor();assert.equal(await o.getByRole('switch',{name:'Family Friendly'}).isChecked(),true);
  assert.equal((await db.query('select kids_mode from mortplash_private.rooms where code=$1',[classic])).rows[0].kids_mode,true);
 }
 await o.getByRole('button',{name:'Admin controls',exact:true}).click();
 await o.locator('dialog[open] .admin-tabs').waitFor();
 await o.getByText('98.8% remaining',{exact:true}).waitFor();
 await o.getByText('1,234 / 100,000 Worker requests',{exact:true}).waitFor();
 await o.getByRole('button',{name:'Close admin controls',exact:true}).click();
 await o.locator('dialog[open]').waitFor({state:'detached'});
 assert.equal(new URL(o.url()).pathname,'/tv');
 const phone=await context({playerToken:human.token,room:classic,width:390,height:844}),p=await phone.newPage();
 await p.goto(origin+'/play?room='+classic);await p.locator('.my-avatar-card').waitFor();await healthy(p,false);assert.equal(await p.locator('.lobby-room .lobby-room-code').count(),1);assert.equal(await p.getByRole('button',{name:'More Mortbots'}).count(),0);await verifyQR(p,classic);
 await o.getByRole('button',{name:'Start game',exact:true}).click();await o.locator('main[data-phase="theme_roll"]').waitFor();
 await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[classic]);
 ok(await call({action:'state',code:classic},owner));
 await o.reload();await o.locator('main[data-phase="write"]').waitFor();await healthy(o,true);
 await p.reload();await p.locator('main[data-phase="write"]').waitFor();await healthy(p,false);
 assert.equal(new URL(o.url()).pathname,'/tv');assert.equal(new URL(p.url()).pathname,'/play');
 await phone.close();await own.close();
 // Restricted host sees only Quiz; its actual TV room remains both accessible and English.
 const guest=await host('SmartTvFixture');const g=await context({smart:true,hostToken:guest.hostToken}),gp=await g.newPage();
 await gp.goto(origin+'/tv');await gp.locator('[data-mode="classic"]').waitFor();
 assert.equal(await gp.locator('[data-mode="classic"]').isDisabled(),true);assert.equal(await gp.locator('.quiz-game-options button').count(),3);assert.equal(await gp.locator('.word-hub-toggle').count(),0);
 if(process.env.MORTPLASH_KIDS_TEST==='1') {const kids=gp.getByRole('switch',{name:'Family Friendly'});await kids.waitFor();assert.equal(await kids.isChecked(),false);await kids.click();await gp.waitForFunction(()=>document.querySelector('input[aria-label="Family Friendly"]')?.checked===true);await kids.click();await gp.waitForFunction(()=>document.querySelector('input[aria-label="Family Friendly"]')?.checked===false);}

 const quiz=ok(await call({action:'create',gameMode:'quiz',questionLanguage:'en',botCount:0},guest)).code;
 const qs=ok(await call({action:'screen_link',code:quiz},guest));
 await gp.goto(origin+'/tv?room='+quiz+'#'+qs.screenToken);await gp.getByRole('button',{name:'More Mortbots'}).waitFor();
 assert.equal(await gp.locator('.lobby-room .tv-player-list>div').count(),0);
 await gp.getByRole('button',{name:'More Mortbots'}).click();
 await gp.waitForFunction(()=>document.querySelector('.compact-bot-picker output')?.textContent==='1');
 await gp.getByRole('button',{name:'Fewer Mortbots'}).click();
 await gp.waitForFunction(()=>document.querySelector('.compact-bot-picker output')?.textContent==='0');
 assert.equal(await gp.getByRole('button',{name:'Fewer Mortbots'}).isDisabled(),true);
 ok(await call({action:'join',code:quiz,nickname:'QuizTVLongNickname',avatarId:1}));
 ok(await call({action:'bots',code:quiz,count:11},guest));
 const scanner=await context({width:390,height:844}),scan=await scanner.newPage();
 await scan.addInitScript(()=>{Object.defineProperty(Document.prototype,'fullscreenEnabled',{configurable:true,get:()=>false});Object.defineProperty(Document.prototype,'webkitFullscreenEnabled',{configurable:true,get:()=>false});});
 await scan.goto(origin+'/play?room='+quiz);await scan.locator('#room-code').waitFor();assert.equal(await scan.locator('#room-code').inputValue(),quiz);await scan.getByRole('button',{name:'Fullscreen help'}).click();await scan.getByText('Fullscreen is unavailable in this browser.',{exact:true}).waitFor();await scanner.close();
 for(const [width,height] of [[320,568],[390,844],[430,932],[1280,720]]){
  const sized=await context({hostToken:guest.hostToken,width,height}),sp=await sized.newPage();
  await sp.goto(origin+'/host?room='+quiz+'#'+qs.screenToken);await sp.locator('.tv-join-ticket').waitFor();await sp.getByRole('radio',{name:'English',exact:true}).waitFor();await healthy(sp,false);
  const tiles=await sp.locator('.quiz-game-options button').count();assert.equal(tiles,3);
  for(const control of [sp.locator('.compact-admin'),sp.locator('.host-menu summary')]){
   const b=await control.boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=width+1&&b.height>=44,JSON.stringify({width,b}));
  }
  await verifyQR(sp,quiz);
  assert.equal(await sp.locator('.lobby-room .lobby-room-code').count(),1);
  assert.equal(await sp.locator('.lobby-room .tv-player-list>div').count(),12);
  assert.equal(await sp.getByRole('button',{name:'More Mortbots'}).isDisabled(),true);
  assert.equal(await sp.locator('.tv-status').count(),0);
  for(const control of [sp.getByRole('button',{name:'More Mortbots'}),sp.getByRole('button',{name:'Fewer Mortbots'})]){
   const b=await control.boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=width+1&&b.width>=44&&b.height>=44,JSON.stringify({width,b}));
  }
  const langBox=await sp.locator('.compact-language-picker').boundingBox(),familyBox=await sp.locator('.kids-option').boundingBox();assert.ok(langBox.x+langBox.width<=familyBox.x+2 && Math.abs(langBox.y-familyBox.y)<3,JSON.stringify({width,langBox,familyBox}));
  const row=await sp.locator('.lobby-option-row').boundingBox();assert.ok(row&&row.x>=0&&row.x+row.width<=width+1,JSON.stringify({width,row}));
  for(const input of [sp.getByRole('radio',{name:'English',exact:true}),sp.getByRole('switch',{name:'Family Friendly'})]) {const b=await input.boundingBox();assert.ok(b&&b.width>=44&&b.height>=44,JSON.stringify({width,b}));}
  await sp.screenshot({path:'qa/lobby-763-'+width+'.png',fullPage:true});await sized.close();
 }

 ok(await call({action:'bots',code:quiz,count:4},guest));
 await gp.goto(origin+'/tv?room='+quiz+'#'+qs.screenToken);await gp.locator('.tv-join-ticket').waitFor();await healthy(gp,true);
 await gp.screenshot({path:'qa/smart-tv-quiz-lobby.png'});
 const tvEnglish=gp.getByRole('radio',{name:'English',exact:true});await tvEnglish.waitFor();assert.equal(await tvEnglish.isChecked(),true);
 const startBox=await gp.getByRole('button',{name:'Start game',exact:true}).boundingBox();assert.ok(startBox&&startBox.y+startBox.height<=1081,JSON.stringify(startBox));
 await gp.getByRole('button',{name:'Start game',exact:true}).click();
 await gp.waitForFunction(()=>document.querySelector('main')?.dataset.phase!=='lobby'&&document.querySelector('main')?.dataset.phase!=='loading');
 await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[quiz]);
 ok(await call({action:'state',code:quiz},guest));
 await gp.reload();await gp.locator('main[data-game-mode="quiz"]:not([data-phase="loading"])').waitFor();await healthy(gp,true);
 assert.equal(new URL(gp.url()).pathname,'/tv');await g.close();

 }
 // Join from a fresh page, then exercise a real server-authoritative ready window.
 if(process.env.MORTPLASH_KIDS_TEST==='1'){
  const readyHost=await host('ReadyFixture'),readyCode=ok(await call({action:'create',gameMode:'quiz',presentationVersion:1,quizMods:[],botCount:2},readyHost)).code;
  const readyPlayer=ok(await call({action:'join',code:readyCode,nickname:'Ready Player'}));
  const readyScreen=ok(await call({action:'screen_link',code:readyCode},readyHost));
  const pc=await context({playerToken:readyPlayer.token,room:readyCode,width:390,height:844}),pp=await pc.newPage();
  const tc=await context({smart:true,width:1920,height:1080}),tp=await tc.newPage();
  await pp.goto(origin+'/play?room='+readyCode);await pp.locator('.my-avatar-card').waitFor();
  await tp.goto(origin+'/tv?room='+readyCode+'#'+readyScreen.screenToken);await tp.locator('.tv-join-ticket').waitFor();
  ok(await call({action:'start',code:readyCode},readyHost));
  await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[readyCode]);
  const current=ok(await call({action:'state',code:readyCode},readyHost));
  assert.equal(current.room.deadline-current.room.opensAt,20000);
  // Set both clocks together for a deterministic page-load/reconnect test.
  let unlock=Date.now()+15000;
  await db.query('update mortplash_private.rooms set action_open_at=$2,deadline=$2::bigint+20000 where code=$1',[readyCode,unlock]);
  await Promise.all([pp.reload(),tp.reload()]);await Promise.all([pp.locator('.get-ready').waitFor(),tp.locator('.get-ready-compact').waitFor()]);
  assert.equal(await pp.locator('.quiz-option').count(),0);assert.ok(await tp.locator('.quiz-prompt h2').isVisible());
  const early=await call({action:'quiz_answer',code:readyCode,ordinal:1,choice:0},{token:readyPlayer.token});assert.equal(early.status,409);
  await pp.screenshot({path:'qa/anticipation-762.png',animations:'disabled'});
  // Foreground the phone before reconnecting; a hidden test tab may defer
  // its initial state read. Leave time for a cold browser reload.
  await tc.close();await pp.bringToFront();
  unlock=Date.now()+8000;
  await db.query('update mortplash_private.rooms set action_open_at=$2,deadline=$2::bigint+20000 where code=$1',[readyCode,unlock]);
  await pp.reload({waitUntil:'domcontentloaded'});
  try{await pp.locator('.quiz-option').first().waitFor({timeout:16000});}catch(e){console.error('Reconnect fixture', {elapsedAfterUnlock:Date.now()-unlock,phase:await pp.locator('main').getAttribute('data-phase').catch(()=>null),ready:await pp.locator('.get-ready').count()});throw e;}
  assert.ok(Date.now()>=unlock-100);assert.ok(Date.now()-unlock<3000,'player countdown restarted on reload');
  assert.equal(await pp.locator('.get-ready').count(),0);assert.ok(await pp.locator('.quiz-option').first().isEnabled());
  assert.ok(Number(await pp.locator('.mobile-countdown b').textContent())>=18);
  await pp.locator('.quiz-option').first().click();await pp.getByText('Answer locked in',{exact:true}).waitFor();
  await pc.close();
 }
 // The bare HTML explains a failed script load without relying on React.
 const bad=await context({broken:true,smart:true}),b=await bad.newPage();
 await b.goto(origin+'/tv');await b.locator('#mortplash-startup-failure').waitFor({state:'visible',timeout:15000});
 assert.equal(await b.getByRole('link',{name:'Reload'}).isVisible(),true);await bad.close();
 assert.deepEqual(errors,[]);
 console.log(process.env.MORTPLASH_READY_ONLY==='1'?'PASS: focused anticipation reconnect and startup recovery in Chromium '+browser.version():'PASS: real Chromium '+browser.version()+': /tv, older APIs, scoped token/reload, owner and restricted host, both game modes/languages and start transitions, admin dialog, player reconnect, five phone/PC resolutions, remote focus, intro isolation and failed-bundle recovery.');
}finally{await browser.close();await db.close();await new Promise(r=>server.close(r));}
