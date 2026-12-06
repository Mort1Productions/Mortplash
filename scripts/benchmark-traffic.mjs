// Scripted complete-game comparison. Deadlines are accelerated in an isolated DB;
// this measures response bytes/broadcasts, not real latency or billed usage.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
async function run(legacy){
 const {db,host,call}=await createLocalDb({studio:true,traffic:!legacy});
 try{
 await db.exec(`create table public.audit_events(topic text);grant insert on public.audit_events to service_role;create or replace function realtime.send(jsonb,text,text,boolean) returns void language sql as $$ insert into public.audit_events values($3); $$;`);
 await db.query('select setseed(0.123)');
 const h=await host('Benchmark');
 await db.query("insert into mortplash_private.remix_settings(owner,config) values('Benchmark',jsonb_build_object('specials','[]'::jsonb,'questions',false,'bots',true,'frequency','occasional')) on conflict(owner) do update set config=excluded.config");
 const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
 const code=ok(await call({action:'create',rounds:3,botCount:6},h)).code;
 const people=[];for(let i=0;i<2;i++)people.push(ok(await call({action:'join',code,nickname:'Player'+i,avatarId:i})));
 let requests=0,bytes=0;const seen=new Set();let done=false;
 for(let tick=0;tick<160;tick++){
  for(let i=0;i<people.length;i++){
   const s=ok(await call({action:'state',code,...(!legacy&&seen.has('mini')?{miniOnly:true,syncClient:'client'+i}: {})},{token:people[i].token}));requests++;bytes+=Buffer.byteLength(JSON.stringify(s));if(s.room)seen.add(s.room.phase);
   if(s.room?.phase==='finished'){done=true;break;}
  }
  if(done)break;
  const r=(await db.query('select phase from mortplash_private.rooms where code=$1',[code])).rows[0];
  if(r.phase==='lobby'){ok(await call({action:'start',code},h));continue;}
  // No real players/time required; bot generation and scoring still use real SQL.
  await db.query('update mortplash_private.rooms set deadline=0,results_started_at=0'+(legacy?'':',sync_until=0')+' where code=$1',[code]);
 }
 assert.ok(done,'Scripted game reaches finished');
 return {requests,responseBytes:bytes,broadcasts:Number((await db.query('select count(*) n from public.audit_events')).rows[0].n),phases:[...seen]};
 }finally{await db.close();}
}
console.log(JSON.stringify({method:'isolated accelerated-deadline 3-round game, 2 humans + 6 bots; transport only',before:await run(true),after:await run(false)},null,2));
