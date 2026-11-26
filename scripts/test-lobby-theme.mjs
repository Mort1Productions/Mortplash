import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb({studio:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try {
 // Migration must be safe to reapply.
 await db.exec(await readFile(new URL('../backend/lobby-theme-update.sql',import.meta.url),'utf8'));
 const owner=await host('ThemeOwner'),other=await host('OtherHost');
 const code=ok(await call({action:'create',botCount:3},owner)).code;
 const player=ok(await call({action:'join',code,nickname:'VIP',avatarId:0})),auth={token:player.token};
 const screen=ok(await call({action:'screen_link',code},owner));
 const initial=ok(await call({action:'state',code},auth));assert.equal(initial.room.theme,'none');assert.equal(initial.me.id,initial.players.find(p=>p.isVip)?.id);
 for(const who of [{},auth,other])assert.equal((await call({action:'set_theme',code,theme:'t20'},who)).status,403);
 for(const theme of [undefined,'bogus','',null])assert.equal((await call({action:'set_theme',code,theme},owner)).status,400);
 for(const theme of ['t0','t20','none','t10']){
  ok(await call({action:'set_theme',code,theme},owner));
  const state=ok(await call({action:'state',code},auth));assert.equal(state.room.theme,theme);assert.equal(state.me.id,initial.me.id);assert.equal(state.players.length,4);
  assert.equal(ok(await call({action:'screen_state',code,screenToken:screen.screenToken})).room.theme,theme);
 }
 ok(await call({action:'start',code},owner));
 assert.equal((await call({action:'set_theme',code,theme:'t20'},owner)).status,409);
 assert.equal(ok(await call({action:'state',code},owner)).room.theme,'t10');
 const themed=(await db.query("select prompts->'nb' as p from mortplash_private.themes where id='t10'")).rows[0].p;
 assert.ok((await db.query('select custom_prompt from mortplash_private.party_matchups where room_code=$1',[code])).rows.every(r=>themed.includes(r.custom_prompt)));
 console.log('PASS: lobby theme changes retain players; host-only (including VIP denial); invalid themes, default reset, TV sync, started-game denial, selected questions and idempotent migration.');
}finally{await db.close();}
