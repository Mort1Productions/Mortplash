import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
import {kidsTestMigration} from './kids-test-fixture.mjs';
const {db,call,host}=await createLocalDb({studio:true,current:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data};
const sql=async(q,args=[])=> (await db.query(q,args)).rows;
const expire=c=>sql('update mortplash_private.rooms set deadline=0 where code=$1',[c]);
const owner=await host('Mort1'),guest=await host('KidsQuizTest');
try{
 const existing=ok(await call({action:'create',gameMode:'classic',botCount:4,theme:'t10'},owner)).code;
 const before=await sql("select id,category,en,nb,correct,visibility from mortplash_private.quiz_questions order by id");
 const migration=await kidsTestMigration();
 await db.exec(migration); await db.exec(migration); // rerunnable
 assert.deepEqual(await sql("select id,category,en,nb,correct,visibility from mortplash_private.quiz_questions where id not like 'kids-quiz-%' order by id"),before);
 assert.equal(ok(await call({action:'state',code:existing},owner)).room.kidsMode,false);
 assert.equal(ok(await call({action:'session'},owner)).capabilities.kidsMode,1);
 // Existing Classic and a standard Quiz still use standard content.
 ok(await call({action:'start',code:existing},owner));await expire(existing);
 assert.equal(ok(await call({action:'state',code:existing},owner)).room.kidsMode,false);
 assert.equal((await sql("select count(*)::int n from mortplash_private.party_matchups where room_code=$1 and context?'kidsPrompt'",[existing]))[0].n,0);
 ok(await call({action:'finish',code:existing},owner));
 const normal=ok(await call({action:'create',gameMode:'quiz',botCount:4},guest)).code;
 ok(await call({action:'start',code:normal},guest));
 assert.equal((await sql("select count(*)::int n from mortplash_private.quiz_schedule where room_code=$1 and question_id like 'kids-%'",[normal]))[0].n,0);
 ok(await call({action:'finish',code:normal},guest));
 assert.equal((await call({action:'create',gameMode:'classic',kidsMode:true},guest)).status,403);
 assert.equal((await call({action:'create',gameMode:'quiz',kidsMode:'yes'},guest)).status,400);
 assert.equal((await call({action:'create',gameMode:'quiz',kidsMode:true,theme:'t19'},owner)).status,400);
 // Existing standard users retain unrestricted names, but enabling Kids fails closed.
 const unsafe=ok(await call({action:'create',gameMode:'quiz'},guest)).code;
 const existingName=ok(await call({action:'join',code:unsafe,nickname:'FUCK'}));
 assert.ok(existingName.token);
 assert.equal((await call({action:'set_kids',code:unsafe,enabled:true},guest)).status,409);
 assert.equal(ok(await call({action:'state',code:unsafe},guest)).room.kidsMode,false);
 ok(await call({action:'finish',code:unsafe},guest));
 // Full-size kids room: no repeated prompts, no fallback at 12 players.
 const large=ok(await call({action:'create',gameMode:'classic',kidsMode:true,botCount:12},owner)).code;
 ok(await call({action:'start',code:large},owner));await expire(large);ok(await call({action:'state',code:large},owner));
 const largeRows=await sql("select count(*)::int n,count(distinct context->>'kidsPrompt')::int unique from mortplash_private.party_matchups where room_code=$1 and round=1",[large]);assert.equal(largeRows[0].n,12);assert.equal(largeRows[0].unique,12);
 ok(await call({action:'finish',code:large},owner));
 // Kids lobby settings, scoped TV, inappropriate nickname, and full Classic game.
 for(const lang of ['en','nb']){
  const code=ok(await call({action:'create',gameMode:'classic',questionLanguage:lang,botCount:3},owner)).code;
  const join=ok(await call({action:'join',code,nickname:'Friendly Fox'}));
  const human={token:join.token};
  assert.equal((await call({action:'set_kids',code,enabled:true},human)).status,403);
  assert.equal((await call({action:'set_kids',code,enabled:true},guest)).status,401);
  ok(await call({action:'set_kids',code,enabled:true},owner));
  const tv=ok(await call({action:'screen_link',code},owner));
  const legacy=(await sql("select public.mortplash_web_api($1::jsonb,$2,$3,'legacy-test') result",[JSON.stringify({action:'state',code}),owner.hostToken,'']))[0].result;assert.equal(legacy.status,409);
  await sql("update mortplash_private.players set highscore_profile=repeat('c1',16)||md5(id::text) where room_code=$1 and not is_bot",[code]);
  assert.equal(ok(await call({action:'screen_state',code,screenToken:tv.screenToken})).room.kidsMode,true);
  assert.equal((await call({action:'set_theme',code,theme:'t19'},owner)).status,409);
  assert.equal((await call({action:'join',code,nickname:'FUCK'})).status,400);
  assert.equal((await call({action:'join',code,nickname:'F.u.c.k'})).status,400);
  ok(await call({action:'set_kids',code,enabled:false},owner));
  assert.equal(ok(await call({action:'state',code},human)).room.kidsMode,false);
  ok(await call({action:'set_kids',code,enabled:true},owner));
  ok(await call({action:'start',code},owner));
  assert.equal((await call({action:'set_kids',code,enabled:false},owner)).status,409);
  await expire(code);
  let s=ok(await call({action:'state',code},human));assert.equal(s.room.phase,'write');assert.equal(s.room.writeSeconds,105);
  let seenRounds=new Set(),minis=new Set(),steps=0;
  while(s.room.phase!=='finished'&&steps++<120){
   if(s.room.phase==='write'){
    seenRounds.add(s.room.round);
    const tasks=s.me.tasks??[];assert.ok(tasks.length);
    for(const task of tasks.filter(t=>!t.submitted)){
     const found=await sql("select p.en,p.nb from mortplash_private.party_matchups m join mortplash_private.kids_classic_prompts p on p.id=m.context->>'kidsPrompt' where m.id=$1",[task.id]);
     assert.equal(task.prompt,found[0][lang]);
     const req={action:'answer',code,expectedRound:s.room.round,matchupId:task.id,lines:Array(task.answerCount).fill('FUCK')};
     assert.equal((await call(req,human)).status,400);
     ok(await call({...req,lines:Array(task.answerCount).fill(lang==='nb'?'En glad potet':'A happy potato')},human));
    }
   }
   if(s.room.phase==='theme_roll'&&s.room.round===2)assert.ok(['t4','t6','t13'].includes(s.room.theme));
   if(s.room.phase==='mini'){assert.ok(['cat','milk'].includes(s.mini.kind));minis.add(s.mini.kind);}
   await expire(code);
   s=ok(await call({action:'state',code},human));assert.equal(s.room.kidsMode,true);
  }
  assert.equal(s.room.phase,'finished');assert.deepEqual([...seenRounds],[1,2,3]);
  assert.ok(minis.size>=1);
  assert.equal(s.highscores,undefined);assert.equal((await sql("select count(*)::int n from mortplash_private.highscores where profile like repeat('c1',16)||'%'"))[0].n,0);
  const all=await sql("select count(*)::int total,count(context->>'kidsPrompt')::int curated,count(distinct context->>'kidsPrompt')::int unique from mortplash_private.party_matchups where room_code=$1",[code]);
  assert.equal(all[0].total,all[0].curated);assert.equal(all[0].total,all[0].unique);
  const badBots=await sql("select count(*)::int n from mortplash_private.party_answers a join mortplash_private.players p on p.id=a.player_id where a.room_code=$1 and p.is_bot and exists(select 1 from jsonb_array_elements_text(a.lines) v where not mortplash_private.kids_text_ok(v))",[code]);assert.equal(badBots[0].n,0);
  console.log('PASS full Kids Classic '+lang+', '+steps+' transitions, moderation, safe themes & minigames, bot answers, no normal highscore.');
 }
 // Run existing full Quiz modifier suite against the kids pool, both languages, and
 // regular language to prove the original behavior remains unchanged after migration.
 const suite=await readFile('backend/test-quiz-modifiers-live.sql','utf8');
 for(const lang of ['en','nb']){
  let kids=suite.replaceAll("jsonb_build_object('action',","jsonb_build_object('flowVersion',4,'action',").replace("'gameMode','quiz','quizMods',mods,'questionLanguage','en'","'gameMode','quiz','kidsMode',true,'quizMods',mods,'questionLanguage','"+lang+"'")
   .replace("if i=15 then","assert (s->'room'->>'kidsMode')::boolean; assert exists(select 1 from mortplash_private.quiz_schedule where room_code=c and ordinal=i and question_id like 'kids-quiz-%');\n  if i=15 then")
   .replace("assert s->'room'->>'phase'='write',s::text;","assert s->'room'->>'phase'='write',s::text; assert (s->'quiz'->>'duration')::int=case when i>10 then 20 else 30 end;")
   .replace("assert jsonb_array_length(res->'data'->'room'->'quizMods')=6;","update mortplash_private.players set highscore_profile=repeat('c2',16)||md5(id::text) where room_code=c; assert jsonb_array_length(res->'data'->'room'->'quizMods')=6;")
   .replace("assert (select phase from mortplash_private.rooms where code=c)='finished';","assert (select phase from mortplash_private.rooms where code=c)='finished'; assert not exists(select 1 from mortplash_private.quiz_highscores where profile like repeat('c2',16)||'%');");
  await db.exec(kids);
  console.log('PASS all 15 Kids Quiz questions and six modifiers, '+lang+', extended timer, private answer keys.');
 }
 await db.exec(suite);console.log('PASS existing full standard Quiz modifier suite after Kids migration.');
 assert.equal((await sql("select has_table_privilege('anon','mortplash_private.kids_classic_prompts','select') as accessible"))[0].accessible,false);
}finally{await db.close();}
