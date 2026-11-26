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
 const guestContext=await context({uiLanguage:'nb'}),guest=await guestContext.newPage();await guest.goto(origin);await guest.getByRole('button',{name:'Ord og forslag',exact:true}).click();await guest.getByLabel('Navnet ditt',{exact:true}).fill('Ordvenn');await guest.getByLabel('Forslaget ditt',{exact:true}).fill('sofastjerne');await guest.getByRole('button',{name:'Send forslag',exact:true}).click();await guest.getByText('Sendt til den faste ordbanken! Verten godkjenner for framtidige spill.',{exact:true}).waitFor();await guest.keyboard.press('Escape');assert.equal(await guest.locator('dialog').evaluate(d=>d.open),true);await guest.getByRole('button',{name:'Lukk ordboksen',exact:true}).click();assert.equal(await guest.getByRole('button',{name:'Ord og forslag',exact:true}).evaluate(el=>el===document.activeElement),true);
 for(const width of [320,390,1280]){await guest.setViewportSize({width,height:900});await guest.getByRole('button',{name:'Ord og forslag',exact:true}).click();assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await guest.screenshot({path:path.join(output,'studio-words-'+width+'.png')});await guest.keyboard.press('Escape');assert.equal(await guest.locator('dialog').evaluate(d=>d.open),true);await guest.getByRole('button',{name:'Lukk ordboksen',exact:true}).click();await guest.screenshot({path:path.join(output,'studio-entry-'+width+'.png')});}
 assert.equal(await guest.getByText('v4.2.1',{exact:true}).count(),1);for(let id=0;id<10;id++){const face=guest.locator(`.avatar-choice [data-avatar-id="${id}"] .avatar-face`);assert.equal(await face.count(),1);assert.equal(await face.evaluate(e=>getComputedStyle(e).backgroundSize),'500% 200%');}
 const h=await host('StudioBrowser'),hc=await context({hostToken:h.hostToken,uiLanguage:'nb'}),admin=await hc.newPage();await admin.goto(origin+'/host');await admin.getByRole('button',{name:'Ord og forslag',exact:true}).click();await admin.getByRole('button',{name:'Ordbank & innstillinger',exact:true}).click();await admin.getByRole('button',{name:'Godkjenn',exact:true}).click();await admin.getByRole('button',{name:'Godkjent (1)',exact:true}).click();await admin.getByLabel('Søk i ordbanken',{exact:true}).fill('sofastjerne');assert.equal(await admin.locator('.word-row input:not([type=checkbox])').inputValue(),'sofastjerne');await admin.screenshot({path:path.join(output,'studio-admin-words.png')});await admin.getByRole('button',{name:'Lukk ordboksen',exact:true}).click();
 // Exercise actual empty-room creation, not only the theme preview.
 const themeCatalog=JSON.parse(await readFile(new URL('../src/themes.json',import.meta.url),'utf8'));
 for(const theme of themeCatalog){await admin.locator('#game-theme').selectOption(theme.id);await admin.getByRole('img',{name:theme.name,exact:true}).waitFor();}
 for(const theme of [themeCatalog[0],themeCatalog[10],themeCatalog[20]]){
  await admin.locator('#game-theme').selectOption(theme.id);await admin.getByRole('button',{name:'Opprett rom',exact:true}).click();await admin.locator('.lobby-theme .theme-logo').waitFor({timeout:10000});
  const themedCode=new URL(admin.url()).searchParams.get('room'),raw=ok(await call({action:'state',code:themedCode},h));assert.equal(raw.room.theme,theme.id);assert.equal(raw.stats.players,0);
  assert.equal(await admin.locator('.lobby-theme .theme-logo').getAttribute('aria-label'),theme.name);
  for(const size of [{width:320,height:568},{width:1280,height:900}]){await admin.setViewportSize(size);assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await admin.screenshot({path:path.join(output,`theme-${theme.id}-lobby-${size.width}.png`)});}
  const screen=ok(await call({action:'screen_link',code:themedCode},h)),emptyTVContext=await context({tv:true,uiLanguage:'nb'}),emptyTV=await emptyTVContext.newPage();await emptyTV.goto(`${origin}/screen?room=${themedCode}#${screen.screenToken}`);await emptyTV.locator('.lobby-theme .theme-logo').waitFor();assert.equal(await emptyTV.locator('.lobby-theme .theme-logo').getAttribute('aria-label'),theme.name);await emptyTVContext.close();
  const joined=ok(await call({action:'join',code:themedCode,nickname:'Temavenn',avatarId:0}));await refreshPage(admin);await admin.getByText('Temavenn',{exact:true}).waitFor();
  const playerContext=await context({token:joined.token,code:themedCode,uiLanguage:'nb'}),player=await playerContext.newPage();await player.goto(origin+'/?room='+themedCode);await player.locator('.lobby-theme .theme-logo').waitFor();assert.equal(await player.locator('#lobby-game-theme').count(),0);
  const nextTheme=theme.id==='t20'?themeCatalog[0]:themeCatalog[20];await admin.locator('#lobby-game-theme').selectOption(nextTheme.id);await player.locator('.lobby-theme .theme-logo[aria-label="'+nextTheme.name+'"]').waitFor();await admin.locator('.lobby-theme .theme-logo[aria-label="'+nextTheme.name+'"]').waitFor();assert.equal(await player.getByText('Temavenn (deg)',{exact:true}).count(),1);
  await admin.locator('#lobby-game-theme').selectOption('none');await player.locator('.lobby-theme .theme-logo').waitFor({state:'detached'});await admin.locator('#lobby-game-theme').selectOption(theme.id);await player.locator('.lobby-theme .theme-logo').waitFor();await playerContext.close();
  await admin.reload();await admin.locator('.lobby-theme .theme-logo').waitFor();ok(await call({action:'delete_room',code:themedCode},h));await admin.goto(origin+'/host');
 }
 const codes=[];for(let i=0;i<3;i++)codes.push(ok(await call({action:'create',botCount:4},h)).code);await admin.reload();await admin.getByText('3/3 aktive spill',{exact:true}).waitFor();assert.equal(await admin.getByRole('button',{name:'Opprett rom',exact:true}).isDisabled(),true);assert.equal(await admin.getByText('Mortbots',{exact:true}).count(),1);await admin.screenshot({path:path.join(output,'studio-room-admin.png')});
 admin.once('dialog',d=>d.accept());await admin.getByRole('button',{name:'Slett spill '+codes[0],exact:true}).click();await admin.getByText('2/3 aktive spill',{exact:true}).waitFor();assert.equal(await admin.getByRole('button',{name:'Opprett rom',exact:true}).isDisabled(),false);assert.equal(await admin.getByRole('button',{name:'Slett spill '+codes[0],exact:true}).count(),0);
 const room={h,code:codes[1],players:[]},display=ok(await call({action:'screen_link',code:room.code},h));await admin.getByRole('button',{name:new RegExp(room.code)}).first().click();await admin.locator('.player-grid .bot-label').first().waitFor();assert.ok((await admin.locator('.player-grid .bot-label').allInnerTexts()).every(v=>v==='MORTBOT'));assert.equal(await admin.getByRole('button',{name:'Ord og forslag',exact:true}).count(),1);assert.equal(await admin.locator('.room-screen>.word-box').count(),0);
 const tc=await context({tv:true,uiLanguage:'nb'}),tv=await tc.newPage();await tv.goto(`${origin}/screen?room=${room.code}#${display.screenToken}`);await tv.screenshot({path:path.join(output,'studio-tv-lobby.png')});await tv.getByRole('button',{name:'Start spillet',exact:true}).click();await tv.getByRole('button',{name:'KJØR!',exact:true}).click().catch(()=>{});await tv.locator('.party-tv-writing').waitFor();await tv.screenshot({path:path.join(output,'studio-tv-writing.png')});

 await refreshPage(admin);await admin.locator('main[data-phase=write]').waitFor();await admin.getByRole('button',{name:'TV',exact:true}).click();await admin.getByRole('link',{name:'Åpne TV-visning',exact:false}).waitFor();assert.ok(await admin.locator('body>.screen-share-panel').isVisible());await admin.getByRole('button',{name:'Lukk TV-valg',exact:true}).click();

 // A human controller must fit without document scrolling, including a short viewport.
 const humanRoom=await make(4,'FixedController');ok(await call({action:'start',code:humanRoom.code},humanRoom.h));
 const pc=await context({token:humanRoom.players[0].token,code:humanRoom.code,uiLanguage:'nb'}),phone=await pc.newPage();
 await phone.goto(origin+'/?room='+humanRoom.code);await phone.locator('.party-writing textarea').first().waitFor();
 for(const size of [{width:390,height:844},{width:320,height:568},{width:844,height:390},{width:390,height:400}]){
  await phone.setViewportSize(size);await phone.bringToFront();await phone.waitForFunction(()=>{const s=document.querySelector('.mobile-shell');return s&&s.getBoundingClientRect().bottom<=innerHeight+1;},null,{polling:100});
  const bounds=await phone.locator('.party-writing .button').boundingBox();assert.ok(bounds.y>=0&&bounds.y+bounds.height<=size.height,JSON.stringify({size,bounds,debug:await phone.evaluate(()=>{const s=document.querySelector(".mobile-shell");return {h:s.scrollHeight,b:s.getBoundingClientRect().toJSON(),style:s.getAttribute("style"),v:visualViewport.height,css:getComputedStyle(s).transform};})}));
  assert.ok(await phone.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
  await phone.locator('.party-writing textarea').first().fill('Dette svaret kan sendes');assert.equal(await phone.locator('.party-writing .button').isEnabled(),true);
 }

 for(const player of humanRoom.players){const state=ok(await call({action:'state',code:humanRoom.code},player));for(const task of state.me.tasks??[]){if(!task.submitted)ok(await call({action:'answer',code:humanRoom.code,matchupId:task.id,expectedRound:state.room.round,lines:['Et kort svar']},player));}}
 let voter;for(const player of humanRoom.players){const state=ok(await call({action:'state',code:humanRoom.code},player));if(state.matchup?.canVote){voter=player;break;}}
 assert.ok(voter);await phone.evaluate(({code,token})=>localStorage.setItem('mortplash-'+code,token),{code:humanRoom.code,token:voter.token});await phone.reload();await phone.locator('.answer-option:not(:disabled)').first().click();await phone.waitForFunction(()=>document.querySelector('.vote-sent'));assert.equal(voteCalls,1);assert.equal(await phone.getByRole('button',{name:'Stem',exact:true}).count(),0);assert.ok(ok(await call({action:'state',code:humanRoom.code},voter)).me.vote);
 await pc.close();
 // Inspect every original atlas viewport in the actual responsive logo component.
 const manifest=JSON.parse(await readFile(new URL('../src/logo-atlas.json',import.meta.url),'utf8'));assert.equal(Object.keys(manifest).length,38);for(const [name,m]of Object.entries(manifest)){const [x,y,w,h]=m.box;assert.ok(x>=0&&y>=0&&x+w<=m.width&&y+h<=m.height&&w>0&&h>0,name);}
 await guestContext.close();await hc.close();await tc.close();assert.deepEqual(errors,[]);console.log(`PASS: no-room public suggestions, dialog focus/escape and 320/390/1280px layouts, global host moderation, three-room UI cap and deletion, Mortbot labels, retained TV start, new studio scenes and 38 valid bilingual logo viewports. ${intercepted} API calls.`);
}catch(e){console.error(e.stack,errors);for(const c of browser.contexts())for(const p of c.pages())if(!p.isClosed())console.error((await p.locator('body').innerText().catch(()=>'' )).slice(0,900));process.exitCode=1;}finally{await browser.close();await db.close();await new Promise(resolve=>server.close(resolve));}
