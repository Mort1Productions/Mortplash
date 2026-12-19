import assert from 'node:assert/strict';
import {createCueGate} from '../src/cue-gate.mjs';
import {build} from 'esbuild';
let cancelled=0;const gate=createCueGate();
assert.ok(gate.claim(0,.55,0,()=>cancelled++));
for(const time of [.04,.09,.19])assert.equal(gate.claim(time,.55,0,()=>cancelled++),false);
assert.ok(gate.claim(.2,.4,2,()=>cancelled++));assert.equal(cancelled,1);
assert.equal(gate.claim(.25,.3,0,()=>cancelled++),false);
gate.stop();assert.equal(cancelled,2);assert.ok(gate.claim(.3,.55,0,()=>cancelled++));
assert.ok(gate.claim(1,.55,0,()=>cancelled++));
const active=new Set();let unblock,failNext=false,delayNext=false;
class AudioStub{
 constructor(src){this.src=src;this.paused=true;this.currentTime=0;this.muted=false;this.ended=false;this.error=null;this.listeners=new Map();this.duration=170;this.loop=false;}
 get volume(){return 1;}set volume(_v){}
 addEventListener(name,fn){this.listeners.set(name,fn);}
 emit(name){this.listeners.get(name)?.();}
 play(){
  if(failNext){failNext=false;return Promise.reject(new Error('Blocked'));}
  if(delayNext){delayNext=false;return new Promise(resolve=>{unblock=()=>{this.paused=false;active.add(this);resolve();};});}
  this.paused=false;active.add(this);return Promise.resolve();
 }
 pause(){this.paused=true;active.delete(this);}
}
globalThis.Audio=AudioStub;globalThis.document={hidden:false};globalThis.localStorage={getItem:()=>null};globalThis.sessionStorage={getItem:()=>null,setItem(){}};
const js=(await build({entryPoints:['src/lobby-music.ts'],bundle:true,write:false,format:'esm',platform:'browser'})).outputFiles[0].text;
const m=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const flush=()=>new Promise(r=>setTimeout(r,10));
m.setLobbyMusic(true);await flush();assert.equal(active.size,1);
const lobby=m.lobbyTrack();
delayNext=true;
m.setShowMusic('start',.35,'ROOM:1',Date.now()+18000);
await flush();assert.equal(active.size,1);assert.equal(lobby.paused,false,'fixed-volume outgoing lobby must keep playing while start audio loads');assert.equal(lobby.loop,true,'fallback lobby must not end while start audio loads');
unblock();await flush();assert.equal(active.size,1);assert.equal(lobby.paused,true);assert.equal(lobby.loop,false);
const start=m.lobbyTrack();
failNext=true;
m.setShowMusic('results',.105,'ROOM:results');await flush();
assert.equal(start.paused,false,'blocked incoming audio must not stop the outgoing track');
assert.equal(active.size,1);
m.setShowMusic('round',.085,'round:ROOM:1');
for(let i=0;i<4;i++)m.retryLobbyMusic(true);
await flush();assert.equal(active.size,1,'settled fixed-volume handoff has only one audible media voice');
m.setShowMusic('results',.105,'ROOM:results');await flush();assert.equal(active.size,1);
m.setShowMusic(null);assert.equal(active.size,0);
m.setLobbyMusic(true);await flush();const beforeEnd=m.lobbyTrack();beforeEnd.currentTime=beforeEnd.duration-.8;
delayNext=true;beforeEnd.emit('timeupdate');await flush();assert.equal(beforeEnd.paused,false);assert.equal(beforeEnd.loop,true);
const next=m.lobbyTrack();assert.notEqual(next,beforeEnd);assert.ok(next.currentTime>=1.2,'skip the recorded second lobby track’s leading silence');
unblock();await flush();assert.equal(active.size,1);assert.equal(beforeEnd.paused,true);assert.equal(next.loop,false);
m.setShowMusic(null);assert.equal(active.size,0);
console.log('PASS: rapid cues, phase cancellation, fixed-volume delayed/rejected soundtrack handoff, and mute.');
