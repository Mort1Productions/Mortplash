// Reproduce release 6.1.1 findings against an isolated database, never production.
// These assertions describe the CURRENT defects; they are not fixed-behaviour tests.
import assert from 'node:assert/strict';
import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb({studio:true,reliability:false});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try {
 const h=await host('ReleaseAudit'),other=await host('OtherAudit');
 const code=ok(await call({action:'create',botCount:4},h)).code;
 ok(await call({action:'start',code},h));
 await db.query('select mortplash_private.remix_begin($1,1)',[code]);
 // Make every writing bot due without fetching state or advancing the game.
 await db.query("update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+80000 where code=$1",[code]);
 assert.equal((await db.query('select count(*)::int n from mortplash_private.party_answers where room_code=$1',[code])).rows[0].n,0);
 const vote=ok(await call({action:'state',code},h));assert.equal(vote.room.phase,'vote');assert.equal(vote.answers.length,2);
 console.log('REPRODUCED: due writing bots stay idle until a state request advances them.');
 await db.query("update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+38000 where code=$1",[code]);
 assert.equal((await db.query('select count(*)::int n from mortplash_private.remix_votes where matchup_id=$1',[vote.matchup.id])).rows[0].n,0);
 const results=ok(await call({action:'state',code},h));assert.equal(results.room.phase,'results');
 console.log('REPRODUCED: due voting bots also wait for a request; next read immediately reveals results.');
 let stopped=await call({action:'finish',code},h);assert.equal(stopped.status,409);assert.match(stopped.data.error,/10 seconds/);
 // Even after the reveal's minimum has elapsed, a results phase with time left blocks abort.
 await db.query("update mortplash_private.rooms set results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-11000,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+20000 where code=$1",[code]);
 stopped=await call({action:'finish',code},h);assert.equal(stopped.status,409);
 console.log('REPRODUCED: result-phase cancellation returns 409, including after the minimum reveal.');
 await db.query('select mortplash_private.remix_mini_begin($1)',[code]);
 await db.query('select mortplash_private.remix_mini_end($1)',[code]);
 stopped=await call({action:'finish',code},h);assert.equal(stopped.status,409);
 console.log('REPRODUCED: minigame-results cancellation is blocked too.');
 await db.query('select mortplash_private.remix_begin($1,2)',[code]);
 assert.equal((await call({action:'finish',code},other)).status,401);
 ok(await call({action:'finish',code},h));assert.equal(ok(await call({action:'state',code},h)).room.phase,'finished');
 console.log('CONTROL PASSED: owner can finish during writing; another host cannot. Cancellation is phase-dependent, not globally broken.');
 await db.exec(`create table public.audit_events(topic text);grant insert on public.audit_events to service_role;create or replace function realtime.send(jsonb,text,text,boolean) returns void language sql as $$ insert into public.audit_events values($3); $$;`);
 const mixed=ok(await call({action:'create',botCount:3},h)).code;
 ok(await call({action:'join',code:mixed,nickname:'HumanAudit'}));
 ok(await call({action:'start',code:mixed},h));await db.query('select mortplash_private.remix_begin($1,1)',[mixed]);
 await db.query("update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+80000 where code=$1",[mixed]);
 await db.exec('truncate public.audit_events');
 const writing=ok(await call({action:'state',code:mixed},h));assert.equal(writing.room.phase,'write');assert.ok(writing.stats.answers>0);
 assert.equal((await db.query('select count(*)::int n from public.audit_events')).rows[0].n,0);
 console.log('REPRODUCED: bot answers inserted while a human is still writing emit no Realtime invalidation; other screens can retain stale answer counts.');

} finally {await db.close();}
