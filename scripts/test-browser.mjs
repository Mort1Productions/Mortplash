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
try {
  const fresh=await context({uiLanguage:null}),entry=await fresh.newPage();await entry.goto(origin);
  await entry.getByRole('heading',{name:'Bli med',exact:true}).waitFor();
  assert.equal(await entry.locator('html').getAttribute('lang'),'nb');
  assert.equal(await entry.getByLabel('Kallenavn',{exact:true}).count(),1);
  assert.equal(await entry.getByText('Good friends.',{exact:false}).count(),0);
  assert.equal(await entry.locator('.decor').count(),0);
  assert.equal(await entry.locator('main').evaluate(el=>getComputedStyle(el,'::before').content),'none');
  await entry.screenshot({path:path.join(output,'norwegian-home.png')});
  await entry.getByLabel('Språk / Language').selectOption('en');await entry.getByRole('heading',{name:'Join game',exact:true}).waitFor();
  await entry.getByLabel('Språk / Language').selectOption('nb');await entry.reload();await entry.getByRole('heading',{name:'Bli med',exact:true}).waitFor();
  const soloHost=await host('SoloBotQA'),soloContext=await context({...soloHost,uiLanguage:null}),solo=await soloContext.newPage();
  await solo.goto(origin+'/host');await solo.getByRole('heading',{name:'Opprett spill',exact:true}).waitFor();
  assert.equal(await solo.getByRole('radio',{name:'Norsk (Bokmål)',exact:true}).isChecked(),true);
  for(let i=0;i<3;i++)await solo.getByRole('button',{name:'Flere boter',exact:true}).click();
  await solo.getByRole('button',{name:'Opprett rom',exact:true}).click();await solo.waitForURL(/room=[A-Z]{4}/);
  const soloCode=new URL(solo.url()).searchParams.get('room');
  await solo.getByLabel('Kallenavnet ditt',{exact:true}).fill('Solospiller');await solo.locator('.avatar-choice').first().click();await solo.getByRole('button',{name:'Bli med som spiller',exact:true}).click();
  await visible(solo,'Solospiller (deg)');assert.equal(await solo.locator('.player>.bot-label').count(),3);
  await solo.getByRole('button',{name:'Færre boter',exact:true}).click();await solo.waitForFunction(()=>document.querySelector('.bot-stepper output')?.textContent==='2');
  await solo.getByRole('button',{name:'Fyll opp til fire spillere',exact:true}).click();await solo.waitForFunction(()=>document.querySelectorAll('.player>.bot-label').length===3);
  await solo.screenshot({path:path.join(output,'norwegian-bot-lobby.png')});
  await solo.getByRole('button',{name:'Start spillet',exact:true}).click();await solo.getByLabel('Svaret ditt',{exact:true}).fill('En helt vanlig banan.');await solo.getByRole('button',{name:'Send svar',exact:true}).click();
  const soloBackground=await solo.locator('.ambient-gradient').evaluate(el=>getComputedStyle(el).backgroundImage);
  let reachedResults=false;
  for(let attempt=0;attempt<70;attempt++) {
    if(await solo.locator('.winner-celebration').count()){reachedResults=true;break;}
    const options=solo.locator('.answer-option:not(:disabled)');
    if(await options.count()) {
      assert.equal(await solo.locator('.answer-option .bot-label').count(),0);
      await options.first().click();await solo.getByRole('button',{name:'Stem',exact:true}).click();
    }
    await solo.waitForTimeout(500);
  }
  assert.ok(reachedResults,'Bots answer and vote automatically with one human');
  const soloResults=ok(await call({action:'state',code:soloCode},soloHost));assert.equal(soloResults.stats.bots,3);assert.equal(soloResults.stats.humans,1);
  assert.ok(soloResults.answers.filter(a=>a.isBot).every(a=>a.text.length>0&&a.text.length<=70));
  const revealObserved=await solo.evaluate(()=>window.__resultObservedAt);
  assert.equal(await solo.locator('.next-round').isDisabled(),true);
  const winningIds=soloResults.roundWinners.map(p=>p.id);
  const expectedWinningAnswers=soloResults.answers.filter(a=>winningIds.includes(a.playerId)).map(a=>a.text).sort();
  assert.deepEqual((await solo.locator('.winning-answer blockquote').allInnerTexts()).sort(),expectedWinningAnswers);
  const firstPoints=Number(await solo.locator('.winner-points .counting-number').innerText());
  await solo.waitForTimeout(1000);
  assert.ok(Number(await solo.locator('.winner-points .counting-number').innerText())>firstPoints,'Winner points count upwards');
  assert.equal(await solo.locator('.score-row[data-round-winner]').count(),soloResults.roundWinners.length);
  const botDisplay=ok(await call({action:'screen_link',code:soloCode},soloHost));
  const delayedTvContext=await context({tv:true,uiLanguage:null}),delayedTv=await delayedTvContext.newPage();
  await solo.waitForTimeout(1500);
  await delayedTv.emulateMedia({reducedMotion:'reduce'});
  await delayedTv.goto(`${origin}/screen?room=${soloCode}#${botDisplay.screenToken}`);
  await delayedTv.locator('.winning-answer').first().waitFor();const tvObserved=await delayedTv.evaluate(()=>window.__resultObservedAt);
  assert.equal(Number(await delayedTv.locator('.winner-points .counting-number').innerText()),soloResults.roundWinners[0].score,'Reduced motion shows final points immediately');
  assert.equal(await delayedTv.getByRole('button',{name:'Neste resultat',exact:true}).isDisabled(),true);
  await solo.waitForFunction(()=>[...document.querySelectorAll('.counting-number')].every(el=>Number(el.textContent)===Number(el.dataset.final)));
  assert.equal(await solo.locator('.winner-points .counting-number').innerText(),String(soloResults.roundWinners[0].score));
  await solo.locator('.winner-celebration').scrollIntoViewIfNeeded();await solo.screenshot({path:path.join(output,'norwegian-bot-results.png')});
  await solo.getByRole('button',{name:'Neste runde',exact:true}).click();assert.ok(Date.now()-revealObserved>=10000,'Host reveal lasts at least ten seconds from initial render');await phase(solo,2);
  assert.equal(await delayedTv.locator('main').getAttribute('data-phase'),'results','Late TV retains its own full reveal');
  await delayedTv.waitForFunction(()=>document.querySelector('main')?.dataset.phase==='write',{},{timeout:15000});assert.ok(Date.now()-tvObserved>=10000,'TV reveal lasts at least ten seconds');
  await delayedTvContext.close();
  assert.notEqual(await solo.locator('.ambient-gradient').evaluate(el=>getComputedStyle(el).backgroundImage),soloBackground);
  await solo.setViewportSize({width:320,height:640});assert.equal(await solo.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  ok(await call({action:'finish',code:soloCode},soloHost));
  const h=await host('BrowserQA'),hc=await context(h),hp=await hc.newPage();
  await hp.goto(origin+'/host');await hp.getByRole('radio',{name:'Norsk (Bokmål)',exact:true}).check();await hp.getByRole('button',{name:'5 rounds'}).click();await hp.getByRole('button',{name:'Create room'}).click();
  await hp.waitForURL(/room=[A-Z]{4}/);const code=new URL(hp.url()).searchParams.get('room');
  assert.equal(ok(await call({action:'state',code},h)).room.questionLanguage,'nb');
  await hp.getByRole('radio',{name:'English',exact:true}).check();await hp.waitForFunction(()=>document.querySelector('input[name="lobby-question-language"][value="en"]')?.checked);
  await hp.getByRole('radio',{name:'Norsk (Bokmål)',exact:true}).check();await hp.waitForFunction(()=>document.querySelector('input[name="lobby-question-language"][value="nb"]')?.checked);
  const players=[];
  for(let i=0;i<4;i++){const p=ok(await call({action:'join',code,nickname:['WaffleGoblin','CaptainOops','RoyalMess','WizardPoop'][i],avatarId:i}));players.push({token:p.token,nickname:p.nickname});}
  const pc=await context(),pp=await pc.newPage();await pp.goto(origin);
  await pp.getByText('4–12 players · Bots available',{exact:true}).waitFor();await pp.getByLabel('Nickname').fill('Quipster');
  await pp.locator('.avatar-choice').nth(3).click();await pp.getByLabel('Room code').fill(code);await pp.getByRole('button',{name:'Join game'}).click();
  await visible(pp,'Quipster (you)');players.push({token:await pp.evaluate(c=>localStorage.getItem('mortplash-'+c),code),nickname:'Quipster'});
  assert.match(await pp.locator('.question-language-status').innerText(),/Norsk/);
  await hp.getByRole('button',{name:'TV / share screen'}).click();const tvLink=await hp.getByRole('link',{name:'Open TV view'}).getAttribute('href');
  assert.ok(new URL(tvLink).hash.length===65);
  const tc=await context({tv:true}),tp=await tc.newPage();await tp.goto(tvLink);
  await visible(tp,'TV VIEW · READ ONLY');assert.equal(await tp.getByRole('button',{name:'Start game'}).count(),0);
  assert.match(await tp.locator('.tv-question-language').innerText(),/Norsk/);
  await tp.getByRole('button',{name:'Enable game sounds'}).click();
  await tp.screenshot({path:path.join(output,'tv-lobby.png')});
  await hp.reload();await hp.getByRole('button',{name:'Start game'}).click();await phase(pp,1);
  assert.ok(promptsNb.includes(await pp.locator('.prompt-card h2').innerText()));
  assert.equal(await hp.getByRole('radio',{name:'English',exact:true}).count(),0);
  await pp.getByLabel('Your answer').fill('I brought a very suspicious waffle.');await pp.getByRole('button',{name:'Send answer'}).click();
  await visible(pp,'Answer submitted!');
  const ideas=['A waffle-powered spaceship.','A mandatory nap for the entire planet.','An emergency glitter cannon.','A suspiciously polite raccoon.'];
  for(const [i,p] of players.slice(0,4).entries()){const s=ok(await call({action:'state',code},p));ok(await call({action:'answer',code,expectedRound:1,matchupId:s.me.matchupId,answer:ideas[i]},p));}
  let s=ok(await call({action:'state',code},players[0]));assert.equal(s.room.phase,'vote');
  const members=(await db.query('select player_id from mortplash_private.matchup_players where matchup_id=$1',[s.matchup.id])).rows.map(r=>r.player_id);
  for(const p of players)p.id=ok(await call({action:'state',code},p)).me.id;
  const contestant=players.find(p=>members.includes(p.id)),outsiders=players.filter(p=>!members.includes(p.id));
  const cc=await context({token:contestant.token,code}),cp=await cc.newPage();await cp.goto(origin+'/?room='+code);
  await visible(cp,'You’re in this matchup!');assert.equal(await cp.getByRole('button',{name:'Vote'}).count(),0);
  assert.ok(await cp.locator('.answer-option:disabled').count()>=2);
  const vc=await context({token:outsiders[0].token,code}),vp=await vc.newPage();await vp.goto(origin+'/?room='+code);
  await vp.locator('.answer-option').first().waitFor();assert.equal(await vp.locator('.answer-option .player-avatar').count(),0);
  assert.equal(await vp.locator('.prompt-card h2').innerText(),s.room.questionText);
  await vp.locator('.answer-option').first().click();await vp.getByRole('button',{name:'Vote'}).click();await visible(vp,'Vote submitted!');
  await tp.waitForFunction(()=>document.querySelector('.tv-answers')?.children.length>=2);assert.equal(await tp.locator('.prompt-card h2').innerText(),s.room.questionText);await tp.screenshot({path:path.join(output,'tv-voting.png')});
  for(const p of outsiders.slice(1))ok(await call({action:'vote',code,expectedRound:1,matchupId:s.matchup.id,answerId:s.answers[0].id},p));
  s=ok(await call({action:'state',code},players[0]));assert.equal(s.room.phase,'vote');
  await vp.waitForFunction(()=>!document.querySelector('.answer-selected'),null,{timeout:15000});
  assert.equal(await vp.getByRole('button',{name:'Vote'}).count(),0);
  const tonesBefore=await pp.evaluate(()=>window.__tones||0);
  for(const p of players){const personal=ok(await call({action:'state',code},p));if(personal.matchup?.canVote)ok(await call({action:'vote',code,expectedRound:1,matchupId:personal.matchup.id,answerId:personal.answers[0].id},p));}
  await pp.locator('.winner-celebration').waitFor({timeout:15000});await tp.locator('.winner-celebration').waitFor({timeout:15000});
  await pp.locator('.round-details>summary').click();
  assert.ok((await pp.locator('.matchup-result-group .prompt-card h2').allInnerTexts()).every(text=>promptsNb.includes(text)));
  await pp.locator('.winner-celebration').scrollIntoViewIfNeeded();await pp.screenshot({path:path.join(output,'phone-round-winner.png')});
  await tp.screenshot({path:path.join(output,'tv-round-winner.png')});
  assert.ok(await pp.evaluate(n=>(window.__tones||0)>n,tonesBefore),'Victory sound plays after a user gesture');
  assert.equal(await pp.locator('.winner-stamp').innerText(),'ROUND 1 WINNER');
  assert.equal(await pp.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await tp.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.ok(await tp.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+5),'TV winner overview fits without scrolling');
  await tp.getByRole('button',{name:'Pause result rotation'}).click();await tp.getByRole('button',{name:'Next result'}).click();
  await tp.locator('.tv-winner-reminder').waitFor();await tp.screenshot({path:path.join(output,'tv-matchup-result.png')});
  assert.ok(await tp.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+5),'TV matchup result fits without scrolling');
  await pp.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await pp.locator('.confetti').evaluate(el=>getComputedStyle(el).display),'none');
  assert.equal(await pp.locator('.ambient-gradient').evaluate(el=>getComputedStyle(el,'::before').animationName),'none');
  await pp.getByRole('button',{name:'Mute game sounds'}).click();
  const colors=[await pp.locator('.ambient-gradient').evaluate(el=>getComputedStyle(el).backgroundImage)];
  for(let round=2;round<=5;round++) {
    await db.query("update mortplash_private.rooms set results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-10001 where code=$1 and phase='results'",[code]);
    ok(await call({action:'next',code,expectedRound:round-1},h));await pp.reload();await phase(pp,round);
    colors.push(await pp.locator('.ambient-gradient').evaluate(el=>getComputedStyle(el).backgroundImage));
    assert.equal(await pp.locator('textarea').inputValue(),'');
    if(round===2){await pp.screenshot({path:path.join(output,'phone-new-round.png')});assert.equal(await pp.getByRole('button',{name:'Enable game sounds'}).count(),1);}
    ok(await call({action:'open_vote',code,expectedRound:round},h));
  }
  assert.equal(new Set(colors).size,5,'All five round backgrounds are different');
  await pp.setViewportSize({width:320,height:640});await pp.reload();await phase(pp,5);
  assert.equal(await pp.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  // Long answers and a full leaderboard must still fit on a 1080p TV.
  for(const count of [11,12]) {
    const stressCode=ok(await call({action:'create',rounds:3,questionLanguage:'en'},h)).code,stress=[];
    for(let i=0;i<count;i++)stress.push(ok(await call({action:'join',code:stressCode,nickname:`MischiefMaker_${String(i+1).padStart(2,'0')}`,avatarId:i%10})));
    const stv=ok(await call({action:'screen_link',code:stressCode},h));
    ok(await call({action:'start',code:stressCode,expectedRound:0},h));
    const longAnswer='A waffle-powered spaceship that only flies backwards, plays the banjo, and demands a tiny crown before every landing. '.repeat(2).slice(0,180);
    for(const p of stress){const personal=ok(await call({action:'state',code:stressCode},p));p.id=personal.me.id;ok(await call({action:'answer',code:stressCode,expectedRound:1,matchupId:personal.me.matchupId,answer:longAnswer},p));}
    await tp.goto(`${origin}/screen?room=${stressCode}#${stv.screenToken}`);await tp.locator('.tv-answers').waitFor();
    assert.match(await tp.locator('.tv-question-language').innerText(),/English/);assert.ok(prompts.includes(await tp.locator('.prompt-card h2').innerText()));
    assert.ok(await tp.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+5),`${count} players and full-length answers fit on a TV`);
    if(count===12) {
      for(;;){const active=ok(await call({action:'state',code:stressCode},stress[0]));if(active.room.phase!=='vote')break;for(const p of stress){const personal=ok(await call({action:'state',code:stressCode},p));if(personal.matchup?.id===active.matchup.id && personal.matchup.canVote)ok(await call({action:'vote',code:stressCode,expectedRound:1,matchupId:active.matchup.id,answerId:active.answers[0].id},p));}}
      await tp.locator('.winner-celebration').waitFor({timeout:15000});
      assert.equal(await tp.locator('.winning-answer').count(),6);
      assert.ok(await tp.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+5),'Twelve-player leaderboard and six joint winners fit on TV');
      await tp.screenshot({path:path.join(output,'tv-joint-winners.png')});
    }
  }
  assert.deepEqual(errors,[]);
  console.log(`PASS: ten-second host/TV reveals, late-TV buffering, actual winning answers, counting winner/leaderboard points, short bots; Norwegian default menus and questions, remembered English/Norwegian UI selection, optional bots, solo play, bot controls and labels, clean backgrounds, localized phones and TV using the unchanged gateway; joining, avatars, outsider voting, anonymous answers, winner effects and sound, mute, five round colors, reduced motion, 320px layout, 1920px TV layout, long answers and twelve-player results. ${intercepted} API requests handled by local PostgreSQL; live services untouched.`);
}catch(error){
  console.error(error.message);
  for(const [index,p] of browser.contexts().flatMap(c=>c.pages()).entries()){
    if(!p.isClosed()){await p.screenshot({path:path.join(output,`debug-${index}.png`),timeout:5000}).catch(()=>{});console.error('Page',index,(await p.locator('body').innerText().catch(()=>'' )).slice(0,900));}
  }
  throw error;
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));await db.close();}
