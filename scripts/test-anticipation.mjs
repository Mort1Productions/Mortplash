import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
import {kidsTestMigration} from './kids-test-fixture.mjs';
const {db,call,host}=await createLocalDb({studio:true,current:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data};
const sql=async(q,args=[]) => (await db.query(q,args)).rows;
const owner=await host('Mort1'),guest=await host('AnticipationFixture');
const state=(code,who)=>call({action:'state',code},who).then(ok);
const expire=code=>sql('update mortplash_private.rooms set deadline=0,action_open_at=0 where code=$1',[code]);
const window=async(s,ms)=>{
 assert.ok(s.room.opensAt>0);assert.equal(s.room.deadline-s.room.opensAt,ms);
 // Model clocks directly to make early/late requests deterministic regardless
 // of test-machine speed; production code uses actual clock_timestamp().
 await sql('update mortplash_private.rooms set action_open_at=$2,deadline=$2::bigint+$3::bigint where code=$1',[s.room.code,Date.now()+30000,ms]);
};
const open=(code,ms)=>sql('update mortplash_private.rooms set action_open_at=$2,deadline=$2::bigint+$3::bigint where code=$1',[code,Date.now()-100,ms]);
try{
 await db.exec(await kidsTestMigration());
 const existing=ok(await call({action:'create',gameMode:'quiz',botCount:1},guest)).code;
 const migration=await readFile('backend/anticipation-762.sql','utf8');
 await db.exec(migration);await db.exec(migration);
 ok(await call({action:'start',code:existing},guest));await expire(existing);
 assert.ok(!(await state(existing,guest)).room.opensAt);
 ok(await call({action:'finish',code:existing},guest));
 // Every Quiz question, wager, modifier, speed score and reveal in both languages,
 // standard and family content. A real PGlite integration, not mocked game rules.
 const base=await readFile('backend/test-quiz-modifiers-live.sql','utf8');
 for(const [lang,kids] of [['en',false],['nb',true]]){
  let suite=base.replaceAll("jsonb_build_object('action',","jsonb_build_object('flowVersion',4,'action',")
   .replace("'gameMode','quiz','quizMods',mods,'questionLanguage','en'", "'gameMode','quiz','presentationVersion',1,'kidsMode',"+kids+",'quizMods',mods,'questionLanguage','"+lang+"'")
   .replace("prior:=mortplash_private.quiz_prior(c,ids[1],15);wager:=floor(prior*.3);",`
    assert (s->'room'->>'deadline')::bigint-(s->'room'->>'opensAt')::bigint=15000;
    update mortplash_private.rooms set action_open_at=floor(extract(epoch from clock_timestamp())*1000)::bigint+30000,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 where code=c;
    res:=public.mortplash_web_api(jsonb_build_object('flowVersion',4,'action','quiz_wager','code',c,'ordinal',15,'wager',0),'',tokens[1],'mods-test');assert res->>'status'='409',res::text;
    update mortplash_private.rooms set action_open_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-100,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+14900 where code=c;
    prior:=mortplash_private.quiz_prior(c,ids[1],15);wager:=floor(prior*.3);`)
   .replace("kind:=s->'quiz'->>'kind';",`
    assert (s->'room'->>'deadline')::bigint-(s->'room'->>'opensAt')::bigint=(s->'quiz'->>'duration')::bigint*1000,s::text;
    update mortplash_private.rooms set action_open_at=floor(extract(epoch from clock_timestamp())*1000)::bigint+30000,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+30000+(s->'quiz'->>'duration')::bigint*1000 where code=c;
    res:=public.mortplash_web_api(jsonb_build_object('flowVersion',4,'action','quiz_answer','code',c,'ordinal',i,'choice',0,'guess','123'),'',tokens[1],'mods-test');assert res->>'status'='409',res::text;
    assert not exists(select 1 from mortplash_private.quiz_answers where room_code=c and ordinal=i);
    update mortplash_private.rooms set action_open_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-100,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint-100+(s->'quiz'->>'duration')::bigint*1000 where code=c;
    kind:=s->'quiz'->>'kind';`)
   .replace("pts between 1500 and 2100","pts between 1970 and 2000");
  await db.exec(suite);
  console.log('PASS full Quiz, all modifiers, wager and answer rejection before open, retained speed points: '+lang+' family='+kids);
 }
 // Real Classic room with bot progression and player vote, both standard and family.
 for(const [lang,kids] of [['nb',false],['en',true]]){
  const code=ok(await call({action:'create',gameMode:'classic',presentationVersion:1,questionLanguage:lang,kidsMode:kids,botCount:3},owner)).code;
  const human={token:ok(await call({action:'join',code,nickname:'Friendly Fox'})).token};
  const tv=ok(await call({action:'screen_link',code},owner));ok(await call({action:'start',code},owner));await expire(code);
  let s=await state(code,human),seen=new Set(),steps=0,votes=0;
  while(s.room.phase!=='finished'&&steps++<100){
   if(s.room.phase==='write'){
    seen.add(s.room.round);
    const duration=(s.room.round===3?120000:90000)+(kids?15000:0);
    await window(s,duration);
    const screen=ok(await call({action:'screen_state',code,screenToken:tv.screenToken}));
    assert.equal(screen.room.deadline-screen.room.opensAt,duration);
    assert.equal(screen.stats.answers,0);
    const tasks=s.me.tasks.filter(t=>!t.submitted);
    for(const task of tasks){
     const req={action:'answer',code,expectedRound:s.room.round,matchupId:task.id,lines:Array(task.answerCount).fill((task.secret?task.secret+' ':'')+'Friendly answer')};
     assert.equal((await call(req,human)).status,409);
    }
    await open(code,duration);
    for(const task of tasks)ok(await call({action:'answer',code,expectedRound:s.room.round,matchupId:task.id,lines:Array(task.answerCount).fill((task.secret?task.secret+' ':'')+'Friendly answer')},human));
   }else if(s.room.phase==='vote'){
    await window(s,45000);
    if(s.matchup?.canVote){
     const answer=s.answers.find(a=>!a.isOwn);
     if(answer){
      const req={action:'vote',code,expectedRound:s.room.round,matchupId:s.matchup.id,answerId:answer.id};
      assert.equal((await call(req,human)).status,409);
      await open(code,45000);ok(await call(req,human));votes++;
     }
    }
   }else if(s.room.phase==='mini'){
    assert.equal(s.room.opensAt,null);
    assert.equal(s.room.deadline-s.mini.start,45000);
   }
   // If a human action moved the room forward, examine its next window first.
   const next=await state(code,human);
   if(next.room.phase!==s.room.phase||next.matchup?.id!==s.matchup?.id){s=next;continue;}
   await expire(code);s=await state(code,human);
  }
  assert.equal(s.room.phase,'finished');assert.deepEqual([...seen],[1,2,3]);assert.ok(votes>0);
  console.log('PASS full Classic: '+lang+' family='+kids+', '+steps+' stages, bot votes, minigame unaffected');
 }
 assert.equal((await sql("select has_function_privilege('anon','mortplash_private.arm_answer_window_762(text)','execute') as allowed"))[0].allowed,false);
}finally{await db.close();}
