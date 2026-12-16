import assert from 'node:assert/strict';
import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb({studio:true,current:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data};
const room=async code=>(await db.query('select round,phase,game_theme,remix_data from mortplash_private.rooms where code=$1',[code])).rows[0];
const tasks=async(code,round)=>(await db.query('select count(*)::int n from mortplash_private.party_matchups where room_code=$1 and round=$2',[code,round])).rows[0].n;
const expire=code=>db.query('update mortplash_private.rooms set deadline=0 where code=$1',[code]);
const advanceBoundary=async(code,from,to)=>{
  // Isolate the round transition without manufacturing scores or playing minigames.
  await db.query("update mortplash_private.rooms set phase='mini_results',round=$2,deadline=0 where code=$1",[code,from]);
  await db.query('select mortplash_private.classic_next_round_760($1,$2)',[code,to]);
};
try{
 const h=await host('Mort1');
 for(const preset of ['none','t10']){
  const code=ok(await call({action:'create',gameMode:'classic',botCount:4,theme:preset},h)).code;
  if(preset!=='none')ok(await call({action:'set_theme',code,theme:preset},h));
  ok(await call({action:'start',code},h));
  let s=ok(await call({action:'state',code},h));
  assert.equal(s.room.phase,'theme_roll');assert.equal(s.room.round,0);
  assert.equal(s.room.classicThemeRound,2);assert.equal(s.room.theme,'none');
  assert.equal(await tasks(code,1),0);
  const tv=ok(await call({action:'screen_link',code},h));
  assert.equal(ok(await call({action:'screen_state',code,screenToken:tv.screenToken})).room.theme,'none');
  assert.equal((await call({action:'set_theme',code,theme:'t0'},h)).status,409);
  assert.equal((await call({action:'start',code},h)).status,409);
  await expire(code);s=ok(await call({action:'state',code},h));
  assert.equal(s.room.phase,'write');assert.equal(s.room.round,1);assert.equal(s.room.theme,'none');assert.ok(await tasks(code,1)>0);
  await advanceBoundary(code,1,2);
  const draw=await room(code);assert.equal(draw.phase,'theme_roll');assert.equal(draw.round,2);assert.match(draw.game_theme,/^t\d+$/);
  if(preset!=='none')assert.equal(draw.game_theme,preset);
  assert.equal(await tasks(code,2),0);
  await db.query('select mortplash_private.classic_next_round_760($1,2)',[code]);
  assert.deepEqual(await room(code),draw);
  s=ok(await call({action:'screen_state',code,screenToken:tv.screenToken}));assert.equal(s.room.theme,draw.game_theme);
  await expire(code);s=ok(await call({action:'state',code},h));
  assert.equal(s.room.phase,'write');assert.equal(s.room.round,2);assert.equal(s.room.theme,draw.game_theme);assert.ok(await tasks(code,2)>0);
  await advanceBoundary(code,2,3);const finale=await room(code);
  assert.equal(finale.round,3);assert.equal(finale.game_theme,'none');assert.notEqual(finale.phase,'theme_roll');assert.ok(await tasks(code,3)>0);
  await db.query("update mortplash_private.rooms set phase='finished' where code=$1",[code]);
 }
 console.log('PASS: random and preselected themes, general opening and finale, synchronized round-two draw, duplicate transition guard, writing tasks only after draw.');
}finally{await db.close();}
