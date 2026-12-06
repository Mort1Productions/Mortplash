import assert from 'node:assert/strict';
import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb({studio:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try{
 await db.exec(`create table public.audit_events(topic text);grant insert on public.audit_events to service_role;create or replace function realtime.send(jsonb,text,text,boolean) returns void language sql as $$ insert into public.audit_events values($3); $$;`);
 const h=await host('TrafficQA'),code=ok(await call({action:'create',botCount:4},h)).code;
 const p=ok(await call({action:'join',code,nickname:'Player',avatarId:0}));
 const tv=ok(await call({action:'screen_link',code},h));
 await db.exec('truncate public.audit_events');
 for(let i=0;i<10;i++)ok(await call({action:'state',code},{token:p.token}));
 assert.equal(Number((await db.query('select count(*) n from public.audit_events')).rows[0].n),0,'Idle lobby emits no broadcasts');
 const changed=ok(await call({action:'avatar',code,avatarId:12},{token:p.token}));assert.equal(changed.state.me.avatarId,12);assert.ok(!JSON.stringify(changed.state).includes(p.token));
 await db.query('update mortplash_private.rooms set round=1 where code=$1',[code]);await db.query('select mortplash_private.remix_mini_begin($1)',[code]);
 const full=ok(await call({action:'state',code},{token:p.token}));
 const read=(who,screen=false)=>call({action:screen?'screen_state':'state',code,...(screen?{screenToken:tv.screenToken}:{}),miniOnly:true,syncClient:who},screen?{}:{token:p.token});
 const phone=ok(await read('phone'));assert.equal(phone.syncDriver,true);
 const screen=ok(await read('tv',true));assert.equal(screen.syncDriver,true);
 const follower=ok(await read('phone'));assert.equal(follower.syncDriver,false);assert.equal(follower.miniDelta,true);assert.ok(!('me' in follower));
 assert.ok(JSON.stringify(follower).length<JSON.stringify(full).length*.6);
 await db.query('update mortplash_private.rooms set sync_until=0 where code=$1',[code]);assert.equal(ok(await read('phone')).syncDriver,true,'Phone takes over expired TV lease');
 assert.equal((await call({action:'state',code,miniOnly:true,syncClient:'intruder'})).status,401);
 await db.query('update mortplash_private.rooms set deadline=0 where code=$1',[code]);const ended=ok(await read('phone'));assert.equal(ended.room.phase,'mini_results');assert.equal(ended.miniDelta,undefined);
 console.log('PASS: idle lobby silent, action state authenticated, TV priority, follower compact response, lease takeover, unauthorised denial and deadline/full-state transition');
 console.log(JSON.stringify({fullMiniBytes:Buffer.byteLength(JSON.stringify(full)),compactMiniBytes:Buffer.byteLength(JSON.stringify(follower))}));
}finally{await db.close();}
