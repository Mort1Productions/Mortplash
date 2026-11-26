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

async function instrument(c){
  await c.addInitScript(()=>{
    window.__voices=[];window.__contexts=[];window.__decoded=[];window.__musicRequests=0;
    const fetchOriginal=window.fetch.bind(window);window.fetch=(input,init)=>{if(String(input).includes('/music/'))window.__musicRequests++;return fetchOriginal(input,init);};
    const Original=window.AudioContext;
    window.AudioContext=class extends Original{
      constructor(...args){super(...args);window.__contexts.push(this);}
      async decodeAudioData(...args){const b=await super.decodeAudioData(...args),data=b.getChannelData(0);window.__decoded.push({seconds:b.duration,peak:Math.max(...Array.from(data.filter((_,i)=>i%200===0),Math.abs)),seam:Math.abs(data[0]-data[data.length-1])});return b;}
      createBufferSource(){
        const node=super.createBufferSource(),rec={node,started:false,ended:false,gain:null};window.__voices.push(rec);
        const connect=node.connect.bind(node);node.connect=(destination,...args)=>{if(destination instanceof GainNode)rec.gain=destination.gain;return connect(destination,...args);};
        const start=node.start.bind(node);node.start=(...args)=>{rec.started=true;return start(...args);};node.addEventListener('ended',()=>rec.ended=true);return node;
      }
    };
  });
}
async function refresh(page){await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));}
async function writing(page){await page.waitForFunction(()=>window.__voices.some(v=>v.started&&!v.ended&&v.node.buffer.duration>82&&v.node.buffer.duration<84));}
try{
  const h=await host('MusicQA'),code=ok(await call({action:'create',rounds:3},h)).code,players=[];
  for(let i=0;i<4;i++)players.push(ok(await call({action:'join',code,nickname:'MusicPlayer'+i})));
  ok(await call({action:'start',code,expectedRound:0},h));
  const hc=await context({...h}),hostPage=await hc.newPage();await instrument(hc);await hostPage.goto(origin+'/?room='+code);
  await hostPage.getByRole('heading',{name:'Write an answer',exact:true}).waitFor();
  assert.equal(await hostPage.evaluate(()=>window.__contexts.length),0,'No audio context before a gesture');
  assert.equal(await hostPage.evaluate(()=>window.__musicRequests),0,'No automatic music download before a gesture');
  await hostPage.getByRole('button',{name:'Enable game sounds',exact:true}).click();await writing(hostPage);
  await hostPage.waitForFunction(()=>window.__voices.some(v=>v.started&&!v.ended&&v.gain.value>.07));
  const writeGain=await hostPage.evaluate(()=>window.__voices.find(v=>v.started&&!v.ended).gain.value);
  assert.ok(Math.abs(writeGain-.075)<.005,'Writing music is quiet');
  assert.equal(await hostPage.evaluate(()=>window.__voices.find(v=>v.started&&!v.ended).node.loop),true);
  const initialCount=await hostPage.evaluate(()=>window.__voices.length);await refresh(hostPage);await hostPage.waitForTimeout(500);
  assert.equal(await hostPage.evaluate(()=>window.__voices.length),initialCount,'State refresh does not restart or layer the music');
  const pc=await context({token:players[0].token,code}),playerPage=await pc.newPage();await instrument(pc);await playerPage.goto(origin+'/?room='+code);
  await playerPage.getByRole('button',{name:'Enable game sounds',exact:true}).click();await playerPage.waitForTimeout(200);
  assert.equal(await playerPage.evaluate(()=>window.__musicRequests),0,'Player phones do not add background music by default');
  await playerPage.getByRole('button',{name:'Enable music',exact:true}).click();await writing(playerPage);
  await playerPage.getByRole('button',{name:'Mute music',exact:true}).click();await playerPage.waitForFunction(()=>window.__voices.every(v=>!v.started||v.ended));
  assert.equal(await playerPage.getByRole('button',{name:'Mute game sounds',exact:true}).count(),1,'Music-only mute retains effects');
  assert.equal(await playerPage.evaluate(()=>localStorage.getItem('mortplash-music-phone')),'off');
  const screen=ok(await call({action:'screen_link',code},h)),tc=await context({tv:true}),tv=await tc.newPage();await instrument(tc);await tv.goto(`${origin}/screen?room=${code}#${screen.screenToken}`);
  await tv.getByRole('button',{name:'Enable game sounds',exact:true}).click();await writing(tv);
  assert.equal(await tv.getByRole('button',{name:'Mute music',exact:true}).count(),1,'TV music is enabled by default');
  await tc.close();await pc.close();
  for(const p of players){const s=ok(await call({action:'state',code},p));ok(await call({action:'answer',code,expectedRound:1,matchupId:s.me.matchupId,answer:'A musical waffle'},p));}
  await refresh(hostPage);await hostPage.waitForFunction(()=>document.querySelector('main')?.dataset.phase==='vote');
  await hostPage.waitForFunction(()=>window.__voices.every(v=>!v.started||v.ended));
  assert.equal(await hostPage.evaluate(()=>window.__musicRequests),1,'Voting stays free of background music');
  for(;;){const s=ok(await call({action:'state',code},players[0]));if(s.room.phase!=='vote')break;for(const p of players){const personal=ok(await call({action:'state',code},p));if(personal.matchup?.canVote&&personal.matchup.id===s.matchup.id)ok(await call({action:'vote',code,expectedRound:1,matchupId:s.matchup.id,answerId:s.answers[0].id},p));}}
  await refresh(hostPage);await hostPage.waitForFunction(()=>window.__voices.some(v=>v.started&&!v.ended&&v.node.buffer.duration>85&&v.node.buffer.duration<87));
  await hostPage.waitForFunction(()=>window.__voices.some(v=>v.started&&!v.ended&&v.gain.value>.13));
  assert.ok(await hostPage.evaluate(g=>window.__voices.find(v=>v.started&&!v.ended).gain.value>g,writeGain),'Results arrangement has more energy than writing');
  const decoded=await hostPage.evaluate(()=>window.__decoded);assert.equal(decoded.length,2);
  for(const b of decoded){assert.ok(b.peak>.1&&b.peak<1,'Decoded MP3 has audible, unclipped samples');assert.ok(b.seam<.05,'MP3 loop boundary has no large discontinuity');}
  assert.equal(await hostPage.evaluate(()=>window.__voices.filter(v=>v.started&&!v.ended&&v.node.loop===false).length),0,'Ordinary results never play the winner recording');
  const fanCount=await hostPage.evaluate(()=>window.__voices.filter(v=>v.started&&v.node.loop===false).length);
  const tones=await hostPage.evaluate(()=>window.__tones||0);
  await hostPage.getByRole('button',{name:'Mute game sounds',exact:true}).click();await hostPage.waitForFunction(()=>window.__contexts.every(c=>c.state==='suspended'));
  assert.equal(await hostPage.evaluate(()=>localStorage.getItem('mortplash-sound')),'off');
  await hostPage.getByRole('button',{name:'Enable game sounds',exact:true}).click();await hostPage.waitForFunction(()=>window.__voices.some(v=>v.started&&!v.ended));
  assert.equal(await hostPage.evaluate(()=>window.__musicRequests),2,'Decoded tracks are reused after mute/resume');
  assert.equal(await hostPage.evaluate(()=>window.__voices.filter(v=>v.started&&v.node.loop===false).length),fanCount,'Resume never replays the supplied fanfare');
  assert.equal(await hostPage.evaluate(()=>window.__tones||0),tones,'Mute/resume does not replay the winner fanfare');
  await hostPage.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
  await hostPage.waitForFunction(()=>window.__voices.every(v=>!v.started||v.ended));
  await hostPage.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
  await hostPage.waitForFunction(()=>window.__voices.some(v=>v.started&&!v.ended));
  assert.equal(await hostPage.evaluate(()=>window.__voices.filter(v=>v.started&&!v.ended).length),1,'Visibility resume never layers loops');
  await hostPage.setViewportSize({width:320,height:640});assert.equal(await hostPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await hostPage.screenshot({path:path.join(output,'music-controls.png')});
  const errorHost=await host('MusicFailureQA'),errorCode=ok(await call({action:'create'},errorHost)).code;
  for(let i=0;i<4;i++)ok(await call({action:'join',code:errorCode,nickname:'RetryPlayer'+i}));ok(await call({action:'start',code:errorCode,expectedRound:0},errorHost));
  const ec=await context(errorHost);await instrument(ec);let fail=true;await ec.route('**/music/*.mp3',route=>fail?route.fulfill({status:503,body:'Unavailable'}):route.continue());
  const ep=await ec.newPage();await ep.goto(origin+'/?room='+errorCode);await ep.getByRole('button',{name:'Enable game sounds',exact:true}).click();await ep.getByRole('button',{name:'Retry music',exact:true}).waitFor();
  assert.equal(await ep.getByRole('button',{name:'Mute game sounds',exact:true}).count(),1,'A music download failure does not disable sound effects');
  fail=false;await ep.getByRole('button',{name:'Retry music',exact:true}).click();await writing(ep);
  const lobby=ok(await call({action:'create'},h)),lc=await context({...h}),lp=await lc.newPage();await instrument(lc);await lp.goto(origin+'/?room='+lobby.code);await lp.getByRole('button',{name:'Enable game sounds',exact:true}).click();await lp.waitForFunction(()=>window.__voices.some(v=>v.started&&!v.ended&&v.node.loop&&v.node.buffer.duration>96&&v.node.buffer.duration<99));await refresh(lp);await lp.waitForTimeout(500);assert.equal(await lp.evaluate(()=>window.__voices.filter(v=>v.started&&!v.ended).length),1);await lc.close();
  // Entry music starts after a gesture, even before joining or creating a game.
  const entryContext=await context(),entry=await entryContext.newPage();await instrument(entryContext);await entry.goto(origin);await entry.getByRole('button',{name:'Enable game sounds',exact:true}).click();await entry.waitForFunction(()=>window.__voices.some(v=>v.started&&!v.ended&&v.node.loop&&v.node.buffer.duration>96));await entryContext.close();
  // The supplied fanfare belongs exclusively to the final game result.
  await db.query('update mortplash_private.rooms set results_started_at=0,deadline=0 where code=$1',[code]);ok(await call({action:'finish',code},h));await hostPage.reload();await hostPage.waitForFunction(()=>document.querySelector('main')?.dataset.phase==='finished');await hostPage.getByRole('button',{name:'Enable game sounds',exact:true}).click();await hostPage.waitForFunction(()=>window.__voices.some(v=>v.started&&!v.ended&&!v.node.loop&&v.node.buffer.duration>91&&v.node.buffer.duration<93));assert.equal(await hostPage.evaluate(()=>window.__musicRequests),1,'Finale downloads only the fanfare');await refresh(hostPage);await hostPage.waitForTimeout(300);assert.equal(await hostPage.evaluate(()=>window.__voices.filter(v=>v.started&&!v.node.loop).length),1);
  await hostPage.getByRole('button',{name:'Mute game sounds',exact:true}).click();await hostPage.waitForTimeout(600);await hostPage.getByRole('button',{name:'Enable game sounds',exact:true}).click();await hostPage.waitForTimeout(300);assert.equal(await hostPage.evaluate(()=>window.__voices.filter(v=>v.started&&!v.node.loop).length),1,'Final fanfare does not replay on mute/resume');assert.equal(await hostPage.evaluate(()=>window.__voices.filter(v=>v.started&&!v.ended).length),0,'Final screen is silent after the fanfare');
  await ec.close();await hc.close();assert.deepEqual(errors,[]);
  console.log('PASS: supplied MP3 decoding and loop boundaries, quiet writing and lively results, user gesture, host/TV defaults, player opt-in, phase fades, no restart/layering, music-only and master mute, caching, hidden-tab pause/resume, 320px controls, and download failure/retry. Live services untouched.');
}catch(error){console.error(error.message);throw error;}
finally{await browser.close();await db.close();await new Promise(resolve=>server.close(resolve));}
