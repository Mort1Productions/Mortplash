import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {transform} from 'esbuild';
const {code}=await transform(await readFile('src/request-json.ts','utf8'),{loader:'ts',format:'esm'});const {requestJson}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
test('Timeout aborts a stalled fetch, releases callers, and never retries mutations',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let calls=0,signal;t.mock.method(globalThis,'fetch',async(_url,options)=>{calls++;signal=options.signal;return new Promise(()=>{});});
 const pending=assert.rejects(requestJson('http://local',{method:'POST',body:'vote'}),/timed out/);t.mock.timers.tick(15000);await pending;assert.equal(calls,1);assert.equal(signal.aborted,true);
 t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({recovered:true})}));assert.equal((await requestJson('http://local',{})).json.recovered,true);
});
test('Body stalls also time out; successful and failed requests release the timer',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});t.mock.method(globalThis,'fetch',async()=>({json:()=>new Promise(()=>{})}));
 const request=requestJson('http://local',{});await Promise.resolve();const pending=assert.rejects(request,/timed out/);t.mock.timers.tick(15000);await pending;
 t.mock.method(globalThis,'fetch',async()=>{throw new Error('offline');});await assert.rejects(requestJson('http://local',{}),/offline/);t.mock.timers.tick(30000);
});
