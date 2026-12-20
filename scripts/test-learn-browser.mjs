import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createLocalDb} from './local-db.mjs';
import {kidsTestMigration} from './kids-test-fixture.mjs';
const {db,call,host}=await createLocalDb({studio:true,current:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
await db.exec(`create function extensions.gen_salt(text,integer) returns text language sql volatile as $$ select 'fixture:'||gen_random_uuid()::text $$;
 create or replace function extensions.crypt(text,text) returns text language sql immutable as $$ select split_part($2,'|',1)||'|'||md5($1||split_part($2,'|',1)) $$;`);
await db.exec(await kidsTestMigration());
await db.exec(await readFile('backend/anticipation-762.sql','utf8'));
await db.exec(await readFile('backend/learn-770.sql','utf8'));
await db.exec(await readFile('backend/learn-780.sql','utf8'));
const owner=await host('Mort1'),guest=await host('GuestFixture');
const child=ok(await call({action:'learn_admin_create',name:'Practice A',password:'fixture1'},owner)).profiles[0];
ok(await call({action:'learn_admin_create',name:'Practice B',password:'fixture2'},owner));
await db.exec(await readFile('backend/learn-790.sql','utf8'));
await db.exec(await readFile('backend/learn-791.sql','utf8'));
await db.exec(await readFile('backend/learn-792.sql','utf8'));
await db.exec(await readFile('backend/learn-800.sql','utf8'));
await db.exec(await readFile('backend/learn-810.sql','utf8'));
await db.exec('update mortplash_private.learn_profiles set featured=true');
const root=path.resolve('dist/client'),server=createServer(async(req,res)=>{
 try{let file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(file!==root&&!file.startsWith(root+path.sep))throw Error('bad path');if((await stat(file)).isDirectory())file=path.join(file,'index.html');res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg'})[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE||'playwright');
const runtime=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(runtime?await runtime.executablePath():undefined),headless:true,args:runtime?runtime.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
const pageErrors=[];
async function context(hostToken='',viewport={width:390,height:844}){
 const c=await browser.newContext({viewport,reducedMotion:'reduce'});
 await c.addInitScript(t=>{if(t)sessionStorage.setItem('mortplash-host-session',t);},hostToken);
 await c.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/functions/v1/mortplash-web'){
   const result=await call(req.postDataJSON(),{hostToken:req.headers()['x-mortplash-host']||'',token:(req.headers()['authorization']||'').replace(/^Bearer /,''),clientIp:'browser-fixture'});
   return route.fulfill({status:result.status,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(result.data)});
  }
  if(url.origin===origin)return route.continue();
  return route.abort();
 });
 const p=await c.newPage();p.on('pageerror',e=>pageErrors.push(e.message));return {c,p};
}
async function fit(p){
 const geometry=await p.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,buttons:[...document.querySelectorAll('.learn-answers button')].map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}))}));
 assert.ok(geometry.width<=geometry.viewport+2,JSON.stringify(geometry));assert.ok(geometry.buttons.every(b=>b.w>=44&&b.h>=44));
}
await mkdir('qa',{recursive:true});
try{
 const room=ok(await call({action:'create',gameMode:'quiz',botCount:1,kidsMode:true},owner)).code;
 const screen=ok(await call({action:'screen_link',code:room},owner)).screenToken;
 // Two rooms prevent the existing single-room auto-open from skipping creation.
 ok(await call({action:'create',gameMode:'quiz',botCount:0},owner));
 for(const [width,height] of [[320,568],[390,844],[430,932],[844,390],[768,768],[1280,720],[1920,1080]]){
  const sized=await context(owner.hostToken,{width,height}),page=sized.p;
  for(const [route,pair] of [['/host',['.host-toolbar-actions .compact-admin','.host-toolbar-actions .device-menu summary']],['/host?room='+room+'#'+screen,['.tv-menu-group .compact-admin','.tv-menu-group .host-menu summary']],['/tv?room='+room+'#'+screen,['.tv-menu-group .compact-admin','.tv-menu-group .host-menu summary']]]){
   await page.goto(origin+route);await page.locator(pair[0]).waitFor();console.log('Checking toolbar',route.split('?')[0],width);await page.locator(pair[1]).waitFor({timeout:5000});
   await page.locator('.language-symbol').waitFor();await page.locator('.family-symbol').waitFor();
   const a=await page.locator(pair[0]).boundingBox(),b=await page.locator(pair[1]).boundingBox();
   assert.ok(a&&b&&Math.abs(a.y-b.y)<3&&Math.abs(a.height-b.height)<3&&Math.max(a.x,b.x)-Math.min(a.x+a.width,b.x+b.width)<=12,JSON.stringify({route,width,a,b}));
   assert.ok([a,b].every(r=>r.x>=0&&r.x+r.width<=width+1&&r.width>=44&&r.height>=44),JSON.stringify({route,width,a,b}));
   assert.equal(await page.locator('.language-flag').count(),2);
   await page.waitForFunction(()=>[...document.querySelectorAll('.language-flag')].every(f=>f.naturalWidth&&f.width>=28&&f.height>=18));
   if(route==='/host'){
    assert.equal(await page.getByRole('heading',{name:'Create game',exact:true}).count(),0);
    assert.equal(await page.locator('.active-room-count').textContent(),'2/3');
    const status=await page.locator('.host-session-status').boundingBox(),count=await page.locator('.active-room-count').boundingBox();
    assert.ok(count&&status&&count.x+count.width<=status.x+status.width+1,JSON.stringify({width,status,count}));
    await page.emulateMedia({reducedMotion:'no-preference'});const tile=await page.locator('button[data-mode=learn]').evaluate(b=>{const s=getComputedStyle(b,'::before');return [s.backgroundImage,Number(s.opacity),s.animationName]});
    assert.ok(tile[0].includes('svg')&&tile[1]>=.35&&tile[2]!=='none',JSON.stringify(tile));await page.emulateMedia({reducedMotion:'reduce'});
   }
   for(const input of [page.getByRole('radio',{name:'English',exact:true}),page.getByRole('switch',{name:'Family Friendly'})]){const target=await input.boundingBox();assert.ok(target&&target.width>=44&&target.height>=44,JSON.stringify({route,width,target}));}
   assert.equal(await page.locator('.quiz-game-options button').count(),3);
   const lang=await page.locator('.compact-language-picker').boundingBox(),family=await page.locator('.kids-option').boundingBox();assert.ok(lang&&family&&lang.x+lang.width<=family.x+2&&Math.abs(lang.y-family.y)<3,JSON.stringify({route,width,lang,family}));
   await page.locator(pair[1]).click();
   const menu=await page.locator(route==='/host'?'.device-menu-panel':'.tv-tools').boundingBox();assert.ok(menu&&menu.x>=-1&&menu.x+menu.width<=width+1,JSON.stringify({route,width,menu}));
   await page.locator(pair[1]).click();
   if(route==='/host'&&[320,390,1280,1920].includes(width))await page.screenshot({path:'qa/host-toolbar-'+width+'.png',fullPage:true});
   if(route.startsWith('/tv')&&[320,390,1280,1920].includes(width))await page.screenshot({path:'qa/tv-toolbar-'+width+'.png',fullPage:true});
  }
  await sized.c.close();
 }
 console.log('PASS paired Options/Admin, visible vector language/family icons, horizontal settings and dropdown bounds across 21 host/TV layouts');
 const denied=await context(guest.hostToken);await denied.p.goto(origin+'/host');
 assert.equal(await denied.p.getByRole('button',{name:'Learn — locked'}).isDisabled(),true);await denied.c.close();
 const player=await context(owner.hostToken);const p=player.p;await p.goto(origin+'/host');
 const learn=()=>p.getByRole('button',{name:'Learn',exact:true}).click();
 await learn();await p.getByText('Practice A',{exact:true}).click();
 assert.equal(new URL(p.url()).pathname,'/host');
 assert.equal(await p.locator('.practice-cards button').count(),2);
 assert.equal(await p.locator('.lobby-option-row').isVisible(),false);
 const start=()=>p.getByRole('button',{name:'PLAY',exact:true}).click();
 for(const [width,height] of [[320,568],[390,844],[430,932],[844,390],[1280,720],[1920,1080]]){
  await p.setViewportSize({width,height});await fit(p);await p.screenshot({path:'qa/menu-'+width+'.png',fullPage:true});
 }
 await p.setViewportSize({width:390,height:844});
 await p.emulateMedia({reducedMotion:'no-preference'});
 const decor=p.locator('.lobby-decor[data-mode=learn]');
 assert.equal(await decor.isVisible(),true);
 assert.equal(await p.locator('.lobby-decor:not([data-mode=learn]):visible').count(),0);
 assert.equal(await decor.locator('>span:visible').count(),4);
 assert.equal(await decor.locator('>span').first().evaluate(el=>getComputedStyle(el).animationName),'lobby-decor-drift');
 await p.screenshot({path:'qa/learn-lobby-motion.png'});
 await start();
 await p.locator('.learn-answers').waitFor();
 assert.equal(await p.locator('.learn-progress-info b').innerText(),'5 riktige igjen!');
 const textures=await p.locator('.learn-answers button').evaluateAll(els=>els.map(el=>{const s=getComputedStyle(el,'::before');return {image:s.backgroundImage,animation:s.animationName,opacity:+s.opacity}}));
 assert.ok(textures.every(x=>x.image.includes('svg')&&x.animation==='mort-tile-drift'&&x.opacity>=.18),JSON.stringify(textures));
 for(let i=1;i<=5;i++){
  const answer=(await db.query('select answer,options from mortplash_private.learn_profiles where id=$1',[child.id])).rows[0];
  await p.locator('.learn-answers button').nth(answer.options.indexOf(answer.answer)).click();
  await p.getByText(i+' riktige',{exact:true}).waitFor();
  if(i===1){
   const canvas=p.locator('dialog.practice-dialog>canvas.mortcoin-flight-layer');
   await canvas.waitFor({state:'visible'});
   assert.equal(await p.locator('body>canvas.mortcoin-flight-layer').count(),0);
   await p.waitForFunction(()=>{const c=document.querySelector('dialog.practice-dialog>canvas.mortcoin-flight-layer');if(!c)return false;return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)});
   const revealed=await p.locator('.learn-answers button').evaluateAll(els=>els.map(el=>[el.className,getComputedStyle(el,'::before').animationName]));
   assert.ok(revealed.some(([cls,a])=>cls==='correct'&&a==='mort-correct-checker'));assert.ok(revealed.filter(([cls])=>cls!=='correct').every(([,a])=>a==='none'));
   await p.screenshot({path:'qa/learn-visible-coins.png'});
   await p.waitForFunction(()=>document.querySelector('.learn-coins b')?.textContent==='5');
   assert.equal(await p.getByRole('button',{name:'Neste',exact:true}).count(),0);
   await p.waitForFunction(()=>[...document.querySelectorAll('.learn-answers button')].every(b=>!b.disabled));
   assert.equal(await canvas.count(),0);await p.emulateMedia({reducedMotion:'reduce'});
  }else{
   assert.equal(await p.locator('canvas.mortcoin-flight-layer').count(),0);
  }
  if(i<5){await p.waitForFunction(()=>[...document.querySelectorAll('.learn-answers button')].every(b=>!b.disabled));}
 }
 await p.getByRole('dialog',{name:'Ny figur'}).waitFor();assert.equal(await p.locator('.learn-coins b').innerText(),'25');await p.screenshot({path:'qa/learn-unlock.png',fullPage:true});
 await p.getByRole('button',{name:'Bruk figuren'}).click();
 await p.waitForFunction(()=>document.querySelector('.learn-player .player-avatar')?.getAttribute('data-avatar-id')==='1');
 await p.waitForFunction(()=>[...document.querySelectorAll('.learn-answers button')].every(b=>!b.disabled));
 for(const [width,height] of [[320,568],[390,844],[430,932],[1280,720],[1920,1080]]){await p.setViewportSize({width,height});await fit(p);await p.screenshot({path:'qa/learn-'+width+'.png',fullPage:true});}
 await p.getByRole('button',{name:'Tilbake'}).click();
 assert.equal(await p.locator('.practice-cards .player-avatar').first().getAttribute('data-avatar-id'),'1');
 await p.getByRole('slider').press('End');
 await p.getByRole('button',{name:'English',exact:true}).click();await p.getByRole('button',{name:'Exercise options'}).click();await p.getByRole('checkbox',{name:'Norwegian to English'}).uncheck();await p.getByRole('button',{name:'Close exercise options'}).click();
 await p.getByRole('button',{name:'Maths'}).click();
 await start();await p.getByText('Hva heter dette på norsk?').waitFor();
 await p.locator('.learn-answers.words').waitFor();
 const row=(await db.query('select answer,labels from mortplash_private.learn_profiles where id=$1',[child.id])).rows[0];
 await p.locator('.learn-answers button').nth(row.answer%4).click();
 await p.locator('.mistake svg').waitFor();
 // Simulate a hidden tab during the reveal, using the local test document only.
 const questionId=(await db.query('select question_id from mortplash_private.learn_profiles where id=$1',[child.id])).rows[0].question_id;
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
 assert.equal(await p.locator('.correct').innerText(),row.labels[row.answer-1]);
 assert.equal(await p.locator('.learn-coins b').innerText(),'25');
 for(const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]){
  await p.setViewportSize({width,height});await fit(p);await p.screenshot({path:'qa/wrong-'+width+'.png',fullPage:true});
 }
 await p.waitForTimeout(2100);
 assert.equal((await db.query('select question_id from mortplash_private.learn_profiles where id=$1',[child.id])).rows[0].question_id,questionId);
 await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
 await p.waitForFunction(()=>[...document.querySelectorAll('.learn-answers button')].every(b=>!b.disabled));
 assert.notEqual((await db.query('select question_id from mortplash_private.learn_profiles where id=$1',[child.id])).rows[0].question_id,questionId);
 await p.getByRole('button',{name:'Tilbake'}).click();
 await p.reload();await learn();await p.getByText('Practice A',{exact:true}).click();
 assert.equal(await p.getByRole('slider').inputValue(),'9');
 assert.equal(await p.getByRole('button',{name:'English',exact:true}).getAttribute('aria-pressed'),'true');
 await start();await p.getByText('5 riktige',{exact:true}).waitFor();assert.equal(await p.locator('.learn-player .player-avatar').getAttribute('data-avatar-id'),'1');
 await p.getByRole('button',{name:'Mine figurer',exact:true}).click();await p.locator('.learn-avatar-grid').waitFor();assert.equal(await p.locator('.learn-avatar-choice').count(),28);assert.equal(await p.locator('.learn-avatar-choice:disabled').count(),26);
 await p.setViewportSize({width:320,height:568});await fit(p);await p.screenshot({path:'qa/learn-collection.png',fullPage:true});
 await p.locator('.learn-header button').first().click();await p.getByText('Practice B',{exact:true}).click();assert.equal(await p.getByRole('slider').inputValue(),'7');
 // Leave Learn mode and verify the original lobby animation returns.
 await p.locator('button[data-mode="quiz"]').click();
 assert.equal(await p.locator('.lobby-decor[data-mode=learn]').isVisible(),false);
 assert.equal(await p.locator('.lobby-decor[data-mode=quiz]').isVisible(),true);
 const gold=await p.locator('.lobby-wash[data-mode=quiz]').evaluate(el=>getComputedStyle(el).backgroundImage);
 assert.ok(gold.includes('149, 98, 12'),gold);
 await p.screenshot({path:'qa/quiz-gold-lobby.png'});
 await p.locator('button[data-mode="classic"]').click();
 const purple=await p.locator('.studio-backdrop>i').evaluate(el=>getComputedStyle(el).backgroundImage);
 assert.notEqual(purple,gold);
 await p.locator('button[data-mode="quiz"]').click();
 await p.getByRole('button',{name:'Learn',exact:true}).click();
 const green=await p.locator('.lobby-wash[data-mode=learn]').evaluate(el=>getComputedStyle(el).backgroundImage);
 assert.ok(green.includes('12, 92, 75'),green);
 // Practice a full short session with real server responses; visual items,
 // pronunciation assets and completion must work in a narrow mobile viewport.
 await p.getByText('Practice B',{exact:true}).click();
 // Due clock exercise guarantees a real server-generated visual question.
 await db.query("insert into mortplash_private.learn_practice_history(profile_id,level,category,exercise_key,streak,last_attempt,due_attempt,due_at) select id,7,1,'clock:3:1',0,0,0,now()-interval '1 day' from mortplash_private.learn_profiles where name=$1",['Practice B']);
 await p.getByRole('button',{name:'Exercise options'}).click();await p.getByRole('button',{name:'10 oppgaver',exact:true}).click();await p.getByRole('button',{name:'Close exercise options'}).click();
 await p.setViewportSize({width:390,height:844});
 await start();
 assert.equal(await p.locator('.learn-session-progress span').innerText(),'0/10');
 await p.locator('.learn-clock').waitFor();
 assert.ok((await p.locator('.learn-clock').boundingBox()).width>=100);
 assert.ok(await p.locator('.learn-answers.clock button').first().evaluate(b=>parseFloat(getComputedStyle(b).fontSize)>=25));
 await p.screenshot({path:'qa/learn-clock.png'});
 let visuals=0;
 for(let i=0;i<10;i++){
  const q=(await db.query('select answer,options,exercise_visual from mortplash_private.learn_profiles where name=$1',['Practice B'])).rows[0];
  if(q.exercise_visual){visuals++;await p.locator('.learn-question.has-visual').waitFor();}
  await p.locator('.learn-answers button').nth(q.options.indexOf(q.answer)).click();
  if(i===4){await p.getByRole('dialog',{name:'Ny figur'}).waitFor();await p.getByRole('button',{name:'Fortsett',exact:true}).click();}
  if(i<9)await p.waitForFunction(()=>[...document.querySelectorAll('.learn-answers button')].length===4&&[...document.querySelectorAll('.learn-answers button')].every(b=>!b.disabled));
 }
 await p.locator('.learn-session-done').waitFor();
 assert.ok((await p.locator('.learn-session-done').innerText()).includes('10 riktige av 10'));
 await p.screenshot({path:'qa/learn-session-done.png'});
 await p.getByRole('button',{name:'Øv litt til'}).click();
 await p.locator('.learn-answers button').first().waitFor();
 assert.equal(await p.locator('.learn-session-progress span').innerText(),'0/10');
 await p.getByRole('button',{name:'Tilbake',exact:true}).click();
 await p.getByRole('button',{name:'English',exact:true}).click();await p.getByRole('button',{name:'Exercise options'}).click();await p.getByRole('checkbox',{name:'Norwegian to English'}).uncheck();await p.getByRole('button',{name:'Close exercise options'}).click();await p.getByRole('button',{name:'Maths'}).click();
 await start();await p.getByText('Hva heter dette på norsk?').waitFor();
 assert.equal(await p.locator('.learn-speak').count(),0);
 await p.getByRole('button',{name:'Tilbake',exact:true}).click();
 await p.getByRole('button',{name:'Norwegian',exact:true}).click();await p.getByRole('button',{name:'English',exact:true}).click();
 await p.getByRole('slider').press('Home');
 await p.getByRole('button',{name:'Exercise options'}).click();
 await p.getByRole('checkbox',{name:'Picture → word'}).uncheck();await p.getByRole('checkbox',{name:'Missing letter'}).uncheck();await p.getByRole('button',{name:'Close exercise options'}).click();
 await start();await p.locator('.learn-answers.pictures').waitFor();
 await p.waitForFunction(()=>[...document.querySelectorAll('.learn-answers.pictures img')].every(e=>e.complete&&e.naturalWidth>0));
 assert.equal(await p.locator('.learn-answers.pictures img').count(),4);
 for(const [width,height] of [[320,568],[390,844],[430,932],[844,390],[1280,720],[1920,1080]]){await p.setViewportSize({width,height});await fit(p);await p.screenshot({path:'qa/learn-reading-'+width+'.png',fullPage:true});}
 console.log('PASS short session, continuation, visual questions ('+visuals+' in sampled session), no voice, reading picture choices on six viewport sizes');
 await p.getByRole('button',{name:'Tilbake',exact:true}).click();
 for(const [width,height] of [[320,568],[390,844],[430,932],[844,390],[1280,720],[1920,1080]]){
   await p.setViewportSize({width,height});await p.emulateMedia({reducedMotion:'reduce'});
   const rect=async()=>p.locator('.create-game-panel').boundingBox();
   const before=await rect();
   await p.locator('button[data-mode=classic]').click();const classic=await rect();
   await p.locator('button[data-mode=quiz]').click();const quiz=await rect();
   await p.getByRole('button',{name:'Learn',exact:true}).click();await p.getByText('Practice A',{exact:true}).waitFor();const learning=await rect();
   console.log('Menu dimensions',width,classic.height,quiz.height,learning.height);
   assert.ok(Math.abs(classic.height-quiz.height)<=2&&Math.abs(classic.height-learning.height)<=2,JSON.stringify({width,before,classic,quiz,learning}));
 }
 await p.setViewportSize({width:390,height:844});await p.emulateMedia({reducedMotion:'no-preference'});
 await p.locator('button[data-mode=classic]').click();await p.waitForTimeout(850);
 await p.locator('button[data-mode=quiz]').click();await p.waitForTimeout(270);
 const mid=await p.locator('.lobby-wash[data-mode=quiz]').evaluate(e=>+getComputedStyle(e).opacity);
 assert.ok(mid>0&&mid<1,'Gold opacity should interpolate: '+mid);
 await p.waitForTimeout(700);assert.equal(await p.locator('.lobby-wash[data-mode=quiz]').evaluate(e=>+getComputedStyle(e).opacity),1);
 console.log('PASS exact mode panel heights and gradual tint fade');
 await player.c.close();assert.deepEqual(pageErrors,[]);
 console.log('PASS Learn browser: Mort1-only entry, restricted host, profile cards, 5 answers, avatar reveal and selection, 5 viewports, reload, collection and profile switch ('+browser.version()+')');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));await db.close();}

