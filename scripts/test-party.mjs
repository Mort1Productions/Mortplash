import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
let f;let checks=0,rounds=0;
function ok(r,status=200){checks++;assert.equal(r.status,status,JSON.stringify(r));return r.data;}
try{
 f=await createLocalDb({party:true});const {db,call,host}=f;
 async function make(count,maxRounds=3,language='nb'){const h=await host('Party'+count+'_'+maxRounds),code=ok(await call({action:'create',rounds:maxRounds,questionLanguage:language},h)).code,players=[];for(let i=0;i<count;i++){const p=ok(await call({action:'join',code,nickname:'Human'+i}));players.push({token:p.token});}return{code,h,players};}
 const state=async(r,p=r.h)=>ok(await call({action:'state',code:r.code},p));
 const expire=async r=>{await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[r.code]);return state(r);};
 for(const count of [3,4,5,6,7,8,9,10,11,12]){
  const r=await make(count,count===12?5:3,count%2?'nb':'en');let s=await state(r);const n=s.stats.players;
  assert.equal(s.stats.autoBots,count%2);assert.ok(s.players.find(p=>p.isVip&&!p.isBot));assert.ok(s.players.filter(p=>p.isBot).every(p=>/mort/i.test(p.nickname)));
  const link=ok(await call({action:'screen_link',code:r.code},r.h));
  ok(await call({action:'start',code:r.code},r.players[1]),403);
  ok(await call({action:'screen_start',code:r.code,screenToken:'bad'}),401);
  if(count%2)ok(await call({action:'start',code:r.code},r.players[0]));else ok(await call({action:'screen_start',code:r.code,screenToken:link.screenToken}));
  const prompts=new Set();let total=0,bonus=0;
  for(let round=1;round<=s.room.maxRounds;round++){
   s=await state(r);assert.equal(s.room.phase,'write');assert.equal(s.room.partyMode,true);assert.equal(s.room.questionText,null);assert.equal(s.matchups.length,0);assert.equal(s.answers.length,0);
   const final=round===s.room.maxRounds,duels=final?n/2:n;
   assert.equal(s.room.questionCount,duels);assert.equal(s.stats.writers,final?n:n*2);
   const tv=ok(await call({action:'screen_state',code:r.code,screenToken:link.screenToken}));assert.equal(tv.me,null);assert.equal(tv.room.questionText,null);assert.equal(tv.matchups.length,0);
   const countRows=(await db.query('select player_id,count(*)::int n from mortplash_private.party_writers where room_code=$1 and round=$2 group by player_id',[r.code,round])).rows;assert.ok(countRows.every(p=>p.n===(final?1:2)));
   for(const p of r.players){let own=await state(r,p);assert.equal(own.me.tasks.length,final?1:2);assert.equal(own.me.canPet,false);assert.ok(['panser','cat','hand','milk','shorts'].includes(own.me.minigame));
    ok(await call({action:'bonus',code:r.code,expectedRound:round,minigame:own.me.minigame},p),409);
    for(const task of own.me.tasks){assert.equal(task.answerCount,final?3:1);const lines=Array.from({length:task.answerCount},(_,i)=>'Svar '+i+' fra spiller');
     if(final){ok(await call({action:'answer',code:r.code,expectedRound:round,matchupId:task.id,lines:['only one']},p),400);}
     ok(await call({action:'answer',code:r.code,expectedRound:round,matchupId:task.id,lines},p));
     const same=await state(r,p);if(same.room.phase==='write'){ok(await call({action:'answer',code:r.code,expectedRound:round,matchupId:task.id,lines},p),409);}
    }
    own=await state(r,p);if(own.room.phase==='write'&&bonus===0){assert.equal(own.me.canPet,true);const req={action:'bonus',code:r.code,expectedRound:round,minigame:own.me.minigame,points:99999};assert.equal(ok(await call(req,p)).points,1);assert.equal(ok(await call(req,p)).points,1);for(let i=0;i<23;i++){await db.query('update mortplash_private.cat_points set last_pet_at=0 where room_code=$1',[r.code]);ok(await call(req,p));}assert.equal((await state(r,p)).me.catPoints,20);bonus=20;}
   }
   await db.query('update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+case when round=max_rounds then 110000 else 80000 end where code=$1 and phase=\'write\'',[r.code]);s=await state(r);
   assert.equal(s.room.phase,'vote');
   for(let q=1;q<=duels;q++){
    assert.equal(s.room.phase,'vote');assert.equal(s.room.questionNumber,q);assert.equal(s.answers.length,2);assert.ok(s.answers.every(a=>a.lines.length===(final?3:1)));
    for(const a of s.answers)for(const key of ['nickname','playerId','avatarId','votes','isBot'])assert.equal(key in a,false);
    const text=s.room.questionText;assert.ok(text);const promptKey=(final?'final:':'normal:')+text;assert.ok(!prompts.has(promptKey));prompts.add(promptKey);
    assert.equal(s.players.reduce((a,p)=>a+p.score,0),total+bonus);
    const mid=s.matchup.id;
    for(const p of r.players){const own=await state(r,p);assert.equal(own.me.tasks.length,0);if(own.room.phase==='results')continue;if(own.matchup.isContestant){assert.equal(own.me.canPet,true);ok(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},p),403);}else{ok(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},p));const after=await state(r,p);if(after.room.phase==='vote'){assert.equal(after.me.canPet,true);if(count===4&&round===1&&q===1){const earned=ok(await call({action:'bonus',code:r.code,expectedRound:round,minigame:after.me.minigame},p));bonus+=earned.points-after.me.catPoints;}assert.equal((await state(r,p)).players.reduce((a,p)=>a+p.score,0),total+bonus);ok(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},p),409);}}}
    await db.query('update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+35000 where code=$1 and phase=\'vote\'',[r.code]);s=await state(r);assert.equal(s.room.phase,'results');assert.equal(s.room.resultKind,'question');assert.equal(s.room.resultsRevealUntil-s.room.resultsStartedAt,10000);
    total+=(n-2)*(final?200:100);assert.equal(s.players.reduce((a,p)=>a+p.score,0),total+bonus);assert.ok(s.roundWinners.length>0);assert.ok(s.answers.every(a=>a.nickname));
    const early=await state(r);assert.equal(early.room.questionNumber,q);ok(await call({action:'next',code:r.code},r.h),409);
    s=await expire(r);
   }
   assert.equal(s.room.resultKind,'round');assert.equal(s.answers.length,final?n:2*n);assert.equal(s.matchups.length,duels);s=await expire(r);rounds++;
   assert.equal(s.room.phase,final?'finished':'write');
  }
  assert.equal(s.players.reduce((a,p)=>a+p.score,0),total+bonus);
 }
 // Timed-out answers safely show a skipped reveal, then continue to the next duel.
 const missing=await make(4);ok(await call({action:'start',code:missing.code},missing.players[0]));let s=await expire(missing);assert.equal(s.room.resultKind,'question');assert.equal(s.answers.length,0);s=await expire(missing);assert.equal(s.room.questionNumber,2);
 const g=(await db.query("select has_function_privilege('anon','mortplash_private.party_api(jsonb,text)','execute') api,has_table_privilege('authenticated','mortplash_private.party_answers','select') answers")).rows[0];assert.equal(g.api,false);assert.equal(g.answers,false);
 await db.exec(await readFile(new URL('../backend/party-update.sql',import.meta.url),'utf8'));
 console.log(`PASS: ${checks} API checks, ${rounds} full rounds for 3–12 humans, five-round twelve-player game, two private tasks each, simultaneous writing, anonymous duels, three-answer finale/double points, bonuses before and after voting, cap/rate guards, odd bots, VIP/TV start, deadlines, ten-second reveals, and repeatable private SQL.`);
}catch(e){console.error('PARTY TEST:',e.stack,e.where??'',e.position??'');process.exitCode=1;}finally{await f?.db.close();}
