import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {build} from 'esbuild';
class AudioStub{constructor(src){this.src=src;this.paused=true;this.volume=1;this.currentTime=11;this.muted=false;}addEventListener(){}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}}
globalThis.Audio=AudioStub;globalThis.document={hidden:false};const prefs=new Map();globalThis.localStorage={getItem:k=>prefs.get(k)??null};
const js=(await build({entryPoints:['src/lobby-music.ts'],bundle:true,write:false,format:'esm',platform:'browser'})).outputFiles[0].text;
const m=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const intro=new AudioStub('intro');intro.volume=.35;intro.play();m.handoffIntroMusic(intro,.4);const lobby=m.lobbyTrack();assert.equal(lobby.volume,0);
await new Promise(r=>setTimeout(r,180));assert.ok(intro.volume>0&&intro.volume<.35);assert.ok(lobby.volume>0&&lobby.volume<.12);assert.equal(intro.paused,false);
m.setLobbyMusic(true);assert.ok(lobby.volume<.12,'controller does not jump to full volume during fade');await new Promise(r=>setTimeout(r,300));assert.equal(intro.paused,true);assert.equal(intro.volume,0);assert.equal(lobby.volume,.12);assert.equal(lobby.currentTime,11);
m.setLobbyMusic(false);assert.equal(lobby.paused,true);m.setLobbyMusic(true);assert.equal(m.lobbyTrack(),lobby);assert.equal(lobby.currentTime,11);
const second=new AudioStub('intro');m.handoffIntroMusic(second,2);m.setLobbyMusic(false);assert.equal(second.paused,true);assert.equal(lobby.paused,true);
prefs.set('mortplash-sound','off');const muted=new AudioStub('intro');muted.muted=true;m.handoffIntroMusic(muted);assert.equal(lobby.paused,true);assert.equal(muted.paused,true);
prefs.set('mortplash-sound','on');prefs.set('mortplash-music-phone','off');const quietLobby=new AudioStub('intro');quietLobby.volume=.35;quietLobby.play();m.handoffIntroMusic(quietLobby,.2);assert.equal(quietLobby.paused,false);assert.equal(lobby.paused,true);await new Promise(r=>setTimeout(r,100));assert.ok(quietLobby.volume>0&&quietLobby.volume<.35);await new Promise(r=>setTimeout(r,160));assert.equal(quietLobby.volume,0);assert.equal(quietLobby.paused,true);assert.equal(lobby.paused,true);
console.log('PASS: gradual complementary fades, no controller volume jump, shared playhead preserved, mute and cancellation.');
