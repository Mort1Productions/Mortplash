import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
let f,checks=0;
function ok(r,status=200){checks++;assert.equal(r.status,status,JSON.stringify(r));return r.data;}
try{
 f=await createLocalDb({remix:true});const {db,call,host}=f;
 const state=(r,p=r.h)=>call({action:'state',code:r.code},p).then(ok);
 const expire=async r=>{await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[r.code]);return state(r);};
 async function make(count=4,name='Remix',language='nb'){const h=await host(name),code=ok(await call({action:'create',rounds:3,questionLanguage:language},h)).code,players=[];for(let i=0;i<count;i++){const p=ok(await call({action:'join',code,nickname:'Human'+i}));players.push({token:p.token});}for(const p of players)p.id=(await state({code,h},p)).me.id;return{h,code,players};}
 const r=await make();let s=await state(r);assert.equal(s.room.remixMode,true);assert.equal(s.room.questionLanguage,'nb');
 // Suggestions, moderation, ownership and snapshots.
 const suggestion={action:'suggest_word',code:r.code,content:'ostekomet',category:'noun',language:'nb'};
 ok(await call(suggestion,r.players[0]));ok(await call(suggestion,r.players[0]),409);ok(await call({...suggestion,content:'space banana',language:'en'},r.players[1]));
 ok(await call({action:'word_admin',code:r.code},r.players[0]),403);
 let admin=ok(await call({action:'word_admin',code:r.code},r.h));assert.equal(admin.words.length,2);assert.equal(admin.words[0].nickname,'Human1');
 ok(await call({action:'word_moderate',code:r.code,ids:admin.words.map(w=>w.id),status:'accepted'},r.h));
 ok(await call({action:'word_import',code:r.code,content:'danse\nrope\ndan se\n',category:'verb',language:'nb'},r.h));
 ok(await call({action:'remix_config',code:r.code,config:{bots:true,questions:true,frequency:'often',specials:['smuggle']}},r.h));
 const other=await make(4,'Other');admin=ok(await call({action:'word_admin',code:other.code},other.h));assert.equal(admin.words.length,0);
 ok(await call({action:'start',code:r.code},r.players[0]));s=await state(r);assert.equal(s.room.phase,'write');assert.equal(s.me,null);
 assert.equal((await state(r,r.players[0])).me.canPet,false);
 ok(await call({action:'bonus',code:r.code,expectedRound:1,minigame:'cat'},r.players[0]),409);
 // Complete ordinary first round with anonymous voting and ten-second reveals.
 async function writeAll(room){for(const p of room.players){const own=await state(room,p);for(const task of own.me.tasks.filter(t=>!t.submitted)){if(task.secret)ok(await call({action:'answer',code:room.code,expectedRound:own.room.round,matchupId:task.id,lines:['No secret here']},p),400);const lines=Array.from({length:task.answerCount},(_,i)=>(task.secret?task.secret.toUpperCase()+'! ':'')+'Svar '+i);ok(await call({action:'answer',code:room.code,expectedRound:own.room.round,matchupId:task.id,lines},p));}}return state(room);}
 async function voteAll(room){let current=await state(room);for(const p of room.players){let own=await state(room,p);for(let i=0;i<2;i++){if(own.room.phase!=='vote'||!own.matchup?.canVote||own.me.vote)break;const a=own.answers.find(a=>!a.isOwn&&!own.me.chosenAnswers.includes(a.id));if(!a)break;ok(await call({action:'vote',code:room.code,expectedRound:own.room.round,matchupId:own.matchup.id,answerId:a.id},p));own=await state(room,p);}}return state(room);}
 async function finishVotes(room){let current=await state(room);let loops=0;while(current.room.phase==='vote'||(current.room.phase==='results'&&current.room.resultKind==='question')){if(++loops>40)throw Error('Vote loop stalled');if(current.room.phase==='vote'){assert.ok(current.answers.every(a=>!('nickname'in a)));current=await voteAll(room);if(current.room.phase==='vote')current=await expire(room);}else{assert.equal(current.room.resultsRevealUntil-current.room.resultsStartedAt,10000);current=await expire(room);}}return current;}
 s=await writeAll(r);s=await finishVotes(r);assert.equal(s.room.resultKind,'round');s=await expire(r);assert.equal(s.room.phase,'mini');assert.equal(s.room.deadline-s.mini.start,45000);
 // Same game for every device. Server ignores arbitrary client points, verifies challenge/sequence/rate/cap.
 const ms=s.mini;assert.ok(['panser','cat','hand','milk','shorts'].includes(ms.kind));
 for(const p of r.players){const own=await state(r,p);assert.equal(own.mini.kind,ms.kind);assert.equal(own.mini.seed,ms.seed);}
 for(let step=0;step<10;step++){
  const target=25+(ms.seed+step*17)%51,period=360+(ms.seed+step*31)%360;
  let elapsed=3000;
  if(!['cat','milk'].includes(ms.kind)){const theta=Math.asin((target-50)/48);const cycle=Math.ceil((3000+ms.seed*13-period*theta)/(Math.PI*2*period));elapsed=period*(theta+cycle*Math.PI*2)-ms.seed*13;}
  await db.query("update mortplash_private.rooms set remix_data=jsonb_set(remix_data,'{miniStart}',to_jsonb(floor(extract(epoch from clock_timestamp())*1000-$2)::bigint)),deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 where code=$1",[r.code,elapsed]);await db.query('update mortplash_private.remix_mini_scores set last_at=0 where room_code=$1',[r.code]);
  const req={action:'mini_attempt',code:r.code,expectedRound:1,minigame:ms.kind,step,elapsed,zone:(ms.seed+step*7)%3,hold:target*(14+(ms.seed+step)%9),points:999999};
  const out=ok(await call(req,r.players[0]));assert.equal(out.award,30);assert.equal(out.points,(step+1)*30);if(step<9)ok(await call(req,r.players[0]),409);
 }
 s=await state(r);assert.equal(s.room.phase,'mini_results');assert.equal(s.mini.scores.find(p=>p.id===r.players[0].id).points,300);assert.equal(s.mini.winner,r.players[0].id);assert.equal(s.room.deadline-s.room.resultsStartedAt,10000);
 ok(await call({action:'finish',code:r.code},r.h),409);
 s=await expire(r);assert.equal(s.room.round,2);assert.equal(s.room.phase,'write');
 assert.equal((await db.query("select mortplash_private.remix_contains('Mort!','mort') yes,mortplash_private.remix_contains('Voldemort','mort') no")).rows[0].yes,true);assert.equal((await db.query("select mortplash_private.remix_contains('Voldemort','mort') no")).rows[0].no,false);assert.equal((await db.query("select mortplash_private.remix_contains('RØD!','rød') yes")).rows[0].yes,true);
 // Exercise every special round, including setup and two-vote rules.
 for(const kind of ['all','rewrite','partners','smuggle','comeback','reverse']){
  const room=await make(kind==='all'?12:4,'Special_'+kind,kind==='reverse'?'en':'nb');ok(await call({action:'start',code:room.code},room.players[0]));
  await db.query("update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('special',$2::text,'specialRound',2) where code=$1",[room.code,kind]);await db.query('select mortplash_private.remix_begin($1,2)',[room.code]);let st=await state(room);assert.equal(st.room.roundKind,kind);
  if(st.room.phase==='setup'){for(const p of room.players){const own=await state(room,p);if(own.me.canSetup)ok(await call({action:'setup',code:room.code,expectedRound:2,content:kind==='comeback'?'Det verste ved å være en ost':'En katt går inn i en bar …'},p));}st=await state(room);assert.equal(st.room.phase,'write');}
  st=await writeAll(room);
  if(st.room.phase==='shortlist'){const p=room.players.find(p=>p.id===st.players.find(p=>p.slot===0)?.id)??room.players[0];const chosen=room.players.find(p=>p.id===st.players[0].id);const trailer=(await db.query("select remix_data->>'trailer' id from mortplash_private.rooms where code=$1",[room.code])).rows[0].id;ok(await call({action:'shortlist',code:room.code,expectedRound:2,ids:st.answers.slice(0,2).map(a=>a.id)},room.players.find(p=>p.id===trailer)));st=await state(room);assert.equal(st.answers.length,2);}
  assert.equal(st.room.phase,'vote');assert.ok(st.answers.length>=2);if(kind==='all')assert.equal(st.answers.length,12);
  if(kind==='smuggle'){for(const p of room.players){const own=await state(room,p);assert.equal(own.answers.some(a=>'secret'in a),false);}}
  st=await finishVotes(room);assert.equal(st.room.resultKind,'round');assert.ok(st.players.some(p=>p.score>0));
  if(kind==='partners')assert.ok(st.answers.every(a=>a.partnerName));
  // Three-answer finale remains intact after the special round.
  st=await expire(room);assert.equal(st.room.finalRound,true);assert.equal(st.room.phase,'write');st=await writeAll(room);assert.ok(st.answers.every(a=>a.lines.length===3));st=await finishVotes(room);st=await expire(room);assert.equal(st.room.phase,'finished');
 }
 // Odd human counts exercise the new bot engine through a complete game.
 for(const count of [3,5,11]){const room=await make(count,'Odd_'+count);let st=await state(room);assert.equal(st.stats.autoBots,1);assert.ok(st.players.filter(p=>p.isBot).every(p=>/mort/i.test(p.nickname)));ok(await call({action:'start',code:room.code},room.players[0]));await db.query("update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('special',null) where code=$1",[room.code]);
  for(let round=1;round<=3;round++){await writeAll(room);await db.query("update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+case when round=max_rounds then 110000 else 80000 end where code=$1 and phase='write'",[room.code]);st=await finishVotes(room);assert.equal(st.room.resultKind,'round');st=await expire(room);if(st.room.phase==='mini'){st=await expire(room);assert.equal(st.room.phase,'mini_results');st=await expire(room);}assert.equal(st.room.phase,round===3?'finished':'write');}
 }
 // One human with bots: repeated polling cannot give bots extra favourite votes.
 for(const kind of ['all','partners']){const room=await make(1,'BotSpecial_'+kind);ok(await call({action:'bots',code:room.code,count:3},room.h));ok(await call({action:'start',code:room.code},room.players[0]));await db.query("update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('special',$2::text,'specialRound',2) where code=$1",[room.code,kind]);await db.query('select mortplash_private.remix_begin($1,2)',[room.code]);if(kind==='partners')ok(await call({action:'setup',code:room.code,expectedRound:2,content:'En katt i en bar …'},room.players[0]));await writeAll(room);await db.query("update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+80000 where code=$1 and phase='write'",[room.code]);let st=await state(room);assert.equal(st.room.phase,'vote');await db.query("update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+35000 where code=$1 and phase='vote'",[room.code]);for(let i=0;i<8;i++)st=await state(room);const counts=(await db.query('select voter_id,count(*)::integer n from mortplash_private.remix_votes where matchup_id=$1 group by voter_id',[st.matchup.id])).rows;assert.ok(counts.every(v=>v.n<=(kind==='all'?2:1)));}
 // Rotation exhausts five games and never repeats at the boundary.
 const rotation=await make(4,'Rotation');ok(await call({action:'start',code:rotation.code},rotation.players[0]));const seen=[];for(let i=0;i<11;i++){await db.query('select mortplash_private.remix_mini_begin($1)',[rotation.code]);const st=await state(rotation);seen.push(st.mini.kind);if(i)assert.notEqual(seen[i],seen[i-1]);}assert.equal(new Set(seen.slice(0,5)).size,5);assert.equal(new Set(seen.slice(5,10)).size,5);
 const g=(await db.query("select has_function_privilege('anon','mortplash_private.remix_api(jsonb,text)','execute') api,has_table_privilege('authenticated','mortplash_private.remix_words','select') words")).rows[0];assert.equal(g.api,false);assert.equal(g.words,false);
 await db.exec(await readFile(new URL('../backend/remix-update.sql',import.meta.url),'utf8'));
 console.log(`PASS: ${checks} API checks; suggestions/moderation/privacy, all six specials, 12-player two-vote round, partners/shared points, exact secret words, triple finale, shared 45s race/300 cap/early end/rate/sequence, five-game nonrepeat rotation and repeatable private migration.`);
}catch(e){console.error('REMIX TEST:',e.message,e.where??'',e.position??'');process.exitCode=1;}finally{await f?.db.close();}
