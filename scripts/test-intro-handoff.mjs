import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
let clock=0,nextFrame=0;const frames=new Map();
Object.defineProperty(globalThis,'performance',{value:{now:()=>clock},configurable:true});
globalThis.document={hidden:false};
globalThis.requestAnimationFrame=fn=>{const id=++nextFrame;frames.set(id,fn);return id;};
globalThis.cancelAnimationFrame=id=>frames.delete(id);
class AudioStub{
 constructor(src){this.src=src;this.volume=1;this.paused=true;this.currentTime=0;this.playCalls=0;this.pauseCalls=0;}
 play(){this.paused=false;this.playCalls++;return Promise.resolve();}
 pause(){this.paused=true;this.pauseCalls++;}
}
globalThis.Audio=AudioStub;
const source=await readFile(new URL('../src/lobby-music.ts',import.meta.url),'utf8');
const {handoffIntroMusic,setLobbyMusic,lobbyTrack,INTRO_HANDOFF_MS,LOBBY_VOLUME}=await import('data:text/javascript;base64,'+Buffer.from((await transform(source,{loader:'ts',format:'esm'})).code).toString('base64'));
function advance(ms){clock+=ms;const pending=[...frames.values()];frames.clear();for(const fn of pending)fn(clock);}
const intro=new AudioStub('intro');intro.volume=.35;intro.currentTime=8;intro.play();
handoffIntroMusic(intro,true);const lobby=lobbyTrack();lobby.currentTime=7;
assert.equal(intro.pauseCalls,0,'Intro continues after the scene unmounts');assert.equal(lobby.volume,0);
setLobbyMusic(true);assert.equal(lobby.volume,0,'Lobby mount does not bypass an active fade');
let previousIntro=intro.volume,previousLobby=lobby.volume;
for(let i=0;i<4;i++){advance(INTRO_HANDOFF_MS/4);assert.ok(intro.volume<previousIntro);assert.ok(lobby.volume>previousLobby);previousIntro=intro.volume;previousLobby=lobby.volume;}
assert.equal(intro.paused,true);assert.equal(lobby.volume,LOBBY_VOLUME);assert.equal(lobby.currentTime,7);assert.equal(intro.currentTime,8);assert.equal(lobby.playCalls,1);
setLobbyMusic(true);assert.equal(lobby.playCalls,1,'Repeated state updates never layer or restart lobby music');
const second=new AudioStub('intro-2');second.volume=.35;second.play();handoffIntroMusic(second,true);advance(600);setLobbyMusic(false);
assert.equal(second.paused,true);assert.equal(lobby.paused,true);assert.equal(frames.size,0,'Mute cancels the transition');
advance(4000);assert.equal(lobby.paused,true,'A canceled callback cannot revive music');
setLobbyMusic(true);assert.equal(lobby.currentTime,7);assert.equal(lobby.volume,LOBBY_VOLUME);
document.hidden=true;setLobbyMusic(true);assert.equal(lobby.paused,true,'Hidden documents stay silent');document.hidden=false;
const third=new AudioStub('intro-3');third.volume=.35;third.play();const before=lobby.playCalls;handoffIntroMusic(third,false);advance(INTRO_HANDOFF_MS);
assert.equal(third.paused,true);assert.equal(lobby.playCalls,before,'Music opt-out never starts the lobby');assert.equal(lobby.volume,0);
console.log('PASS: smooth intro/lobby overlap, mounted controller preserves fade, unchanged playheads, one lobby instance, mute cancellation, hidden-tab silence and music opt-out.');
