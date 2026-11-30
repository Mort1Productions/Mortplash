import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb,hash} from './local-db.mjs';
let db;
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try {
 const f=await createLocalDb({studio:true});db=f.db;const {call,host}=f;
 // Both patches must be safely repeatable against an upgraded installation.
 for(const file of ['minigame-bots-update.sql','highscores-update.sql'])await db.exec(await readFile('backend/'+file,'utf8'));
 const h=await host('TodoQA');
 const botRoom=ok(await call({action:'create',botCount:8},h)).code;
 await db.query('update mortplash_private.rooms set round=1 where code=$1',[botRoom]);
 await db.query('select mortplash_private.remix_mini_begin($1)',[botRoom]);
 const plan=async()=> (await db.query("select remix_data->'miniBotPlans' plans from mortplash_private.rooms where code=$1",[botRoom])).rows[0].plans;
 const first=await plan();assert.equal(Object.keys(first).length,8);
 assert.ok(new Set(Object.values(first).map(x=>JSON.stringify(x))).size>1,'Bots get different attempts');
 for(const events of Object.values(first)){
  let last={at:0,points:0,step:0,streak:0};
  for(const e of events){assert.ok(e.at>last.at&&e.at<=45000);assert.ok(e.points>=last.points&&e.points<=300);assert.ok([0,10,20,30].includes(e.points-last.points));assert.equal(e.step,last.step+1);last=e;}
 }
 await db.query('select mortplash_private.remix_tick($1)',[botRoom]);
 assert.ok((await db.query('select points from mortplash_private.remix_mini_scores where room_code=$1',[botRoom])).rows.every(r=>r.points===0),'No scores during countdown');
 await db.query("update mortplash_private.rooms set remix_data=jsonb_set(remix_data,'{miniStart}',to_jsonb(floor(extract(epoch from clock_timestamp())*1000)::bigint-12000)),deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+33000 where code=$1",[botRoom]);
 await db.query('select mortplash_private.remix_tick($1)',[botRoom]);
 const progress=await db.query('select points from mortplash_private.remix_mini_scores where room_code=$1',[botRoom]);assert.ok(new Set(progress.rows.map(p=>p.points)).size>1);
 assert.deepEqual(await plan(),first,'Polling never redraws luck');
 for(let i=0;i<5;i++)await db.query('select mortplash_private.remix_tick($1)',[botRoom]);
 assert.deepEqual(await plan(),first);
 const finish=Object.entries(first).flatMap(([id,es])=>es.filter(e=>e.points===300).map(e=>({...e,id}))).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))[0];
 await db.query("update mortplash_private.rooms set remix_data=jsonb_set(remix_data,'{miniStart}',to_jsonb(floor(extract(epoch from clock_timestamp())*1000)::bigint-45000)),deadline=0 where code=$1",[botRoom]);
 let state=ok(await call({action:'state',code:botRoom},h));assert.equal(state.room.phase,'mini_results');
 assert.equal(JSON.stringify(state).includes('miniBotPlans'),false);
 if(finish)assert.equal(state.mini.winner,finish.id);
 await db.query('select mortplash_private.remix_mini_begin($1)',[botRoom]);assert.notDeepEqual(await plan(),first,'A new minigame draws fresh performance');
 await db.query('delete from mortplash_private.rooms where code=$1',[botRoom]);

 const secrets=['a','b','c','d'].map(x=>x.repeat(64));
 async function complete({bonus=0,aborted=false,bots=0,names=['Player A','Player B','Player C','Player D']}={}){
  const code=ok(await call({action:'create',rounds:3,botCount:bots},h)).code,people=[];
  for(let i=0;i<4;i++){
   const join=ok(await call({action:'join',code,nickname:names[i],avatarId:i,highscoreKey:secrets[i],score:999999}));
   const auth={token:join.token};const own=ok(await call({action:'state',code},auth));people.push({...auth,id:own.me.id});
  }
  const bound=(await db.query('select highscore_profile from mortplash_private.players where room_code=$1 and not is_bot order by slot',[code])).rows;
  assert.deepEqual(bound.map(p=>p.highscore_profile).sort(),secrets.map(hash).sort());
  // A player cannot replace an already bound identity or bind somebody else's token.
  ok(await call({action:'state',code,highscoreKey:'f'.repeat(64)},people[0]));
  await call({action:'state',code,highscoreKey:'f'.repeat(64)},{token:'0'.repeat(64)});
  assert.equal((await db.query('select highscore_profile from mortplash_private.players where id=$1',[people[0].id])).rows[0].highscore_profile,hash(secrets[0]));
  ok(await call({action:'start',code},h));
  if(aborted){ok(await call({action:'finish',code},h));return {code,people};}
  // The final round uses the actual answering, voting, reveal and completion APIs.
  await db.query('select mortplash_private.remix_begin($1,3)',[code]);
  for(const p of people){const own=ok(await call({action:'state',code},p));for(const task of own.me.tasks??[])ok(await call({action:'answer',code,expectedRound:3,matchupId:task.id,lines:['Et svar','Et annet svar','Et siste svar']},p));}
  await db.query('update mortplash_private.rooms set deadline=0 where code=$1 and phase=$2',[code,'write']);
  for(let turn=0;turn<30;turn++){
   let s=ok(await call({action:'state',code},h));
   if(s.room.phase==='results'&&s.room.resultKind==='round')break;
   if(s.room.phase==='vote')for(const p of people){const own=ok(await call({action:'state',code},p));const answer=own.answers.find(a=>!a.isOwn);if(own.matchup?.canVote&&answer)ok(await call({action:'vote',code,expectedRound:3,matchupId:own.matchup.id,answerId:answer.id},p));}
   await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[code]);
  }
  for(let i=0;i<people.length;i++)await db.query('insert into mortplash_private.remix_mini_scores(room_code,player_id,points) values($1,$2,$3) on conflict(room_code,player_id) do update set points=excluded.points',[code,people[i].id,30+i*30+bonus]);
  // Bots may score higher, but they never occupy a human highscore slot.
  await db.query('insert into mortplash_private.remix_mini_scores(room_code,player_id,points) select $1,id,300 from mortplash_private.players where room_code=$1 and is_bot on conflict do nothing',[code]);
  await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[code]);
  const end=ok(await call({action:'state',code},h));assert.equal(end.room.phase,'finished');
  assert.equal(end.highscores.length,3);assert.ok(end.highscores.every(p=>!p.isBot&&p.score<999999));
  assert.ok(end.highscores.every((p,i,a)=>i===0||a[i-1].score>=p.score));
  assert.equal(JSON.stringify(end).includes('highscore_profile'),false);assert.equal(JSON.stringify(end).includes(hash(secrets[0])),false);
  for(const p of people){const actual=end.players.find(x=>x.id===p.id);const record=(await db.query('select score from mortplash_private.highscores where profile=$1',[hash(secrets[people.indexOf(p)])])).rows[0];assert.ok(record.score>=actual.score);}
  return {code,people,end};
 }
 const firstGame=await complete();const saved=(await db.query('select * from mortplash_private.highscores order by profile')).rows;
 const count=async()=> (await db.query('select count(*)::int n from mortplash_private.highscores')).rows[0].n;
 assert.equal(await count(),4);
 for(let i=0;i<3;i++)ok(await call({action:'state',code:firstGame.code},h));assert.equal(await count(),4);
 const aborted=await complete({aborted:true});assert.deepEqual((await db.query('select * from mortplash_private.highscores order by profile')).rows,saved);
 await db.query('delete from mortplash_private.rooms where code=$1',[aborted.code]);
 const improved=await complete({bonus:150,names:['New Name','Player B','Player C','Player D'],bots:4});assert.equal(await count(),4,'Same identities retain one best entry');
 const renamed=(await db.query('select nickname,score from mortplash_private.highscores where profile=$1',[hash(secrets[0])])).rows[0],old=saved.find(r=>r.profile===hash(secrets[0])),current=improved.end.players.find(p=>p.id===improved.people[0].id);
 assert.equal(renamed.score,Math.max(old.score,current.score));assert.equal(renamed.nickname,current.score>old.score?'New Name':old.nickname);
 assert.ok((await db.query('select * from mortplash_private.highscores')).rows.some(r=>r.score>saved.find(p=>p.profile===r.profile).score),'Better games replace previous records');
 await db.query('update mortplash_private.rooms set last_activity_at=0 where code=$1',[improved.code]);await db.query('select mortplash_private.cleanup_finished_rooms()');assert.equal(await count(),4,'Records survive room cleanup');
 const rights=(await db.query("select has_table_privilege('anon','mortplash_private.highscores','select') read,has_table_privilege('authenticated','mortplash_private.highscores','insert') write,has_function_privilege('anon','mortplash_private.top_highscores()','execute') rpc")).rows[0];assert.deepEqual(rights,{read:false,write:false,rpc:false});
 await db.exec('set role anon');await assert.rejects(()=>db.query('select * from mortplash_private.highscores'));await db.exec('reset role');
 console.log('PASS: fresh and varied bot plans, countdown, scoring limits, poll independence, first finisher; authenticated persistent profiles, natural completion, server scores, human-only top 3, best record/name update, abort exclusion, private identities, room-cleanup retention and denied direct access; repeatable migrations.');
} catch(e){console.error('TODO DB:',e.message,e.detail??'',e.where??'');process.exitCode=1;}
finally{await db?.close();}
