import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createLocalDb } from './local-db.mjs';

const {db,call,host}=await createLocalDb();
const promptsEn=JSON.parse(await readFile(new URL('../src/prompts.json',import.meta.url),'utf8'));
const promptsNb=JSON.parse(await readFile(new URL('../src/prompts-nb.json',import.meta.url),'utf8'));
let checks=0;
function status(result,expected=200) {assert.equal(result.status,expected,JSON.stringify(result));checks++;return result.data;}
async function room(count,name='MatchupQA',questionLanguage='en') {
  const h=await host(name),code=status(await call({action:'create',rounds:5,...(questionLanguage ? {questionLanguage} : {})},h)).code,players=[];
  for(let i=0;i<count;i++) {
    const p=status(await call({action:'join',code,nickname:'Player'+(i+1),avatarId:i%10}));
    const state=status(await call({action:'state',code},{token:p.token}));
    players.push({token:p.token,id:state.me.id,slot:i});
  }
  return {code,h,players};
}
async function state(r,p=r.players[0]) {return status(await call({action:'state',code:r.code},p));}
async function command(r,action,round,extra={}) {if(['next','finish'].includes(action))await db.query("update mortplash_private.rooms set results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-10001 where code=$1 and phase='results'",[r.code]);return status(await call({action,code:r.code,expectedRound:round,...extra},r.h));}
async function groups(r,round) {return (await db.query('select m.id,m.position,m.prompt_id,array_agg(mp.player_id order by mp.player_id) as members from mortplash_private.matchups m join mortplash_private.matchup_players mp on mp.matchup_id=m.id where m.room_code=$1 and m.round=$2 group by m.id order by m.position',[r.code,round])).rows;}
async function writeAll(r,round) {
  const gs=await groups(r,round);
  for(const p of r.players) {
    const m=gs.find(g=>g.members.includes(p.id));
    status(await call({action:'answer',code:r.code,expectedRound:round,matchupId:m.id,answer:`Round ${round}, player ${p.slot+1}: a terrible idea.`},p));
  }
}
try {
  const insufficient=await room(3,'MinimumQA');
  status(await call({action:'start',code:insufficient.code,expectedRound:0},insufficient.h),400);
  await command(insufficient,'finish',0);
  let totalRounds=0;
  for(let count=4;count<=12;count++) {
    const r=await room(count,'Count'+count);
    status(await call({action:'join',code:r.code,nickname:'player1',avatarId:0}),409);
    status(await call({action:'start',code:r.code,host:'Count'+count,expectedRound:0},r.players[0]),401);
    const display=status(await call({action:'screen_link',code:r.code},r.h));
    status(await call({action:'screen_link',code:r.code},r.players[0]),401);
    status(await call({action:'screen_state',code:r.code,screenToken:'wrong'}),401);
    const displayState=status(await call({action:'screen_state',code:r.code,screenToken:display.screenToken}));
    assert.equal(displayState.isHost,false);assert.equal(displayState.me,null);
    status(await call({action:'start',code:r.code,host:'Count'+count,screenToken:display.screenToken,expectedRound:0}),401);
    status(await call({action:'answer',code:r.code,screenToken:display.screenToken,answer:'Nope'}),401);
    let previous=null,expectedTotal=0;const usedPrompts=new Set();
    for(let round=1;round<=5;round++) {
      await command(r,round===1 ? 'start' : 'next',round-1);
      const gs=await groups(r,round);
      assert.equal(gs.length,Math.floor(count/2));
      assert.equal(gs.filter(g=>g.members.length===3).length,count%2);
      assert.equal(gs.filter(g=>g.members.length===2).length,(count-(count%2 ? 3 : 0))/2);
      assert.equal(new Set(gs.flatMap(g=>g.members)).size,count);
      const signature=gs.map(g=>[...g.members].sort().join(',')).sort().join('|');
      if(previous)assert.notEqual(signature,previous,'Opponents reshuffle');previous=signature;
      for(const g of gs){assert.ok(!usedPrompts.has(g.prompt_id));usedPrompts.add(g.prompt_id);}
      const ownStates=await Promise.all(r.players.map(p=>state(r,p)));
      assert.ok(ownStates.every(s=>s.room.questionLanguage==='en' && promptsEn.includes(s.room.questionText)));
      for(let i=0;i<count;i++) {
        const m=gs.find(g=>g.members.includes(r.players[i].id));
        assert.equal(ownStates[i].me.matchupId,m.id);assert.equal(ownStates[i].matchup.id,m.id);
        assert.deepEqual(ownStates[i].answers,[]);
        assert.deepEqual(ownStates[i].roundWinners,[]);
      }
      const beforeVotes=ownStates[0].players.reduce((n,p)=>n+p.score,0);
      assert.equal(beforeVotes,expectedTotal);
      if(round>1)status(await call({action:'answer',code:r.code,expectedRound:round-1,matchupId:gs[0].id,answer:'Stale answer'},r.players[0]),409);
      await writeAll(r,round);
      for(let index=0;index<gs.length;index++) {
        const s=await state(r);assert.equal(s.room.phase,'vote');const mid=s.matchup.id;
        assert.equal(mid,gs[index].id);assert.equal(s.answers.length,gs[index].members.length);
        assert.equal(s.stats.eligibleVoters,count-gs[index].members.length);
        for(const a of s.answers)for(const field of ['nickname','avatarId','slot','votes','playerId'])assert.equal(field in a,false,`Anonymous ${field}`);
        const screen=status(await call({action:'screen_state',code:r.code,screenToken:display.screenToken}));
        assert.equal(screen.me,null);assert.equal(screen.isHost,false);assert.equal(screen.matchup.canVote,false);
        assert.equal(screen.room.phase,'vote');
        assert.deepEqual(screen.roundWinners,[]);
        assert.ok(screen.answers.every(a=>!('nickname'in a)&&!('votes'in a)));
        const contestant=r.players.find(p=>gs[index].members.includes(p.id));
        status(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},contestant),403);
        const outsiders=r.players.filter(p=>!gs[index].members.includes(p.id));
        const other=(await db.query('select id from mortplash_private.answers where room_code=$1 and round=$2 and matchup_id<>$3 limit 1',[r.code,round,mid])).rows[0];
        status(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:other.id},outsiders[0]),400);
        for(let i=0;i<outsiders.length;i++) {
          status(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},outsiders[i]));
          if(i===0)status(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},outsiders[i]),409);
        }
        expectedTotal+=outsiders.length*100;
        status(await call({action:'vote',code:r.code,expectedRound:round,matchupId:mid,answerId:s.answers[0].id},outsiders[0]),409);
      }
      const results=await state(r);assert.equal(results.room.phase,'results');
      assert.equal(results.players.reduce((n,p)=>n+p.score,0),expectedTotal);
      assert.equal(results.matchups.length,gs.length);
      assert.ok(results.answers.every(a=>a.nickname&&Number.isInteger(a.avatarId)&&a.playerId));
      assert.equal(results.roundWinners.length,gs.filter(g=>g.members.length===2).length);
      assert.ok(results.roundWinners.every(p=>p.score===(count-2)*100));
      totalRounds++;
    }
    await command(r,'next',5);assert.equal((await state(r)).room.phase,'finished');
  }
  const languageHost=await host('LanguageValidation');
  for(const bad of ['fr','no','',null,7,{}]) status(await call({action:'create',questionLanguage:bad},languageHost),400);
  const norwegian=await room(5,'NorwegianQA','nb');
  assert.equal((await state(norwegian)).room.questionLanguage,'nb');
  status(await call({action:'language',code:norwegian.code,questionLanguage:'en'},norwegian.players[0]),401);
  status(await call({action:'language',code:norwegian.code,questionLanguage:'en'},norwegian.h));
  assert.equal((await state(norwegian)).room.questionLanguage,'en');
  status(await call({action:'language',code:norwegian.code,questionLanguage:'fr'},norwegian.h),400);
  status(await call({action:'language',code:norwegian.code,questionLanguage:'nb'},norwegian.h));
  await command(norwegian,'start',0);
  status(await call({action:'language',code:norwegian.code,questionLanguage:'en'},norwegian.h),409);
  const displayNb=status(await call({action:'screen_link',code:norwegian.code},norwegian.h));
  for(const p of norwegian.players) {
    const personal=status(await call({action:'state',code:norwegian.code,questionLanguage:'en'},p));
    assert.equal(personal.room.questionLanguage,'nb');assert.ok(promptsNb.includes(personal.room.questionText));
    status(await call({action:'answer',code:norwegian.code,expectedRound:1,matchupId:personal.me.matchupId,questionLanguage:'en',answer:'Ærlig talt: blåbærvafler!'},p));
  }
  for(;;){
    const active=await state(norwegian);if(active.room.phase!=='vote')break;
    assert.ok(promptsNb.includes(active.room.questionText));
    const screenNb=status(await call({action:'screen_state',code:norwegian.code,screenToken:displayNb.screenToken,questionLanguage:'en'}));
    assert.equal(screenNb.room.questionText,active.room.questionText);assert.equal(screenNb.room.questionLanguage,'nb');
    for(const p of norwegian.players){const personal=await state(norwegian,p);if(personal.matchup?.id===active.matchup.id && personal.matchup.canVote)status(await call({action:'vote',code:norwegian.code,expectedRound:1,matchupId:active.matchup.id,answerId:active.answers[0].id},p));}
  }
  const norskResults=await state(norwegian);assert.equal(norskResults.room.phase,'results');
  assert.ok(norskResults.matchups.every(m=>promptsNb.includes(m.prompt)));
  assert.ok(norskResults.answers.every(a=>a.text==='Ærlig talt: blåbærvafler!'));
  await command(norwegian,'next',1);assert.equal((await state(norwegian)).room.questionLanguage,'nb');await command(norwegian,'finish',2);
  for(let id=0;id<40;id++) {
    const texts=(await db.query('select mortplash_private.prompt_text_for_language($1,$2) as en,mortplash_private.prompt_text_for_language($1,$3) as nb',[id,'en','nb'])).rows[0];
    assert.equal(texts.en,promptsEn[id]);assert.equal(texts.nb,promptsNb[id]);assert.notEqual(texts.en,texts.nb);
  }
  const timed=await room(5,'TimeoutQA');await command(timed,'start',0);
  let gs=await groups(timed,1);const pair=gs.find(g=>g.members.length===2),trio=gs.find(g=>g.members.length===3);
  for(const p of timed.players.filter(p=>trio.members.includes(p.id)||p.id===pair.members[0])) {
    const m=gs.find(g=>g.members.includes(p.id));status(await call({action:'answer',code:timed.code,expectedRound:1,matchupId:m.id,answer:'Timeout test '+p.slot},p));
  }
  await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[timed.code]);
  let s=await state(timed);assert.equal(s.matchup.id,trio.id);assert.equal(s.stats.eligibleVoters,2);
  await command(timed,'reveal',1,{matchupId:trio.id});s=await state(timed);assert.equal(s.room.phase,'results');
  assert.equal(s.matchups.find(m=>m.id===pair.id).skipped,true);assert.deepEqual(s.roundWinners,[]);
  await command(timed,'next',1);
  // A host request that arrives after a timer advances cannot skip a new matchup.
  await writeAll(timed,2);s=await state(timed);const first=s.matchup.id;
  await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[timed.code]);
  status(await call({action:'reveal',code:timed.code,expectedRound:2,matchupId:first},timed.h),409);
  s=await state(timed);assert.notEqual(s.matchup.id,first);assert.equal(s.room.phase,'vote');
  await command(timed,'reveal',2,{matchupId:s.matchup.id});
  await command(timed,'next',2);await command(timed,'open_vote',3);
  s=await state(timed);assert.equal(s.room.phase,'results');assert.deepEqual(s.roundWinners,[]);
  await command(timed,'finish',3);
  const newLink=status(await call({action:'screen_link',code:timed.code},timed.h));
  status(await call({action:'screen_state',code:timed.code,screenToken:newLink.screenToken}));
  const rls=(await db.query("select bool_and(relrowsecurity) as enabled from pg_class c join pg_namespace n on c.relnamespace=n.oid where n.nspname='mortplash_private' and c.relkind='r'")).rows[0];
  assert.equal(rls.enabled,true);
  const grants=(await db.query("select has_function_privilege('anon','public.mortplash_api(jsonb,text)','execute') as api,has_function_privilege('anon','mortplash_private.matchup_state(text,text,text,boolean)','execute') as state")).rows[0];
  assert.equal(grants.api,false);assert.equal(grants.state,false);
  // Reapplying the draft is safe and does not replace the saved legacy code.
  await db.exec(await readFile(new URL('../backend/matchup-update.sql',import.meta.url),'utf8'));
  const legacyHost=await host('LegacyQA');
  const gateway=(await db.query("select value from mortplash_private.settings where key='web_gateway_key'")).rows[0].value;
  async function oldCall(request){return (await db.query('select mortplash_private.legacy_api($1::jsonb,$2) as result',[JSON.stringify(request),gateway])).rows[0].result;}
  const oldCode=status(await oldCall({action:'create',host:'LegacyQA',rounds:3})).code,oldPlayers=[];
  for(let i=0;i<3;i++)oldPlayers.push({token:status(await oldCall({action:'join',code:oldCode,nickname:'Legacy'+i,avatarId:i})).token});
  status(await oldCall({action:'start',code:oldCode,host:'LegacyQA'}));
  for(const p of oldPlayers)status(await call({action:'answer',code:oldCode,answer:'Existing game answer'},p));
  const oldState=status(await call({action:'state',code:oldCode},oldPlayers[0]));assert.equal(oldState.room.phase,'vote');assert.equal(oldState.room.matchupMode,undefined);
  for(const p of oldPlayers){const personal=status(await call({action:'state',code:oldCode},p));status(await call({action:'vote',code:oldCode,answerId:personal.answers.find(a=>!a.isOwn).id},p));}
  assert.equal(status(await call({action:'state',code:oldCode},oldPlayers[0])).room.phase,'results');
  status(await call({action:'finish',code:oldCode},legacyHost));
  console.log(`PASS: ${checks} API assertions; ${totalRounds} complete English matchup rounds plus a Norwegian round; all 40 Norwegian/English questions, host language controls, language locking and player/TV consistency; every player count 4–12; pair/trio allocation, changing opponents, outsider-only voting, privacy, ties, scores, timeouts, stale requests, TV permissions, RLS, repeatable update and legacy-game compatibility.`);
} finally {await db.close();}
