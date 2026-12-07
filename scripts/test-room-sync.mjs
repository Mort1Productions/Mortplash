import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
const {code}=await transform(await readFile('src/room-sync.ts','utf8'),{loader:'ts',format:'esm'});
const {watchRoom}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
test('Realtime watchdog, disconnected fallback, bursts, hidden pause, mini progress, backoff and disposal',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const tick=async n=>{t.mock.timers.tick(n);for(let i=0;i<8;i++)await Promise.resolve();};
 let calls=0,hidden=false,mini=false,finished=false,ok=true;
 const w=watchRoom(async()=>{calls++;return ok;},{hidden:()=>hidden,mini:()=>mini,finished:()=>finished});await tick(0);assert.equal(calls,1);
 await tick(5300);assert.equal(calls,2,'Fallback runs without Realtime');
 w.status('SUBSCRIBED');await tick(250);const before=calls;await tick(10000);assert.equal(calls,before,'Healthy Realtime removes frequent polling');
 for(let i=0;i<50;i++)w.updated();await tick(250);assert.equal(calls,before+1,'Burst coalesced');
 hidden=true;const paused=calls;await tick(31000);assert.equal(calls,paused);hidden=false;w.resume();await tick(0);assert.equal(calls,paused+1);
 mini=true;w.resume();await tick(0);const racing=calls;await tick(2300);assert.equal(calls,racing+1,'Bot race remains live');
 mini=false;w.status('CHANNEL_ERROR');ok=false;w.resume();await tick(0);const failing=calls;await tick(5300);assert.equal(calls,failing,'Failure backs off');await tick(5300);assert.equal(calls,failing+1);
 ok=true;finished=true;w.resume();await tick(0);const end=calls;await tick(31000);assert.equal(calls,end,'Finished game avoids active polling');
 w.updated();w.stop();await tick(120000);assert.equal(calls,end,'No requests after disposal');
});
test('No overlapping fetches and one trailing invalidation',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let done,calls=0;
 const w=watchRoom(()=>{calls++;return new Promise(r=>done=r);},{hidden:()=>false,mini:()=>false,finished:()=>false});
 w.resume();w.updated();t.mock.timers.tick(250);assert.equal(calls,1);done(true);for(let i=0;i<8;i++)await Promise.resolve();t.mock.timers.tick(250);assert.equal(calls,2);w.stop();done(true);
});
test('Healthy Realtime still schedules one bot wake and retains hidden pause and failure backoff',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});let calls=0,wake=7000,hidden=false,ok=true;
 const tick=async n=>{t.mock.timers.tick(n);for(let i=0;i<8;i++)await Promise.resolve();};
 const w=watchRoom(async()=>{calls++;return ok;},{mini:()=>false,finished:()=>false,hidden:()=>hidden,wakeAt:()=>wake});await tick(0);w.status('SUBSCRIBED');await tick(250);let before=calls;
 await tick(6500);assert.equal(calls,before);await tick(500);assert.equal(calls,before+1,'Due bots are not delayed to the 30s watchdog');await tick(1000);assert.equal(calls,before+1,'Same wake is consumed once');
 wake=Date.now()+1000;hidden=true;w.reschedule();await tick(1500);assert.equal(calls,before+1);hidden=false;ok=false;w.resume();await tick(0);before=calls;await tick(1000);assert.equal(calls,before,'Failure does not spin on overdue bot timestamp');w.stop();
});
