import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
let db,checks=0,completed=0;
const ok=(r,status=200)=>{assert.equal(r.status,status,JSON.stringify(r));checks++;return r.data;};
try{
 const x=await createLocalDb({flow:true});db=x.db;const {call,host}=x;
 async function make(humans,manual=0){const h=await host('FlowQA_'+humans+'_'+checks),code=ok(await call({action:'create',rounds:3,botCount:manual},h)).code,players=[];for(let i=0;i<humans;i++){const joined=ok(await call({action:'join',code,nickname:'Human'+i}));const p={token:joined.token};const s=ok(await call({action:'state',code},p));players.push({...p,id:s.me.id});}return{h,code,players};}
 const state=async(r,p=r.h)=>ok(await call({action:'state',code:r.code},p));
 async function expire(r){await db.query('update mortplash_private.rooms set deadline=0,results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-10001 where code=$1',[r.code]);return state(r);}
 for(const count of [3,4,5,6,7,8,9,10,11,12]){
  const r=await make(count),n=count+count%2;let s=await state(r),total=0,bonus=0;
  assert.equal(s.stats.autoBots,count%2);assert.equal(s.stats.players,n);assert.equal(s.stats.manualBots,0);
  assert.ok(s.players.filter(p=>p.isBot).every(p=>!/^Bot \d+$/.test(p.nickname)&&p.nickname.length<=18));
  assert.equal(s.players.find(p=>p.isVip).id,r.players[0].id);assert.equal(s.players.filter(p=>p.isVip).length,1);
  ok(await call({action:'start',code:r.code,expectedRound:0},r.players[1]),403);
  const screen=ok(await call({action:'screen_link',code:r.code},r.h));
  if(count===4){ok(await call({action:'screen_start',code:r.code,screenToken:'wrong'}),401);ok(await call({action:'screen_start',code:r.code,screenToken:screen.screenToken}));}
  else ok(await call({action:'start',code:r.code,expectedRound:0},r.players[0]));
  for(let round=1;round<=3;round++){
   for(let question=1;question<=n/2;question++){
    s=await state(r);assert.equal(s.room.phase,'write');assert.equal(s.room.round,round);assert.equal(s.room.questionNumber,question);assert.equal(s.room.questionOrdinal,(round-1)*n/2+question);assert.equal(s.matchups.length,1);assert.equal(s.stats.writers,2);assert.equal(s.answers.length,0);
    const mid=s.matchup.id,screenState=ok(await call({action:'screen_state',code:r.code,screenToken:screen.screenToken}));assert.equal(screenState.room.questionText,s.room.questionText);assert.equal(screenState.matchups.length,1);assert.equal(screenState.me,null);assert.equal(screenState.isHost,false);
    const members=(await db.query('select player_id from mortplash_private.matchup_players where matchup_id=$1',[mid])).rows.map(p=>p.player_id);assert.equal(members.length,2);
    const writers=r.players.filter(p=>members.includes(p.id)),outsiders=r.players.filter(p=>!members.includes(p.id));
    ok(await call({action:'answer',code:r.code,expectedRound:round,matchupId:mid,answer:'Outsider'},outsiders[0]),409);
    if(!(await state(r,outsiders[0])).me.answer)ok(await call({action:'pet',code:r.code,expectedRound:round,matchupId:mid},outsiders[0]),409);
    for(let i=0;i<writers.length;i++){
     const p=writers[i];ok(await call({action:'answer',code:r.code,expectedRound:round,matchupId:mid,answer:'Svar '+p.id},p));
     if(count===4&&round===1&&question===1&&i===0){
      let pet=ok(await call({action:'pet',code:r.code,expectedRound:round,matchupId:mid},p));assert.equal(pet.points,1);pet=ok(await call({action:'pet',code:r.code,expectedRound:round,matchupId:mid},p));assert.equal(pet.points,1,'Rapid clicks do not mint points');
      for(let j=0;j<25;j++){await db.query('update mortplash_private.cat_points set last_pet_at=0 where room_code=$1',[r.code]);pet=ok(await call({action:'pet',code:r.code,expectedRound:round,matchupId:mid,points:9999},p));}
      assert.equal(pet.points,20);bonus=20;
     }
    }
    await db.query('update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+80000 where code=$1',[r.code]);s=await state(r);assert.equal(s.room.phase,'vote');
    assert.equal(s.answers.length,2);for(const a of s.answers)for(const key of ['nickname','playerId','avatarId','votes','isBot'])assert.equal(key in a,false);
    const before=s.players.reduce((sum,p)=>sum+p.score,0);assert.equal(before,total+bonus);
    if(writers.length)ok(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},writers[0]),403);
    for(const [index,p] of outsiders.entries()){
     ok(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},p));
     if(index===0&&outsiders.length>1){ok(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},p),409);const partial=await state(r);assert.equal(partial.players.reduce((sum,p)=>sum+p.score,0),before,'Current votes do not reveal authors through scores');}
    }
    await db.query('update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+35000 where code=$1',[r.code]);s=await state(r);assert.equal(s.room.phase,'results');assert.equal(s.room.resultKind,'question');assert.ok(s.answers.every(a=>a.matchupId===mid));
    total+=(n-2)*100;assert.equal(s.players.reduce((sum,p)=>sum+p.score,0),total+bonus);assert.equal(s.room.resultsRevealUntil-s.room.resultsStartedAt,10000);
    ok(await call({action:'next',code:r.code,expectedRound:round},r.h),409);ok(await call({action:'finish',code:r.code},r.h),409);
    const early=await state(r);assert.equal(early.room.questionNumber,question);assert.equal(early.room.resultsStartedAt,s.room.resultsStartedAt);
    s=await expire(r);
   }
   assert.equal(s.room.resultKind,'round');assert.equal(s.room.phase,'results');assert.equal(s.answers.length,n);assert.equal(s.matchups.length,n/2);
   assert.ok(s.roundWinners.length>0);ok(await call({action:'finish',code:r.code},r.h),409);s=await expire(r);
   if(round<3){assert.equal(s.room.phase,'write');assert.equal(s.room.round,round+1);}else assert.equal(s.room.phase,'finished');
   completed++;
  }
  assert.equal(s.players.reduce((sum,p)=>sum+p.score,0),total+bonus);
  const invalid=(await db.query('select count(*)::int n from mortplash_private.votes v join mortplash_private.matchup_players mp on mp.matchup_id=v.matchup_id and mp.player_id=v.voter_id where v.room_code=$1',[r.code])).rows[0];assert.equal(invalid.n,0);
  ok(await call({action:'finish',code:r.code,screenToken:screen.screenToken}),401);
 }
 const capacity=await make(11);assert.equal((await state(capacity)).stats.autoBots,1);ok(await call({action:'join',code:capacity.code,nickname:'TwelfthHuman'}));assert.equal((await state(capacity)).stats.autoBots,0);assert.equal((await state(capacity)).stats.humans,12);ok(await call({action:'join',code:capacity.code,nickname:'Thirteenth'}),409);
 const mixed=await make(3,2);let s=await state(mixed);assert.equal(s.stats.players,6);assert.equal(s.stats.autoBots,1);ok(await call({action:'bots',code:mixed.code,count:1},mixed.h));s=await state(mixed);assert.equal(s.stats.players,4);assert.equal(s.stats.autoBots,0);assert.equal(s.stats.humans,3);assert.ok(s.players.some(p=>p.id===mixed.players[0].id&&p.isVip));
 const gateway=(await db.query("select value from mortplash_private.settings where key='web_gateway_key'")).rows[0].value;
 const classicHost=await host('ClassicCompat');const classic=async request=>ok((await db.query('select mortplash_private.classic_matchup_api($1::jsonb,$2) r',[JSON.stringify(request),gateway])).rows[0].r);
 const oldCode=(await classic({action:'create',host:'ClassicCompat',rounds:3})).code,oldPlayers=[];for(let i=0;i<4;i++)oldPlayers.push(await classic({action:'join',code:oldCode,nickname:'Classic'+i}));await classic({action:'start',code:oldCode,host:'ClassicCompat',expectedRound:0});const oldState=ok(await call({action:'state',code:oldCode},{token:oldPlayers[0].token}));assert.equal(oldState.room.flowMode,undefined,'Existing games retain the old rules');
 await db.exec(await readFile(new URL('../backend/question-flow-update.sql',import.meta.url),'utf8'));
 const grants=(await db.query("select has_function_privilege('anon','mortplash_private.question_flow_api(jsonb,text)','execute') api,has_table_privilege('authenticated','mortplash_private.cat_points','insert') cat")).rows[0];assert.equal(grants.api,false);assert.equal(grants.cat,false);
 console.log(`PASS: ${checks} API assertions; ${completed} full new-flow rounds for 3–12 humans; automatic parity/capacity, random bot names, VIP and TV start, one shared question, outsider-only voting, anonymity, ten-second automatic question/round transitions, cat eligibility/rate/cap/scoring, legacy-game routing and repeatable SQL.`);
}catch(e){console.error('Question flow failed:',e.message,e.where??'');process.exitCode=1;}finally{await db?.close();}
