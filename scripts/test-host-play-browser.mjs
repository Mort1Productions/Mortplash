// Actual Quiz API in isolated PostgreSQL, real built frontend in Chromium.
// All network requests stay in the fixture; no live credentials or rooms.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createLocalDb} from './local-db.mjs';
import {kidsTestMigration} from './kids-test-fixture.mjs';
const {db,call,host}=await createLocalDb({studio:true,current:true});
await db.exec(await kidsTestMigration());
await db.exec(await readFile('backend/anticipation-762.sql','utf8'));
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
const mods=['double','mystery','closest','streak','underdog','gamble'];
const root=path.resolve('dist/client');
const server=createServer(async(req,res)=>{
 try{
  const candidate=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(candidate!==root&&!candidate.startsWith(root+path.sep))throw Error('path');
  const file=(await stat(candidate)).isDirectory()?path.join(candidate,'index.html'):candidate;
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json','.woff':'font/woff'})[path.extname(file)]||'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE||'playwright');
const runtime=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(runtime?await runtime.executablePath():undefined),headless:true,args:runtime?runtime.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
const errors=[],requests=[];
const owner=await host('Mort1'),guest=await host('HostPlayFixture');
async function create(who,options={}){
 const {code}=ok(await call({action:'create',gameMode:'quiz',quizMods:mods,questionLanguage:'en',presentationVersion:1,...options},who));
 const screen=ok(await call({action:'screen_link',code},who)).screenToken;
 return {code,screen};
}
async function open(room,{who,smart=false,viewport={width:1280,height:720},playerToken}={}){
 const c=await browser.newContext({viewport,reducedMotion:'reduce',...(smart?{userAgent:'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'}:{})});
 await c.addInitScript(({hostToken,code,playerToken})=>{
  if(hostToken)sessionStorage.setItem('mortplash-host-session',hostToken);
  if(playerToken)localStorage.setItem('mortplash-'+code,playerToken);
 },{hostToken:who?.hostToken??'',code:room.code,playerToken:playerToken??''});
 await c.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===origin)return route.continue();
  if(url.pathname==='/functions/v1/mortplash-web'){
   const req=route.request();
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS'}});
   const body=req.postDataJSON(),headers=req.headers();
   const auth={hostToken:headers['x-mortplash-host']??'',token:(headers.authorization??'').replace(/^Bearer /,''),clientIp:'host-play-'+room.code};
   requests.push({code:body.code,action:body.action,player:!!auth.token,host:!!auth.hostToken,context:c});
   try{const r=await call(body,auth);return route.fulfill({status:r.status,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'},body:JSON.stringify(r.data)});}
   catch(e){errors.push(e.message);return route.fulfill({status:500,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({error:'Fixture error'})});}
  }
  return route.abort();
 });
 if(c.routeWebSocket)await c.routeWebSocket('**/*',ws=>ws.close());
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+(playerToken?'/play':smart?'/tv':'/host')+'?room='+room.code+(playerToken?'':'#'+room.screen));
 await p.locator('main[data-phase=lobby]').waitFor();
 return {p,c};
}
const refresh=p=>p.evaluate(()=>window.dispatchEvent(new Event('online')));
const playerState=(room,auth)=>call({action:'state',code:room.code},auth).then(ok);
const screenState=room=>call({action:'screen_state',code:room.code,screenToken:room.screen}).then(ok);
const expire=room=>db.query('update mortplash_private.rooms set deadline=0,action_open_at=0 where code=$1',[room.code]);
const openWindow=(room,duration)=>db.query('update mortplash_private.rooms set deadline=$2,action_open_at=$3 where code=$1',[room.code,Date.now()+duration*1000,Date.now()-100]);
const hostButton=p=>p.getByRole('button',{name:'Host & Play',exact:true});
const hostDialog=p=>p.getByRole('dialog',{name:'Host & Play'});
const activeButton=p=>p.getByRole('button',{name:'Host & Play — change avatar'});
const answerButtons=p=>p.locator('.quiz-option');
const phase=(p,value)=>p.locator('main[data-phase='+value+']').waitFor();
const rows=(q,args)=>db.query(q,args).then(r=>r.rows);
async function waitLock(p){await p.getByText('Answer locked in',{exact:true}).waitFor({timeout:12000});}
await mkdir('qa',{recursive:true});
try{
 const room=await create(owner,{botCount:1}),phoneToken=ok(await call({action:'join',code:room.code,nickname:'Other Human',avatarId:1})).token;
 const publicView=await open(room,{smart:true,viewport:{width:1920,height:1080}});
 assert.equal(await hostButton(publicView.p).count(),0,'Screen-link-only view must never offer host play');
 const phone=await open(room,{playerToken:phoneToken,viewport:{width:390,height:844}});
 assert.equal(await hostButton(phone.p).count(),0,'Player never sees a host-play button');
 const view=await open(room,{who:owner}),p=view.p;
 await hostButton(p).waitFor();
 // A pre-existing ordinary player token belongs to another human on this
 // device. Host & Play must not use or overwrite it.
 await p.evaluate(({code,token})=>localStorage.setItem('mortplash-'+code,token),{code:room.code,token:phoneToken});
 for(const [width,height] of [[320,568],[390,844],[430,932],[844,390],[768,768],[1280,720],[1920,1080]]){
  await p.setViewportSize({width,height});await hostButton(p).scrollIntoViewIfNeeded();
  const b=await hostButton(p).boundingBox(),s=await p.getByRole('button',{name:'Start game'}).boundingBox();
  assert.ok(b.width>=44&&b.height>=44&&b.x>=0&&b.x+b.width<=width+1&&s.width>=90,JSON.stringify({b,s,width}));
  assert.ok(b.x>=s.x+s.width-1,'Host play should sit beside Start game');
  if([390,1280,1920].includes(width))await p.screenshot({path:'qa/host-play-lobby-'+width+'.png'});
  await hostButton(p).click();await hostDialog(p).waitFor();
  const bounds=await hostDialog(p).boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=height+1,JSON.stringify({bounds,width,height}));
  assert.ok(await hostDialog(p).evaluate(e=>e.scrollWidth<=e.clientWidth+1),'No horizontal dialog overflow');
  if([390,1280].includes(width))await p.screenshot({path:'qa/host-play-dialog-'+width+'.png'});
  await p.getByRole('button',{name:'Close Host & Play'}).click();await hostDialog(p).waitFor({state:'detached'});
 }
 await hostButton(p).click();await hostDialog(p).getByRole('textbox',{name:'Nickname'}).fill('Host Tester');
 await hostDialog(p).getByRole('radio').nth(2).check();
 await hostDialog(p).getByRole('button',{name:'Join quiz'}).click();await activeButton(p).waitFor();
 const token=await p.evaluate(code=>localStorage.getItem('mortplash-host-player:Mort1:'+code),room.code);
 assert.match(token,/^[a-f0-9]{64}$/);assert.notEqual(token,phoneToken);
 assert.equal(await p.evaluate(code=>localStorage.getItem('mortplash-'+code),room.code),phoneToken);
 const auth={...owner,token};let snapshot=await playerState(room,auth),id=snapshot.me.id;
 assert.equal(snapshot.me.nickname,'Host Tester');assert.equal(snapshot.stats.players,3);assert.equal(snapshot.isHost,true);
 assert.equal((await screenState(room)).me,null);
 await p.reload();await activeButton(p).waitFor();assert.equal((await playerState(room,auth)).me.id,id);
 assert.ok(await p.locator('.lobby-player-list').getByText('Host Tester (you)',{exact:true}).isVisible());
 await activeButton(p).click();await p.getByRole('dialog',{name:'Your avatar'}).getByRole('radio').nth(4).check();
 await p.getByRole('button',{name:'Save avatar'}).click();await p.getByRole('dialog',{name:'Your avatar'}).waitFor({state:'detached'});
 assert.equal((await playerState(room,auth)).me.id,id);assert.equal((await playerState(room,auth)).stats.players,3);
 assert.equal(requests.filter(r=>r.context===view.c&&r.action==='join').length,1);
 console.log('PASS owner-only compact button, 7 layouts, cancel, actual join, isolated player token, reload, avatar change, no duplicate seat');
 // Real quiz, all 15 questions and all six modifiers, including a simulated
 // other phone plus a server-driven Mortbot. Advance clocks in the local DB
 // rather than waiting for every result animation.
 await p.setViewportSize({width:1280,height:720});
 await p.getByRole('button',{name:'Start game'}).click();await phase(p,'theme_roll');
 const seen=new Set();
 for(let ordinal=1;ordinal<=15;ordinal++){
  snapshot=await playerState(room,auth);
  if(snapshot.room.phase==='theme_roll'){await expire(room);snapshot=await playerState(room,auth);}
  if(snapshot.room.phase==='setup'){
   assert.equal(ordinal,15);assert.equal(snapshot.quiz.kind,'gamble');
   await openWindow(room,snapshot.quiz.duration);await refresh(p);await phase(p,'setup');
   await p.getByRole('button',{name:'10%',exact:true}).click();
   await p.getByRole('button',{name:'LOCK WAGER'}).click();
   await p.getByText(/Wager locked:/).waitFor();
   assert.notEqual((await playerState(room,auth)).quiz.wager,null);
   ok(await call({action:'quiz_wager',code:room.code,ordinal,wager:0},{token:phoneToken}));
   snapshot=await playerState(room,auth);if(snapshot.room.phase==='setup'){await expire(room);snapshot=await playerState(room,auth);}
  }
  assert.equal(snapshot.room.phase,'write',JSON.stringify(snapshot.room));assert.equal(snapshot.quiz.ordinal,ordinal);
  assert.equal('correct' in snapshot.quiz,false);
  const kind=snapshot.quiz.kind;seen.add(kind);
  if(ordinal===1){
   // Do not let a host bypass the shared anticipation window.
   await db.query('update mortplash_private.rooms set action_open_at=$2,deadline=$3 where code=$1',[room.code,Date.now()+30000,Date.now()+50000]);
   await refresh(p);await phase(p,'write');await answerButtons(p).first().waitFor();
   assert.ok(await answerButtons(p).first().isDisabled());
  }
  await openWindow(room,snapshot.quiz.duration);await refresh(p);await phase(p,'write');
  await p.locator('main[data-question="'+ordinal+'"]').waitFor();
  const correct=(await rows('select array_position(s.option_order,q.correct)-1 as choice,(q.en->>\'target\')::numeric as target from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions q on q.id=s.question_id where s.room_code=$1 and s.ordinal=$2',[room.code,ordinal]))[0];
  if(kind==='closest'){
   const input=p.getByRole('textbox',{name:'Your numerical guess'});await input.fill(String(correct.target));await p.getByRole('button',{name:'LOCK GUESS'}).click();
  }else{
   await answerButtons(p).nth(correct.choice).waitFor();
   if(ordinal===1){await p.getByRole('button',{name:/DOUBLE OR NOTHING/}).click();await p.screenshot({path:'qa/host-play-question.png'});}
   await answerButtons(p).nth(correct.choice).click();
  }
  await waitLock(p);
  const locked=await playerState(room,auth);assert.notEqual(locked.quiz.selected,null);assert.equal('correct' in locked.quiz,false);
  if(ordinal===1){
   // A public display has no personal choice and no active answers.
   await refresh(publicView.p);await phase(publicView.p,'write');
   assert.ok(await answerButtons(publicView.p).first().isDisabled());assert.equal(await publicView.p.locator('.quiz-option.chosen').count(),0);
   assert.equal((await screenState(room)).quiz.selected,null);
   assert.equal(await p.locator('.quiz-option.chosen').count(),0);
   await p.reload();await waitLock(p);assert.ok(await answerButtons(p).first().isDisabled());
   assert.equal(requests.filter(r=>r.context===view.c&&r.action==='quiz_answer').length,1);
   // Regular phone keeps the usual controls and answers independently.
   await refresh(phone.p);await phone.p.locator('.quiz-option').first().waitFor();
   await phone.p.locator('.quiz-option').nth(correct.choice).click();
   await phone.p.waitForFunction(()=>!!document.querySelector('.quiz-locked')||document.querySelector('main')?.dataset.phase==='results');
   assert.notEqual((await playerState(room,{token:phoneToken})).quiz.selected,null);
  }else{
   ok(await call({action:'quiz_answer',code:room.code,ordinal,...(kind==='closest'?{guess:String(correct.target)}:{choice:correct.choice})},{token:phoneToken}));
  }
  // End the question; bot wake/timeout is resolved by the normal server.
  snapshot=await playerState(room,auth);if(snapshot.room.phase==='write'){await expire(room);snapshot=await playerState(room,auth);}assert.equal(snapshot.room.phase,'results');
  if(kind!=='closest')assert.equal(snapshot.quiz.isCorrect,true);
  const personal=(await rows('select choice,points,doubled,guess from mortplash_private.quiz_answers where room_code=$1 and ordinal=$2 and player_id=$3',[room.code,ordinal,id]))[0];assert.ok(personal);
  if(ordinal===1){assert.equal(personal.doubled,true);assert.ok(personal.points>0);await refresh(p);await phase(p,'results');}
  if(kind==='closest')assert.equal(Number(personal.guess),Number(correct.target));
  await expire(room);snapshot=await playerState(room,auth);
 }
 assert.equal(snapshot.room.phase,'finished');await refresh(p);await phase(p,'finished');await p.getByRole('button',{name:'Skip credits'}).waitFor();
 await p.getByRole('button',{name:'Skip credits'}).click();assert.ok(await p.getByRole('link',{name:'Play again'}).isVisible());
 assert.ok(seen.has('closest')&&seen.has('mystery')&&seen.has('gamble')&&seen.has('underdog'));
 assert.equal((await rows('select count(*)::int as n from mortplash_private.quiz_answers where room_code=$1 and player_id=$2',[room.code,id]))[0].n,15);
 await view.c.close();await phone.c.close();await publicView.c.close();
 console.log('PASS all 15 answers, six modifiers, private selection, anticipation, normal phone and screen, real scores, credits and reload');
 // Quiz-only host on /tv; solo play, no phone required. Then full room and
 // Classic lobby with unchanged behaviour.
 const solo=await create(guest,{quizMods:[],botCount:0,kidsMode:true,questionLanguage:'nb'}),sv=await open(solo,{who:guest,smart:true,viewport:{width:390,height:844}});
 await hostButton(sv.p).click();await hostDialog(sv.p).getByRole('button',{name:'Join quiz'}).click();await activeButton(sv.p).waitFor();
 const soloToken=await sv.p.evaluate(code=>localStorage.getItem('mortplash-host-player:HostPlayFixture:'+code),solo.code);
 assert.equal((await playerState(solo,{...guest,token:soloToken})).stats.players,1);
 await sv.p.getByRole('button',{name:'Start game'}).click();await phase(sv.p,'theme_roll');await expire(solo);
 let s=await playerState(solo,{...guest,token:soloToken});await openWindow(solo,s.quiz.duration);await refresh(sv.p);await phase(sv.p,'write');
 await answerButtons(sv.p).first().click();await phase(sv.p,'results');
 await sv.c.close();ok(await call({action:'finish',code:solo.code},guest));
 const full=await create(guest,{botCount:12}),fv=await open(full,{who:guest});assert.ok(await hostButton(fv.p).isDisabled());await fv.c.close();ok(await call({action:'finish',code:full.code},guest));
 const classic=await create(owner,{gameMode:'classic',botCount:0}),cv=await open(classic,{who:owner});assert.equal(await hostButton(cv.p).count(),0);await cv.c.close();
 assert.deepEqual(errors,[]);
 console.log('PASS restricted Quiz host, solo Family Friendly in Norwegian, 12-player capacity, Classic unaffected');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));await db.close();}
