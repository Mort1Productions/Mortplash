import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('dist/client');
const server=createServer(async(req,res)=>{
 try{
  const filePath=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!filePath.startsWith(root+path.sep)&&filePath!==root)throw Error('bad path');
  const file=(await stat(filePath)).isDirectory()?path.join(filePath,'index.html'):filePath;
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE||'playwright');
const runtime=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(runtime?await runtime.executablePath():undefined),headless:true,args:runtime?runtime.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
const failures=[];
const roles=JSON.parse(await readFile('src/credits-catalog.json','utf8')).flatMap(g=>g.roles);
assert.equal(roles.length,363);assert.equal(new Set(roles).size,roles.length);
const players=Array.from({length:4},(_,i)=>({id:'fixture-'+i,slot:i,avatarId:i,nickname:'Player '+(i+1),score:2000-i*400,isBot:false}));
function state(code,mode,phase,host=false,aborted=false){
 return {room:{code,gameMode:mode,phase,round:phase==='lobby'?0:3,maxRounds:3,deadline:null,prompt:null,flowMode:true,questionLanguage:'en',theme:'none',quizMods:[],aborted},players,answers:[],me:host?null:{...players[0],answer:null,vote:null},isHost:host,serverTime:Date.now(),stats:{players:4,bots:0,manualBots:0,autoBots:0,answers:0,votes:0},roundWinners:[players[0]],canStart:true,highscores:[]};
}
async function open({code='TEST',mode='classic',smart=false,player=false,enabled=true,phase='lobby',reduced='no-preference',aborted=false,viewport={width:1280,height:720}}={}){
 let currentPhase=phase,endedEarly=aborted;
 const session={loggedIn:!player,username:player?null:'Mort1',activeRooms:1,rooms:[{code,phase:'lobby',round:0}],capabilities:{quizOnly:false,quiz:1,remix:4,kidsMode:1}};
 const c=await browser.newContext({viewport,reducedMotion:reduced,...(smart?{userAgent:'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'}:{})});
 await c.addInitScript(({code,player,enabled})=>{
  sessionStorage.setItem('mortplash-host-session',player?'':'fixture-host-token');
  if(player)localStorage.setItem('mortplash-'+code,'fixture-player-token');
  localStorage.setItem('mortplash-credits',enabled?'on':'off');
  // Observe the real audio elements without replacing playback.
  const Original=window.Audio;window.__creditAudio=[];
  window.Audio=function(...args){const e=new Original(...args);window.__creditAudio.push(e);return e};
 },{code,player,enabled});
 let requests=0;
 await c.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===origin)return route.continue();
  if(url.pathname==='/functions/v1/mortplash-web'){
   const req=route.request();if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS'}});
   requests++;const data=req.postDataJSON();
   const response=data.action==='session'?session:data.action==='screen_link'?{screenToken:'a'.repeat(64)}:state(code,mode,currentPhase,!player,endedEarly);
   return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(response)});
  }
  return route.abort();
 });
 const p=await c.newPage();p.on('pageerror',e=>failures.push(e.message));
 await p.goto(origin+(player?'/play':smart?'/tv':'/host')+'?room='+code+(player?'':'#'+'a'.repeat(64)));
 await p.locator('main[data-phase="'+phase+'"]').waitFor();
 const finish=async(early=false)=>{currentPhase='finished';endedEarly=early;await p.evaluate(()=>window.dispatchEvent(new Event('online')));await p.locator('main[data-phase="finished"]').waitFor();};
 return {c,p,finish,count:()=>requests};
}
const dialog=p=>p.getByRole('dialog',{name:'Mortplash end credits'});
const skip=p=>dialog(p).getByRole('button',{name:'Skip credits'});
const activeAudio=p=>p.evaluate(()=>window.__creditAudio.filter(a=>!a.paused).map(a=>new URL(a.src).pathname.split('/').pop()));
const checkSkip=async(p)=>{
 const target=await skip(p).boundingBox(),view=p.viewportSize();assert.ok(target&&target.width>=44&&target.height>=44&&target.x>=0&&target.y>=0&&target.x+target.width<=view.width+1&&target.y+target.height<=view.height+1,JSON.stringify({target,view}));
};
await mkdir('qa',{recursive:true});
try{
 // Classic: real host route; preserved score hold, first-frame skip and
 // active music. No new API action for credits and no mobile dependency.
 const classic=await open();const p=classic.p;
 await p.mouse.click(10,10);await classic.finish();
 await p.getByRole('button',{name:'Skip credits'}).waitFor();assert.equal(await dialog(p).count(),0);
 await p.locator('.tv-leaderboard .scoreboard').waitFor();
 await dialog(p).waitFor({timeout:18000});await checkSkip(p);
 const selected=await p.locator('.mort-credits-credit span').allTextContents();
 assert.ok(selected.length>=60&&selected.length<=80&&selected.includes('Chief Mort Officer'));
 assert.ok((await p.locator('.mort-credits-credit strong').allTextContents()).every(v=>v==='Mort1'));
 assert.ok(selected.every(role=>roles.includes(role)));
 const audioReq=p.waitForFunction(()=>window.__creditAudio.some(a=>a.src.includes('mort1-credits.mp3')&&!a.paused),{},{timeout:8000});
 await audioReq;await p.waitForTimeout(800);
 assert.deepEqual(await activeAudio(p),['mort1-credits.mp3']);
 for(const [width,height] of [[320,568],[390,844],[430,932],[844,390],[768,768],[1280,720],[1920,1080]]){
  await p.setViewportSize({width,height});await checkSkip(p);assert.ok(await p.locator('.mort-credits-roll').evaluate(e=>getComputedStyle(e).animationName==='mort-credits-roll'));
  const layout=await p.locator('.mort-credits-roll').evaluate(el=>{
   const grid=el.querySelector('.mort-credits-departments'),cards=[...grid.children],rows=[...el.querySelectorAll('.mort-credits-credit')];
   return {duration:getComputedStyle(el).animationDuration,cols:getComputedStyle(grid).gridTemplateColumns.split(' ').length,rows:rows.map(r=>({w:r.clientWidth,scroll:r.scrollWidth,h:r.getBoundingClientRect().height})),cardWidth:cards[0].clientWidth,rollWidth:el.clientWidth,endingHeight:el.querySelector('.mort-credits-ending').getBoundingClientRect().height,coins:[...document.querySelectorAll('.credits-coin-rain>span')].filter(x=>getComputedStyle(x).display!=='none').length};
  });
  assert.equal(layout.duration,'78s');assert.equal(layout.cols,width<=700?1:2);
  assert.ok(layout.rows.every(r=>r.scroll<=r.w+1&&r.h>=30),JSON.stringify(layout));
  assert.ok(layout.cardWidth<=layout.rollWidth&&layout.endingHeight>=height-2);
  assert.equal(layout.coins,width<=700?6:12);
  if([320,390,1280,1920].includes(width)){
   await p.locator('.mort-credits-roll').evaluate(el=>el.getAnimations()[0].currentTime=2000);
   await p.screenshot({path:'qa/credits-'+width+'.png'});
   await p.locator('.mort-credits-roll').evaluate(el=>el.getAnimations()[0].currentTime=32_000);
   await p.screenshot({path:'qa/credits-mid-'+width+'.png'});
   // Freeze a frame near the end to verify the complete finale is centred.
   await p.locator('.mort-credits-roll').evaluate(el=>{el.getAnimations()[0].currentTime=70_000;for(const x of el.querySelectorAll('.credits-finale-content,.credits-coin-finale>span,.credits-finale-confetti>i'))for(const a of x.getAnimations())a.currentTime=68_000});
   const finale=await p.locator('.credits-finale-content').boundingBox();
   assert.ok(finale&&finale.y>=-1&&finale.y+finale.height<=height+1,JSON.stringify({finale,width,height}));
   await p.screenshot({path:'qa/credits-finale-'+width+'.png'});
   await p.locator('.mort-credits-roll').evaluate(el=>el.getAnimations()[0].currentTime=1000);
  }
 }
 // Pause while hidden then resume, without reselecting or restarting the roll.
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))});
 await p.waitForFunction(()=>getComputedStyle(document.querySelector('.mort-credits-roll')).animationPlayState==='paused');
 assert.equal(await p.locator('.credits-coin-rain>span').first().evaluate(e=>getComputedStyle(e).animationPlayState),'paused');
 await p.waitForFunction(()=>window.__creditAudio.every(a=>a.paused));
 await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
 await p.waitForFunction(()=>getComputedStyle(document.querySelector('.mort-credits-roll')).animationPlayState==='running');
 await skip(p).click();await dialog(p).waitFor({state:'detached'});await p.waitForTimeout(550);
 assert.deepEqual(await activeAudio(p),[]);
 await p.getByRole('link',{name:'Play again'}).waitFor();
 await p.reload();await p.locator('main[data-phase="finished"]').waitFor();assert.equal(await dialog(p).count(),0);
 await p.getByRole('link',{name:'Play again'}).click();await p.locator('.create-game-panel').waitFor();assert.ok(p.url().includes('create=1'));
 await classic.c.close();
 console.log('PASS Classic: score hold, 7 responsive skip placements, real MP3 playback, visibility pause, skip fade, no repeat after reload and new-room action');
 // Quiz Smart TV: skip during the score hold, manual replay, automatic end.
 const quiz=await open({code:'QUIZ',mode:'quiz',smart:true,viewport:{width:1920,height:1080}});
 await quiz.finish();await quiz.p.getByRole('button',{name:'Skip credits'}).click();assert.equal(await dialog(quiz.p).count(),0);
 await quiz.p.getByRole('button',{name:'View credits'}).click();await dialog(quiz.p).waitFor();await checkSkip(quiz.p);
 assert.equal(await quiz.p.locator('.credits-coin-rain>span').evaluateAll(es=>es.filter(e=>getComputedStyle(e).display!=='none').length),6);
 const second=await quiz.p.locator('.mort-credits-credit span').allTextContents();assert.notDeepEqual(second,selected);
 await quiz.p.locator('.mort-credits-roll').evaluate(el=>el.getAnimations()[0].finish());await dialog(quiz.p).waitFor({state:'detached'});
 await quiz.p.getByRole('link',{name:'Play again'}).click();await quiz.p.locator('.create-game-panel').waitFor();assert.equal(await quiz.p.locator('button[data-mode=quiz]').getAttribute('aria-pressed'),'true');
 await quiz.c.close();console.log('PASS Quiz Smart TV: immediate pre-roll skip, different role draw, manual view, natural end and same-mode new room');
 // Reduced motion: optional static scroll, keyboard Escape available.
 const reduce=await open({code:'REDU',mode:'classic',phase:'finished',reduced:'reduce',viewport:{width:320,height:568}});
 await reduce.p.getByRole('button',{name:'View credits'}).click();await dialog(reduce.p).waitFor();
 assert.equal(await reduce.p.locator('.mort-credits-roll').evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.equal(await reduce.p.locator('.mort-credits-scroll').evaluate(el=>getComputedStyle(el).overflowY),'auto');
 assert.equal(await reduce.p.locator('.credits-coin-rain').evaluate(el=>getComputedStyle(el).display),'none');
 await checkSkip(reduce.p);await reduce.p.keyboard.press('Escape');await dialog(reduce.p).waitFor({state:'detached'});await reduce.c.close();
 // Disabled / aborted / player phone: no forced overlay or music.
 const disabled=await open({code:'DISA',enabled:false});await disabled.finish();assert.equal(await dialog(disabled.p).count(),0);assert.equal(await disabled.p.getByRole('button',{name:'View credits'}).count(),0);await disabled.c.close();
 const aborted=await open({code:'ABRT'});await aborted.finish(true);assert.equal(await aborted.p.getByRole('button',{name:'Skip credits'}).count(),0);assert.equal(await aborted.p.getByRole('button',{name:'View credits'}).count(),0);await aborted.c.close();
 const phone=await open({code:'PHON',mode:'quiz',player:true,phase:'finished',viewport:{width:390,height:844}});
 assert.equal(await dialog(phone.p).count(),0);await phone.p.getByRole('button',{name:'View credits'}).click();await dialog(phone.p).waitFor();assert.equal(await phone.p.evaluate(()=>window.__creditAudio.some(a=>a.src.includes('mort1-credits.mp3'))),false);await skip(phone.p).click();await dialog(phone.p).waitFor({state:'detached'});await phone.c.close();
 // Preference from real host options, no backend changes.
 const pref=await open({code:'PREF'});await pref.p.getByRole('button',{name:'Start game'}).waitFor();await pref.p.locator('.host-menu summary').click();
 const option=pref.p.getByRole('switch',{name:'End credits'});assert.equal(await option.getAttribute('aria-checked'),'true');await option.click();assert.equal(await option.getAttribute('aria-checked'),'false');assert.equal(await pref.p.evaluate(()=>localStorage.getItem('mortplash-credits')),'off');
 await pref.finish();assert.equal(await pref.p.getByRole('button',{name:'Skip credits'}).count(),0);await pref.c.close();
 assert.deepEqual(failures,[]);console.log('PASS reduced motion, Escape, disabled/aborted/reopened rooms, silent player credits and persistent Options toggle');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}
