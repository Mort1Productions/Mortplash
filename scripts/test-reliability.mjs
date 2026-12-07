import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb({studio:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try {
 const h=await host('Reliability'),other=await host('OtherReliability');
 await db.exec(`create table public.audit_events(payload jsonb,topic text);grant insert on public.audit_events to service_role;create or replace function realtime.send(jsonb,text,text,boolean) returns void language sql as $$ insert into public.audit_events values($1,$3); $$;`);
 for(const phase of ['theme_roll','write','vote','results','mini','mini_results','setup','shortlist']){
  const code=ok(await call({action:'create',botCount:4},h)).code;ok(await call({action:'start',code},h));
  await db.query("update mortplash_private.rooms set phase=$2,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+20000,results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint where code=$1",[code,phase]);
  assert.equal((await call({action:'finish',code},other)).status,401);
  const screen=ok(await call({action:'screen_link',code},h));assert.equal((await call({action:'finish',code,screenToken:screen.screenToken})).status,401);
  ok(await call({action:'finish',code},h));const final=ok(await call({action:'state',code},h));assert.equal(final.room.phase,'finished');assert.equal(final.room.aborted,true);assert.equal(final.nextBotAt,null);
 }
 const code=ok(await call({action:'create',botCount:3},h)).code;
 const human=ok(await call({action:'join',code,nickname:'Human'}));ok(await call({action:'start',code},h));await db.query('select mortplash_private.remix_begin($1,1)',[code]);
 let s=ok(await call({action:'state',code},h));assert.ok(s.nextBotAt-s.serverTime>0&&s.nextBotAt-s.serverTime<=7500);assert.equal(s.stats.answers,0);
 const tv=ok(await call({action:'screen_link',code},h));assert.equal(ok(await call({action:'screen_state',code,screenToken:tv.screenToken})).nextBotAt,s.nextBotAt);
 await db.query("update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+80000 where code=$1",[code]);await db.exec('truncate public.audit_events');
 s=ok(await call({action:'state',code},h));assert.equal(s.room.phase,'write');assert.ok(s.stats.answers>0);assert.equal(s.nextBotAt,null);
 assert.equal((await db.query('select count(*)::int n from public.audit_events')).rows[0].n,1,'One invalidation for a batch of bot answers');
 await db.exec('truncate public.audit_events');ok(await call({action:'state',code},h));assert.equal((await db.query('select count(*)::int n from public.audit_events')).rows[0].n,0,'No bot broadcast loop on no-op reads');
 const own=ok(await call({action:'state',code},{token:human.token}));for(const task of own.me.tasks)if(!task.submitted)ok(await call({action:'answer',code,expectedRound:1,matchupId:task.id,lines:['Human answer']},{token:human.token}));
 s=ok(await call({action:'state',code},h));assert.equal(s.room.phase,'vote');assert.ok(s.nextBotAt-s.serverTime>0&&s.nextBotAt-s.serverTime<=5700);
 await db.query("update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+38000 where code=$1",[code]);await db.exec('truncate public.audit_events');s=ok(await call({action:'state',code},h));assert.ok((await db.query('select count(*)::int n from public.audit_events')).rows[0].n>=1);
 assert.equal((await db.query("select count(*)::int n from public.audit_events where payload<>'{}'::jsonb")).rows[0].n,0,'Invalidations contain no answer text');
 // Explicit abort must not record a highscore, even after a final deadline.
 await db.query("update mortplash_private.players set highscore_profile=repeat('a',64) where room_code=$1 and not is_bot",[code]);
 await db.query("update mortplash_private.rooms set round=max_rounds,phase='results',result_kind='round',deadline=0 where code=$1",[code]);ok(await call({action:'finish',code},h));assert.equal((await db.query('select count(*)::int n from mortplash_private.highscores')).rows[0].n,0);
 await db.exec(await readFile('backend/reliability-update.sql','utf8'));assert.equal((await db.query("select has_function_privilege('anon','mortplash_private.next_bot_at(text)','execute') allowed")).rows[0].allowed,false);
 console.log('PASS: cancellation in all eight active phases, owner-only access, shared TV denial, explicit abort exclusion after final deadline, scheduled writing/voting bots, synchronized timing, one empty invalidation per batch, silent no-op reads, private function and repeatable migration.');
}finally{await db.close();}
