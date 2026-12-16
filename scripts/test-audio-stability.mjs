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
const active=new Set();let peak=0;
class AudioStub{
 constructor(src){this.src=src;this.paused=true;this.currentTime=0;this.muted=false;this.ended=false;this.error=null;}
 get volume(){return 1;}set volume(_v){}
 addEventListener(){}
 play(){this.paused=false;active.add(this);peak=Math.max(peak,active.size);return Promise.resolve();}
 pause(){this.paused=true;active.delete(this);}
}
globalThis.Audio=AudioStub;globalThis.document={hidden:false};globalThis.localStorage={getItem:()=>null};globalThis.sessionStorage={getItem:()=>null,setItem(){}};
const js=(await build({entryPoints:['src/lobby-music.ts'],bundle:true,write:false,format:'esm',platform:'browser'})).outputFiles[0].text;
const m=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const flush=()=>new Promise(r=>setTimeout(r,10));
m.setLobbyMusic(true);await flush();assert.equal(active.size,1);
m.setShowMusic('start',.35,'ROOM:1',Date.now()+18000);await flush();
m.setShowMusic('round',.085,'round:ROOM:1');for(let i=0;i<4;i++)m.retryLobbyMusic(true);await flush();
m.setShowMusic('results',.105,'ROOM:results');await flush();assert.equal(peak,1,'fixed-volume mobile must never overlap music tracks');
m.setShowMusic(null);assert.equal(active.size,0);
console.log('PASS: four rapid cues, phase cancellation, fixed-volume mobile soundtrack and mute.');
