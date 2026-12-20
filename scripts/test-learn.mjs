import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
import {kidsTestMigration} from './kids-test-fixture.mjs';
const {db,call,host}=await createLocalDb({studio:true,current:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try{
 // The WASM fixture has no pgcrypto extension. Use a salted test-only
 // substitute to exercise authorization; verify real bcrypt during live migration.
 await db.exec(`create function extensions.gen_salt(text,integer) returns text language sql volatile as $$ select 'fixture:'||gen_random_uuid()::text $$;
 create or replace function extensions.crypt(text,text) returns text language sql immutable as $$ select split_part($2,'|',1)||'|'||md5($1||split_part($2,'|',1)) $$;
 grant execute on function extensions.gen_salt(text,integer) to service_role;`);
 await db.exec(await kidsTestMigration());
 await db.exec(await readFile('backend/anticipation-762.sql','utf8'));
 const migration=await readFile('backend/learn-770.sql','utf8');
 await db.exec(migration);await db.exec(migration);
 await db.exec(await readFile('backend/learn-780.sql','utf8'));
 const owner=await host('Mort1'),guest=await host('GuestFixture');
 const action=(action,data={},session={})=>call({action,...data},session);
 for(const s of [{},guest])for(const a of ['learn_admin_list','learn_admin_create','learn_admin_reset','learn_admin_enabled'])assert.equal((await action(a,{name:'Fake',password:'test00'},s)).status,403);
 assert.equal((await action('learn_state',{},owner)).status,401);
 assert.equal((await action('learn_login',{name:'Missing',password:'test00'})).status,401);
 let list=ok(await action('learn_admin_create',{name:'Child A',password:'first1'},owner)).profiles;
 const aId=list[0].id;
 list=ok(await action('learn_admin_create',{name:'Child B',password:'second2'},owner)).profiles;
 const bId=list.find(p=>p.name==='Child B').id;
 assert.equal((await action('learn_admin_create',{name:'child a',password:'first1'},owner)).status,409);
 assert.equal((await action('learn_login',{name:'Child A',password:'wrong1'})).status,401);
 const a=ok(await action('learn_login',{name:'child a',password:'first1'}));
 const b=ok(await action('learn_login',{name:'Child B',password:'second2'}));
 const as={token:a.learnToken},bs={token:b.learnToken};
 assert.equal(a.profile.id,aId);assert.equal(a.profile.unlocked,1);assert.equal(a.profile.avatar,0);assert.equal(b.profile.id,bId);
 assert.ok(!('answer' in a.question));assert.ok(!('correct' in a.question));
 assert.equal((await action('learn_avatar',{avatar:1},as)).status,403);
 const result=async()=> (await db.query('select answer,skill,prompt,options from mortplash_private.learn_profiles where id=$1',[aId])).rows[0];
 const answer=async (state,correct=true)=>{
  const expected=await result();
  assert.equal(state.question.options.length,4);assert.equal(new Set(state.question.options).size,4);assert.ok(state.question.options.includes(expected.answer));
  const choice=correct?expected.answer:state.question.options.find(x=>x!==expected.answer);
  return ok(await action('learn_answer',{questionId:state.question.id,choice,profileId:bId},as));
 };
 let st=a;
 for(let i=0;i<5;i++){
  const prev=st;st=await answer(st);assert.equal(st.profile.correct,i+1);assert.equal(st.question.correct,true);
  const dupe=ok(await action('learn_answer',{questionId:prev.question.id,choice:st.question.answer},as));assert.equal(dupe.profile.correct,i+1);
  if(i<4)st=ok(await action('learn_next',{questionId:st.question.id},as));
 }
 assert.equal(st.profile.unlocked,2);assert.equal(st.question.unlockedNow,1);assert.equal(st.profile.difficulty,2);
 assert.equal(ok(await action('learn_avatar',{avatar:1},as)).profile.avatar,1);
 assert.equal(ok(await action('learn_state',{},bs)).profile.correct,0);
 const secondDevice=ok(await action('learn_login',{name:'Child A',password:'first1'}));
 assert.equal(secondDevice.profile.correct,5);assert.equal(secondDevice.profile.avatar,1);assert.equal(secondDevice.question.id,st.question.id);
 const old=st.question.id;st=ok(await action('learn_next',{questionId:old},as));assert.notEqual(st.question.id,old);
 const dupeNext=ok(await action('learn_next',{questionId:old},as));assert.equal(st.question.id,dupeNext.question.id);
 const skill=(await result()).skill;st=await answer(st,false);assert.equal(st.profile.correct,5);assert.equal(st.question.correct,false);
 st=ok(await action('learn_next',{questionId:st.question.id},as));assert.equal((await result()).skill,skill);
 // Generate every skill at every allowed tier, check arithmetic and choices.
 for(let tier=1;tier<=3;tier++){
  await db.query('update mortplash_private.learn_profiles set difficulty=$2 where id=$1',[aId,tier]);
  for(let skill=1;skill<=(tier===1?5:tier===2?6:7);skill++){
   for(let i=0;i<14;i++){
    await db.query('select mortplash_private.learn_generate($1,$2)',[aId,skill]);const q=await result();
    assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);assert.ok(q.options.includes(q.answer));assert.ok(q.options.every(x=>x>=0&&x<=99));
    const nums=(q.prompt.match(/\d+/g)||[]).map(Number);
    const expect=skill===1||skill===4?nums[0]+nums[1]:skill===2?nums[0]-nums[1]:skill===3?nums[1]-nums[0]:skill===5?Math.max(...q.options):skill===6?2*nums[1]-nums[0]:10*nums[0]+nums[1];
    assert.equal(q.answer,expect,JSON.stringify(q));
   }
  }
 }
 st=ok(await action('learn_state',{},as));
 assert.equal(st.profile.coins,3750);
 assert.equal((await action('learn_settings',{age:10,subject:'math',questionId:st.question.id},as)).status,400);
 for(let age=5;age<=9;age++){
  for(const subject of ['english','math']){
   st=ok(await action('learn_settings',{age,subject,questionId:st.question.id},as));
   assert.equal(st.profile.subject,subject);assert.equal(st.profile.age,age);
   for(let i=0;i<20;i++){
    if(subject==='english'){
     assert.equal(new Set(st.question.labels).size,4);assert.ok(st.question.labels.every(Boolean));
    }else assert.equal(st.question.labels,null);
    const prompt=st.question.prompt;
    st=await answer(st,false);
    assert.equal(st.profile.coins,3750);
    st=ok(await action('learn_next',{questionId:st.question.id},as));
    if(subject==='english')assert.notEqual(st.question.prompt,prompt);
   }
  }
 }
 // Reset / disable invalidate all sessions and keep earned progress.
 ok(await action('learn_admin_reset',{id:aId,password:'newpass1'},owner));
 assert.equal((await action('learn_state',{},as)).status,401);
 assert.equal((await action('learn_state',{},{token:secondDevice.learnToken})).status,401);
 const re=ok(await action('learn_login',{name:'Child A',password:'newpass1'}));assert.equal(re.profile.correct,5);
 ok(await action('learn_admin_enabled',{id:aId,enabled:false},owner));
 assert.equal((await action('learn_state',{},{token:re.learnToken})).status,401);
 assert.equal((await action('learn_login',{name:'Child A',password:'newpass1'})).status,401);
 for(let i=0;i<8;i++)assert.equal((await action('learn_login',{name:'WrongName',password:'abcdef'},{clientIp:'limited'})).status,401);
 assert.equal((await action('learn_login',{name:'WrongName',password:'abcdef'},{clientIp:'limited'})).status,429);
 const quiz=ok(await call({action:'create',gameMode:'quiz',botCount:1},guest));assert.ok(quiz.code);
 assert.equal((await call({action:'create',gameMode:'learn'},guest)).status,403);
 const classic=ok(await call({action:'create',gameMode:'classic',botCount:3},owner));assert.ok(classic.code);
 assert.equal((await db.query("select has_table_privilege('anon','mortplash_private.learn_profiles','SELECT') as readable,has_function_privilege('authenticated','mortplash_private.learn_api(jsonb,text,text,text)','EXECUTE') as executable")).rows[0].readable,false);
 await db.exec(await readFile('backend/learn-790.sql','utf8'));
 await db.exec(await readFile('backend/learn-791.sql','utf8'));
 await db.exec(await readFile('backend/learn-792.sql','utf8'));
 assert.equal((await call({action:'learn_cards'},guest)).status,403);
 assert.equal((await call({action:'learn_state',id:aId},as)).status,403);
 assert.equal((await call({action:'learn_login'},owner)).status,400);
 assert.equal((await call({action:'learn_start',id:aId,age:7,categories:1},owner)).status,404);
 await db.query('update mortplash_private.learn_profiles set featured=true,enabled=true where id=$1',[aId]);
 const cards=ok(await call({action:'learn_cards'},owner)).profiles;
 assert.equal(cards.length,1);assert.equal(cards[0].coins,25);assert.equal(cards[0].correct,5);assert.equal(cards[0].avatar,1);assert.equal(cards[0].unlocked,2);
 for(const categories of [0,8])assert.equal((await call({action:'learn_start',id:aId,age:7,categories},owner)).status,400);
 for(let categories=1;categories<=7;categories++){
  let v=ok(await call({action:'learn_start',id:aId,age:8,categories},owner));
  for(let i=0;i<6;i++){
   const q=v.question;assert.ok(categories&(q.labels?q.reverse?4:2:1));
   const req={action:'learn_answer',id:aId,questionId:q.id,choice:(await result()).answer};
   const win=ok(await call(req,owner));assert.equal(win.profile.coins,v.profile.coins+5);
   assert.equal(ok(await call(req,owner)).profile.coins,win.profile.coins);
   v=ok(await call({action:'learn_next',id:aId,questionId:q.id},owner));
  }
 }
 // Validate every difficulty band in both translation directions, including
 // correct keys and same-band distractors; changing the slider must change the pool.
 const allNb=new Set(),allEn=new Set();
 for(let age=5;age<=9;age++){
  const {rows:words}=await db.query('select nb,en from mortplash_private.learn_vocabulary($1)',[age]);
  assert.equal(words.length,30);
  for(const word of words){assert.ok(!allNb.has(word.nb)&&!allEn.has(word.en));allNb.add(word.nb);allEn.add(word.en);}
  for(const category of [2,4]){
   const promptKey=category===2?'nb':'en',answerKey=category===2?'en':'nb';
   const mapping=new Map(words.map(w=>[w[promptKey],w[answerKey]])),answers=new Set(mapping.values());
   let v=ok(await call({action:'learn_start',id:aId,age,categories:category},owner));
   for(let i=0;i<35;i++){
    const q=v.question;assert.ok(mapping.has(q.prompt),JSON.stringify({age,category,q}));
    assert.equal(q.labels.length,4);assert.equal(new Set(q.labels).size,4);assert.ok(q.labels.every(a=>answers.has(a)));
    assert.equal(q.reverse,category===4);assert.ok(!('answer' in q));
    const trueChoice=(await result()).answer;assert.equal(q.labels[trueChoice-1],mapping.get(q.prompt));
    const wrongChoice=trueChoice%4+1;
    const got=ok(await call({action:'learn_answer',id:aId,questionId:q.id,choice:wrongChoice},owner));
    assert.equal(got.profile.coins,v.profile.coins);
    v=ok(await call({action:'learn_next',id:aId,questionId:q.id},owner));assert.notEqual(v.question.prompt,q.prompt);
   }
  }
 }
 assert.equal(allNb.size,150);assert.equal(allEn.size,150);
 assert.equal((await db.query("select has_function_privilege('anon','mortplash_private.learn_vocabulary(integer)','EXECUTE') as allowed")).rows[0].allowed,false);
 // 8.0: additive migration, no lost progress, separate exact review schedules.
 const before=ok(await call({action:'learn_state',id:aId},owner)).profile;
 const migration800=await readFile('backend/learn-800.sql','utf8');
 await db.exec(migration800);await db.exec(migration800);
 assert.equal((await call({action:'learn_state',id:aId},owner)).status,409);
 const after=ok(await call({learnVersion:8,action:'learn_state',id:aId},owner)).profile;
 for(const key of ['correct','attempts','avatar','coins','unlocked'])assert.equal(before[key],after[key]);
 const wordBank=new Set();
 for(let level=5;level<=9;level++){
  const {rows}=await db.query('select * from mortplash_private.learn_words_800($1)',[level]);
  assert.equal(rows.length,30);for(const w of rows){assert.ok(!wordBank.has(w.en));wordBank.add(w.en);}
  for(const advanced of [false,true]){
   const {rows:pool}=await db.query('select * from mortplash_private.learn_math_pool($1,$2)',[level,advanced]);
   assert.ok(pool.length>=25);assert.equal(new Set(pool.map(q=>q.key)).size,pool.length);
   assert.equal(pool.some(q=>[9,10].includes(q.skill)),advanced&&level>=8);
   for(const q of pool){
    assert.ok(q.answer>=0&&q.answer<=100);assert.ok(q.explanation);
    if(q.visual?.type==='clock')assert.equal(q.answer,q.visual.hour*2+q.visual.minute/30);
   }
  }
 }
 assert.equal(wordBank.size,150);
 const history=async()=> (await db.query('select * from mortplash_private.learn_practice_history where profile_id=$1 order by last_attempt',[aId])).rows;
 const read=async()=> (await db.query('select exercise_key,answer,exercise_category,question_id,skill from mortplash_private.learn_profiles where id=$1',[aId])).rows[0];
 let v=ok(await call({learnVersion:8,action:'learn_start',id:aId,age:7,categories:1,advanced:false,sessionLength:10},owner));
 const first=await read(); assert.ok(v.question.kind&&!('answer' in v.question)&&!('explanation' in v.question));
 let correctThisSession=0;
 for(let i=0;i<10;i++){
  const row=await read();if(i===3)assert.equal(row.exercise_key,first.exercise_key,'missed exact exercise should return after two other answers');
  const choice=i===0?v.question.options.find(x=>x!==row.answer):row.answer;
  if(i>0)correctThisSession++;
  const req={learnVersion:8,action:'learn_answer',id:aId,questionId:v.question.id,choice};
  const got=ok(await call(req,owner));
  assert.equal(got.session.answered,i+1);assert.equal(got.session.correct,correctThisSession);
  assert.equal(got.question.correct,i>0);assert.ok(got.question.explanation);
  const h=await history();assert.ok(h.some(h=>h.exercise_key===row.exercise_key));
  const duplicate=ok(await call(req,owner));assert.equal(duplicate.session.answered,i+1);assert.deepEqual(await history(),h);
  v=ok(await call({learnVersion:8,action:'learn_next',id:aId,questionId:got.question.id},owner));
  if(i<9)assert.notEqual(got.question.id,v.question.id);else assert.equal(got.question.id,v.question.id);
 }
 const done=v;v=ok(await call({learnVersion:8,action:'learn_continue',id:aId},owner));assert.equal(v.session.answered,0);assert.notEqual(v.question.id,done.question.id);
 const bHistory=(await db.query('select count(*)::int n from mortplash_private.learn_practice_history where profile_id=$1',[bId])).rows[0];assert.equal(bHistory.n,0);
 // Exercise retrieval on a later day and private authorization.
 await db.query('update mortplash_private.learn_profiles set featured=true,enabled=true where id=$1',[bId]);
 let bPractice=ok(await call({learnVersion:8,action:'learn_start',id:bId,age:7,categories:2},owner));
 const bKey=(await db.query('select exercise_key,answer from mortplash_private.learn_profiles where id=$1',[bId])).rows[0];
 bPractice=ok(await call({learnVersion:8,action:'learn_answer',id:bId,questionId:bPractice.question.id,choice:bPractice.question.options.find(x=>x!==bKey.answer)},owner));
 await db.query("update mortplash_private.learn_practice_history set due_at=now()-interval '1 day',due_attempt=99999 where profile_id=$1",[bId]);
 bPractice=ok(await call({learnVersion:8,action:'learn_next',id:bId,questionId:bPractice.question.id},owner));
 const bSecond=(await db.query('select exercise_key,answer from mortplash_private.learn_profiles where id=$1',[bId])).rows[0];
 assert.notEqual(bSecond.exercise_key,bKey.exercise_key);
 bPractice=ok(await call({learnVersion:8,action:'learn_answer',id:bId,questionId:bPractice.question.id,choice:bSecond.answer},owner));
 bPractice=ok(await call({learnVersion:8,action:'learn_next',id:bId,questionId:bPractice.question.id},owner));
 assert.equal((await db.query('select exercise_key from mortplash_private.learn_profiles where id=$1',[bId])).rows[0].exercise_key,bKey.exercise_key);

 assert.equal((await call({learnVersion:8,action:'learn_continue',id:aId},guest)).status,403);
 assert.equal((await db.query("select has_table_privilege('anon','mortplash_private.learn_practice_history','SELECT') as allowed")).rows[0].allowed,false);
 // Test all categories with exact keys and every generated answer has four unique choices.
 for(let level=5;level<=9;level++)for(const category of [1,2,4]){
  v=ok(await call({learnVersion:8,action:'learn_start',id:aId,age:level,categories:category,sessionLength:0},owner));
  for(let i=0;i<18;i++){
   const row=await read();assert.equal(row.exercise_category,category);assert.equal(v.question.options.length,4);assert.equal(new Set(v.question.options).size,4);assert.ok(v.question.options.includes(row.answer));
   assert.ok(!('answer' in v.question)&&!('explanation' in v.question));
   if(category===2)assert.ok(!('audio' in v.question));if(category===4)assert.ok(wordBank.has(v.question.audio));
   const got=ok(await call({learnVersion:8,action:'learn_answer',id:aId,questionId:v.question.id,choice:row.answer},owner));
   assert.ok(got.question.correct);assert.ok(got.question.explanation);if(category!==1)assert.ok(wordBank.has(got.question.audio));
   v=ok(await call({learnVersion:8,action:'learn_next',id:aId,questionId:v.question.id},owner));
  }
 }
 // Upgrade without modifying prior progress or historical schedules.
 const prior=ok(await call({learnVersion:8,action:'learn_state',id:aId},owner)).profile;
 const historyBefore=await history();
 const migration810=await readFile('backend/learn-810.sql','utf8');
 await db.exec(migration810);await db.exec(migration810);
 assert.equal((await call({learnVersion:8,action:'learn_state',id:aId},owner)).status,409);
 const current=ok(await call({learnVersion:9,action:'learn_state',id:aId},owner)).profile;
 for(const key of ['correct','attempts','avatar','coins','unlocked'])assert.equal(prior[key],current[key]);
 assert.deepEqual(await history(),historyBefore);
 const manifest=JSON.parse(await readFile('scripts/learn-picture-manifest.json','utf8'));
 assert.ok(manifest.pictures.length>=150&&manifest.pictures.length<=200);
 const {createHash}=await import('node:crypto');let bytes=0;
 for(const [level,nb,en,slug,path,sha] of manifest.pictures){
  const data=await readFile('public/learn-pictures/'+slug+'.svg');bytes+=data.length;
  assert.equal(createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex'),sha);
 }
 assert.ok(bytes<600000);
 for(let level=5;level<=9;level++){
  const {rows:bank}=await db.query('select * from mortplash_private.learn_picture_words($1)',[level]);
  assert.ok(bank.length>=30);
  for(const reading of (level<7?[1,2,3]:[1,2,3,4])){
   v=ok(await call({learnVersion:9,action:'learn_start',id:aId,age:level,categories:8,readingSkills:[reading],sessionLength:0},owner));
   for(let i=0;i<5;i++){
    const row=await read(),q=v.question;
    assert.equal(row.exercise_category,8);assert.equal(row.skill,reading);assert.equal(q.options.length,4);assert.equal(new Set(q.labels).size,4);
    assert.ok(!('answer' in q)&&!('audio' in q)&&!('explanation' in q));
    if(reading===2||reading===4){assert.equal(q.optionPictures.length,4);assert.equal(new Set(q.optionPictures).size,4);for(const pic of q.optionPictures)await readFile('public/learn-pictures/'+pic+'.svg');assert.ok(bank.some(w=>w.nb===q.labels[row.answer-1]&&w.picture===q.optionPictures[row.answer-1]));}
    else{assert.ok(q.visual.picture);await readFile('public/learn-pictures/'+q.visual.picture+'.svg');}
    const result=ok(await call({learnVersion:9,action:'learn_answer',id:aId,questionId:q.id,choice:row.answer},owner));assert.equal(result.question.correct,true);assert.ok(result.question.explanation);
    v=ok(await call({learnVersion:9,action:'learn_next',id:aId,questionId:q.id},owner));
   }
  }
 }
 for(const skill of [1,2,3,5,6,7,9,10,11,12,13,14]){
  v=ok(await call({learnVersion:9,action:'learn_start',id:aId,age:9,categories:1,advanced:true,mathSkills:[skill],sessionLength:0},owner));
  assert.equal((await read()).skill,skill);
 }
 assert.equal((await call({learnVersion:9,action:'learn_start',id:aId,age:5,categories:8,readingSkills:[4]},owner)).status,400);
 assert.equal((await call({learnVersion:9,action:'learn_start',id:aId,age:5,categories:1,mathSkills:[7]},owner)).status,400);
 assert.equal((await call({learnVersion:9,action:'learn_start',id:aId,age:5,categories:1,mathSkills:['1']},owner)).status,400);
 assert.equal((await call({learnVersion:9,action:'learn_cards'},guest)).status,403);
 v=ok(await call({learnVersion:9,action:'learn_start',id:aId,age:7,categories:15,mathSkills:[1],readingSkills:[2],sessionLength:0},owner));
 const seen=new Set();
 for(let i=0;i<8;i++){const row=await read();seen.add(row.exercise_category);assert.ok(!('audio' in v.question));ok(await call({learnVersion:9,action:'learn_answer',id:aId,questionId:v.question.id,choice:row.answer},owner));v=ok(await call({learnVersion:9,action:'learn_next',id:aId,questionId:v.question.id},owner));}
 assert.deepEqual(seen,new Set([1,2,4,8]));
 assert.deepEqual(v.profile.mathSkills,[1]);assert.deepEqual(v.profile.readingSkills,[2]);
 console.log('PASS 8.1: verified '+manifest.pictures.length+' official picture blobs, reading formats at five levels, exact review, individual skills, all subject rotation, no voice, and unchanged progress');
 console.log('PASS 8.0 private exact review, grade-two pools, pronunciation privacy, preserved progress, optional sessions, duplicate answers and profile isolation');
 console.log('PASS five distinct 30-word levels, both directions, valid distractors, correct keys and protected helper');
 console.log('PASS owner-only profile cards, all seven category selections and duplicate submissions');
 console.log('PASS Learn: private administration, scoped sessions, server-generated math, avatar unlocks, idempotence, reconnect, rate limit, and Classic/Quiz creation');
}finally{await db.close();}

