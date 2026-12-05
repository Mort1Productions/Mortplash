import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve('dist/client');await mkdir('qa',{recursive:true});
const server=createServer(async(req,res)=>{
 try{let p=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!p.startsWith(root+path.sep)&&p!==root)throw Error('Path');if((await stat(p)).isDirectory())p=path.join(p,'index.html');res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.mp3':'audio/mpeg','.webp':'image/webp'})[path.extname(p)]||'application/octet-stream'});res.end(await readFile(p));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const serverless=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(serverless?await serverless.executablePath():undefined),headless:true,args:serverless?serverless.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
function fixture({phase='results',n=6,lang='nb',winners=2}={}){
 const players=Array.from({length:n},(_,i)=>({id:'p'+i,slot:i,avatarId:i%8,nickname:['Mortadella','Lord Mort','LangtSpillernavn123'][i%3]+(i>2?i:''),isBot:i>3,score:1300-i*70,resultGain:i<winners?200:0}));
 const answers=players.slice(0,winners).map((p,i)=>({id:'a'+i,text:i?'Et svar med mange ord som fremdeles skal ha plass.':'Humlepung under sofaen.',lines:i?['En skrikende makuleringsmaskin.','Det var Renzo']:['Humlepung under sofaen.','En bitteliten hatt.'],playerId:p.id,nickname:p.nickname,avatarId:p.avatarId,slot:i,partnerName:'Hemmelig partner',votes:2,isBot:p.isBot,isOwn:false}));
 return {room:{code:'TEST',phase,round:phase==='write'?2:3,maxRounds:3,deadline:phase==='finished'?null:Date.now()+90000,resultsStartedAt:Date.now(),resultsRevealUntil:Date.now()+10000,remixMode:true,partyMode:true,flowMode:true,roundKind:phase==='write'?'partners':'duel',resultKind:'round',questionLanguage:lang,prompt:lang==='nb'?'Et elendig nytt slagord for Voldemort:':'A terrible new slogan for Voldemort:',theme:'t12',writeSeconds:90},players,answers,matchups:[],roundWinners:players.slice(0,winners).map(p=>({...p,score:200})),me:null,isHost:false,serverTime:Date.now(),canStart:true,stats:{players:n,bots:n-4,humans:4,answers:3,writers:n,votes:2},highscores:[{nickname:'Historiens beste',avatarId:6,score:4320,rounds:5,players:8,achievedAt:Date.now()},{nickname:'En annen rekord',avatarId:3,score:3210,rounds:3,players:12,achievedAt:Date.now()},{nickname:'Tredjeplassen',avatarId:2,score:2800,rounds:3,players:6,achievedAt:Date.now()}]};
}
async function open(s,{width=1280,height=720,lang='nb',realtime=false}={}){
 const c=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
 await c.addInitScript(lang=>{localStorage.setItem('mortplash-ui-language',lang);HTMLMediaElement.prototype.play=function(){return Promise.resolve();};},lang);
 await c.route('**/*',async route=>{const req=route.request(),url=new URL(req.url());if(realtime&&url.origin===origin&&url.pathname.includes('/assets/dist-'))return route.fulfill({contentType:'text/javascript',body:`export function createClient(){return {channel(){const c={on(_type,_filter,fn){window.__roomUpdated=fn;return c},subscribe(fn){window.__roomStatus=fn;fn('SUBSCRIBED');return c}};return c},removeChannel(){return Promise.resolve()}}}`});if(url.origin===origin)return route.continue();if(url.pathname==='/functions/v1/mortplash-web'){
  const a=req.postDataJSON()?.action;if(a==='screen_state')await route.request().frame().evaluate(()=>{window.__stateReads=(window.__stateReads||0)+1;(window.__readTimes??=[]).push(performance.now());});const data=a==='session'?{loggedIn:false,rooms:[],capabilities:{wordBank:false}}:{...s,serverTime:Date.now()};return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},body:JSON.stringify(data)});
 }return route.abort();});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/host?room=TEST#'+'a'.repeat(64));await p.locator('.royal-skip').click();await p.locator('.tv-status').waitFor({state:'attached'});return {c,p};
}
async function statusDoesNotOverlap(p){
 const round=await p.locator('.tv-round-marker').boundingBox(),code=await p.locator('.tv-status>strong').boundingBox();
 if(round&&code)assert.ok(round.x>code.x+code.width+20,'Round number follows room/player information rather than occupying the far left');
 const boxes=await p.locator('.tv-status>span').evaluateAll(es=>es.filter(e=>getComputedStyle(e).display!=='none').map(e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,r:b.right,b:b.bottom,text:e.textContent};}));
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert.ok(a.r<=b.x+1||b.r<=a.x+1||a.b<=b.y+1||b.b<=a.y+1,JSON.stringify({a,b}));}
}
try{
 const live=await open(fixture({phase:'write'}),{realtime:true});
 await live.p.waitForFunction(()=>typeof window.__roomStatus==='function');await live.p.waitForTimeout(600);
 const reads=()=>live.p.evaluate(()=>window.__stateReads||0),quiet=await reads();
 await live.p.waitForTimeout(5500);assert.equal(await reads(),quiet,'TV stops frequent reads while Realtime is connected');
 await live.p.evaluate(()=>{for(let i=0;i<50;i++)window.__roomUpdated();});await live.p.waitForTimeout(600);assert.equal(await reads(),quiet+1,'Realtime burst causes one state read');
 await live.p.evaluate(()=>window.__roomStatus('CHANNEL_ERROR'));const lost=await reads();await live.p.waitForTimeout(5500);assert.equal(await reads(),lost+1,'TV resumes fallback after disconnect '+JSON.stringify(await live.p.evaluate(()=>window.__readTimes)));await live.c.close();
 if(!process.env.MORTPLASH_SYNC_ONLY){
 for(const lang of ['nb','en'])for(const width of [390,1280,1920]){
  const {c,p}=await open(fixture({lang}),{width,height:width===390?844:1080,lang});
  await p.goto(origin+'/');await p.locator('.main-menu-shell').waitFor();
  const mainLogo=await p.locator('.main-menu-shell .animated-mort-logo').boundingBox();
  assert.ok(Math.abs(mainLogo.x+mainLogo.width/2-width/2)<2,'Main menu logo centred');
  await p.screenshot({path:`qa/menu-centred-${lang}-${width}.png`});
  await p.goto(origin+'/host');await p.locator('.royal-skip').click();
  await p.locator('.host-controller .game-tools .ui-language').waitFor();
  const hostLogo=await p.locator('.host-controller .topbar>.image-logo').boundingBox(),language=await p.locator('.host-controller .game-tools .ui-language').boundingBox();
  assert.ok(Math.abs(hostLogo.x+hostLogo.width/2-width/2)<2,'Host menu logo centred without shrinking');assert.equal(Math.round(hostLogo.width),205);
  assert.ok(Math.abs(language.x+language.width/2-width/2)<160,'Host language switch stays beside central menu controls');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal overflow');
  await p.screenshot({path:`qa/host-menu-centred-${lang}-${width}.png`});await c.close();
 }
 for(const lang of ['nb','en'])for(const [width,height] of [[1280,720],[1920,1080]]){
  const {c,p}=await open(fixture({lang}),{width,height,lang});await p.locator('.winning-answer').first().waitFor();await statusDoesNotOverlap(p);
  assert.equal(await p.getByRole('button',{name:/KJØR|LET.S GO/}).count(),0);
  for(const card of await p.locator('.winning-answer').all()){
   const face=card.locator('figcaption>.player-avatar'),a=await face.boundingBox(),b=await card.boundingBox(),text=await card.locator('blockquote').boundingBox();assert.ok(a.height>=100);assert.ok(a.x>b.x+b.width/2,'Face fills the right side');assert.ok(text.x+text.width<=a.x+4,'Answer stays clear of portrait');assert.equal(await face.locator('.avatar-portrait').evaluate(e=>getComputedStyle(e).transform),'matrix(-1, 0, 0, 1, 0, 0)');
  }
  await p.screenshot({path:`qa/todo-answers-${lang}-${width}.png`});await c.close();
  const final=await open(fixture({phase:'finished',n:12,lang}),{width,height,lang});await final.p.locator('.highscore-row').first().waitFor();await statusDoesNotOverlap(final.p);
  assert.equal(await final.p.locator('.scoreboard .score-row').count(),12);assert.equal(await final.p.locator('.highscore-row').count(),3);
  const board=await final.p.locator('.scoreboard').boundingBox(),records=await final.p.locator('.all-time-highscores').boundingBox();assert.ok(records.y>=board.y+board.height,'Records below final scores');
  await final.p.screenshot({path:`qa/todo-final-${lang}-${width}.png`,fullPage:true});
  const fit=await final.p.evaluate(()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,board:document.querySelector('.tv-leaderboard').getBoundingClientRect().toJSON()}));
  assert.ok(fit.scrollWidth<=width+1&&fit.scrollHeight<=height+2,'Twelve finalists and top 3 fit TV '+JSON.stringify(fit));
  await final.c.close();
 }
 for(const lang of ['nb','en']){
  const s=fixture({phase:'write',lang});const {c,p}=await open(s,{lang});await p.locator('.round-brand-intro').waitFor();assert.equal(await p.locator('.round-brand-intro button').count(),0);assert.equal(await p.locator('.round-auto-start,.round-brand-intro p').count(),0);await p.locator('.round-brand-intro').waitFor({state:'detached',timeout:4500});assert.ok(await p.locator('.party-tv-writing').isVisible());await c.close();
 }
 const empty=fixture({phase:'finished'});empty.highscores=[];empty.room.resultKind='question';const {c,p}=await open(empty);await p.locator('.highscore-empty').waitFor();assert.ok(await p.locator('.scoreboard').isVisible());await c.close();
 }
 assert.deepEqual(errors,[]);if(process.env.MORTPLASH_SYNC_ONLY)console.log('PASS: TV Realtime connection removes frequent requests; broadcasts coalesce; disconnect restores fallback.');else console.log('PASS: centred menu/host logos and language controls at mobile/desktop widths, TV status separation, large inward-facing portraits clear of answers, 12 finalists plus top 3 at 720p/1080p, both languages, empty records, and round intro advances without descriptions, automatic-start text or a button.');
}catch(e){console.error('TODO BROWSER:',e.message);process.exitCode=1;}
finally{await browser.close();await new Promise(r=>server.close(r));}
