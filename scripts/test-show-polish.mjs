// Release-specific checks use the real modules with deterministic audio stubs.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFile,access} from 'node:fs/promises';
const require=createRequire(import.meta.url);
async function load(entry,requireModule=require){
 const code=(await build({entryPoints:[entry],bundle:true,write:false,format:'cjs',platform:'node',packages:'external',jsx:'automatic'})).outputFiles[0].text;
 const mod={exports:{}};new Function('require','module','exports',code)(requireModule,mod,mod.exports);return mod.exports;
}
const timeline=await load('src/show-audio.ts');
const state=(phase,resultKind='question',round=1)=>({room:{code:'TEST',phase,round,resultKind,roundKind:round===1?'duel':'smuggle'},players:[],answers:[],serverTime:0});
for(const phase of ['write','setup','vote','shortlist','results'])assert.equal(timeline.showMusicMode(state(phase)),'writing');
for(const phase of ['mini','mini_results'])assert.equal(timeline.showMusicMode(state(phase)),'results');
assert.equal(timeline.showMusicMode(state('results','round')),'results');
assert.equal(timeline.showMusicMode(state('theme_roll')),null);
assert.equal(timeline.showMusicMode(state('finished')),null);
assert.deepEqual(timeline.showEvent(state('write')).clip,['round-one','duel']);
assert.deepEqual(timeline.showEvent(state('setup','question',2)).clip,['round-two','word-smuggling']);
assert.equal(timeline.showEvent(state('vote')).clip,undefined);
await access('public/intro/sfx/mortplash-announcer.mp3');
for(const clip of timeline.ANNOUNCER_CLIPS)await access('public/announcer/'+clip+'.mp3');
for(const path of ['mortplash-lobby-v2','mortplash-lobby-2','question-mark-results','mortplash-start','brass-winner'])await access('public/music/'+path+'.mp3');
await access('public/themes/english-atlas.webp');
const themes=JSON.parse(await readFile('src/theme-metadata.json','utf8'));
const {ThemeBadge,themeName}=await load('src/theme-picker.tsx');
for(const theme of themes){const html=renderToStaticMarkup(createElement(ThemeBadge,{id:theme.id}));assert.ok(html.includes('data-theme-art="en"'));assert.ok(html.includes('<svg'));assert.ok(html.includes('data-theme="'+theme.id+'"'));if(theme.name.toLowerCase()!==themeName(theme.id).toLowerCase())assert.ok(html.includes('/themes/english-atlas.webp'),'translated theme must use generated English artwork');}
assert.equal(themes.length,21);
const m=await load('src/lobby-music.ts');
const {Announcer}=await load('src/announcer.ts');
assert.equal(new Set([1,2,3].map(r=>m.roundMusicUrl('round:TEST:'+r))).size,3);assert.equal(m.roundMusicUrl('round:TEST:3'),'/music/question-mark-writing.mp3');await access('public/music/question-mark-writing.mp3');
// Manual timer advancement: no real sleeps, autoplay/network or flaky clocks.
let clock=0,id=0;const tasks=new Map(),native={setTimeout,clearTimeout,setInterval,clearInterval,performance:globalThis.performance,fetch:globalThis.fetch};
globalThis.performance={now:()=>clock};
const schedule=(fn,ms,repeat)=>{const n=++id;tasks.set(n,{fn,ms,repeat,next:clock+ms});return n;};
globalThis.setInterval=(fn,ms)=>schedule(fn,ms,true);globalThis.setTimeout=(fn,ms)=>schedule(fn,ms,false);globalThis.clearInterval=globalThis.clearTimeout=n=>tasks.delete(n);
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const advance=async(ms)=>{await flush();const end=clock+ms;while(true){const next=[...tasks].filter(([,t])=>t.next<=end).sort((a,b)=>a[1].next-b[1].next)[0];if(!next)break;const [key,t]=next;clock=t.next;if(t.repeat)t.next+=t.ms;else tasks.delete(key);t.fn();await flush();}clock=end;await flush();};
const audio=[],playBehavior=new Map(),prefsSession=new Map();globalThis.sessionStorage={getItem:k=>prefsSession.get(k)??null,setItem:(k,v)=>prefsSession.set(k,v)};
class AudioStub{constructor(src){this.src=src;this.paused=true;this.volume=1;this.currentTime=11;this.muted=false;this.ended=false;this.error=null;this.listeners=new Map();audio.push(this);}addEventListener(name,fn){this.listeners.set(name,fn);}emit(name){this.listeners.get(name)?.();}play(){const behavior=playBehavior.get(this.src);if(behavior)return behavior(this);this.paused=false;this.ended=false;return Promise.resolve();}pause(){this.paused=true;}}
globalThis.Audio=AudioStub;globalThis.document={hidden:false};const prefs=new Map();globalThis.localStorage={getItem:k=>prefs.get(k)??null};
try{
 const intro=new AudioStub('intro');intro.volume=.35;await intro.play();m.handoffIntroMusic(intro,.4);const lobby=m.lobbyTrack();assert.equal(lobby.volume,0);
 await advance(180);assert.ok(lobby.volume>0&&lobby.volume<.12);m.setLobbyMusic(true);await advance(300);assert.ok(intro.paused);assert.equal(lobby.volume,.12);
 m.setLobbyMusic(true,.075,'lobby');assert.equal(m.lobbyTrack(),lobby);assert.equal(lobby.currentTime,11);
 m.setLobbyDuck(true);assert.equal(lobby.volume,.075*.25);m.setLobbyDuck(false);
 m.duckMusicForReward(950);assert.equal(lobby.volume,.075*.5);m.setLobbyDuck(true);assert.equal(lobby.volume,.075*.25);await advance(1000);assert.equal(lobby.volume,.075*.25);m.setLobbyDuck(false);assert.equal(lobby.volume,.075);
 m.setLobbyMusic(true,.105,'results');await flush();assert.equal(lobby.paused,false);await advance(320);const result=audio.at(-1);assert.ok(result.volume>0&&result.volume<.105);assert.equal(lobby.paused,false);await advance(400);assert.equal(lobby.paused,true);assert.equal(m.lobbyTrack(),result);assert.equal(result.volume,.105);
 result.pause();m.retryLobbyMusic();await flush();assert.equal(result.paused,false);
 m.setLobbyMusic(false);assert.equal(result.paused,true);
 prefs.set('mortplash-music-tv','off');const quiet=new AudioStub('intro');quiet.volume=.35;await quiet.play();m.handoffIntroMusic(quiet,.2);await advance(300);assert.equal(quiet.paused,true);assert.equal(result.paused,true);
 // A hanging incoming play promise must not silence the outgoing track.
 prefs.delete('mortplash-music-tv');m.setShowMusic('lobby',.075);await flush();await advance(800);
 assert.equal(lobby.paused,false);
 const resultsUrl='/music/question-mark-results.mp3',startUrl='/music/mortplash-start.mp3';
 let releaseStale;
 playBehavior.set(resultsUrl,t=>new Promise(resolve=>{releaseStale=()=>{t.paused=false;resolve();};}));
 m.setShowMusic('results',.105);await flush();await advance(4100);
 assert.equal(lobby.paused,false,'old track stays audible during a stalled transition');
 assert.equal(m.musicDiagnostics().error,'Playback timed out');
 playBehavior.delete(resultsUrl);await advance(1900);
 assert.equal(m.musicDiagnostics().track,'question-mark-results.mp3');assert.equal(result.paused,false);assert.equal(lobby.paused,true);
 releaseStale();await flush();assert.equal(result.paused,false,'stale completion cannot pause the current track');
 // Rejected autoplay remains recoverable without a new screen.
 playBehavior.set(startUrl,()=>Promise.reject(new Error('blocked')));
 m.setShowMusic('start',.35,'room:start',18000,0);await flush();
 assert.equal(result.paused,false);assert.equal(m.musicDiagnostics().status,'recovering');
 playBehavior.delete(startUrl);m.retryLobbyMusic(true);await flush();await advance(800);
 const start=audio.find(t=>t.src===startUrl);assert.equal(start.paused,false);assert.equal(result.paused,true);
 // A quick transition supersedes an unresolved earlier request.
 playBehavior.set(resultsUrl,()=>new Promise(()=>{}));m.setShowMusic('results',.105);await flush();
 m.setShowMusic('lobby',.075);await flush();await advance(800);playBehavior.delete(resultsUrl);
 assert.equal(lobby.paused,false);assert.equal(start.paused,true);
 // One-shot fanfare does not replay after the end event.
 m.setShowMusic('fanfare',.24,'room');await flush();await advance(800);
 const fan=audio.find(t=>t.src==='/music/brass-winner.mp3');assert.equal(fan.paused,false);
 fan.ended=true;fan.paused=true;fan.emit('ended');m.retryLobbyMusic();assert.equal(fan.paused,true);
 m.setShowMusic('fanfare',.24,'room');await flush();assert.equal(fan.paused,true);
 m.setShowMusic(null);
 m.setShowMusic('round',.085,'round:TEST:1');await flush();await advance(1600);
 const r1=m.lobbyTrack();assert.equal(r1.src,m.roundMusicUrl('round:TEST:1'));r1.currentTime=19;
 m.setShowMusic('round',.085,'round:TEST:1');await flush();assert.equal(r1.currentTime,19);
 m.setShowMusic('round',.085,'round:TEST:2');await flush();await advance(800);assert.equal(r1.paused,false);await advance(800);assert.equal(r1.paused,true);
 assert.equal(m.lobbyTrack().src,m.roundMusicUrl('round:TEST:2'));
 m.setShowMusic('round',.085,'round:TEST:3');await flush();await advance(1600);assert.equal(m.lobbyTrack().src,m.roundMusicUrl('round:TEST:3'));
 m.setShowMusic(null);
 const heard=[],ducking=[],requests=new Map();
 globalThis.fetch=async url=>{const clip=url.split('/').at(-1).split('.')[0];requests.set(clip,(requests.get(clip)??0)+1);if(clip==='round-one'&&requests.get(clip)===1)throw Error('temporary fetch failure');return {ok:true,arrayBuffer:async()=>new TextEncoder().encode(clip).buffer};};
 const node=()=>({connect(){},disconnect(){}});
 const fake={state:'running',destination:{},decodeAudioData:async bytes=>({clip:new TextDecoder().decode(bytes)}),createGain:()=>({...node(),gain:{value:0}}),createDynamicsCompressor:()=>({...node(),threshold:{value:0},ratio:{value:0}}),createBufferSource(){return {...node(),buffer:null,onended:null,start(){heard.push(this.buffer.clip);queueMicrotask(()=>this.onended?.());},stop(){queueMicrotask(()=>this.onended?.());}};}};
 const announcer=new Announcer(fake,v=>ducking.push(v));const announcement=announcer.play(['round-one','duel']);assert.equal(announcer.active,true);
 assert.equal(await announcement,true);
 assert.deepEqual(heard,['round-one','duel']);assert.equal(requests.get('round-one'),2);assert.equal(announcer.active,false);assert.deepEqual(ducking,[false,true,false]);announcer.dispose();
}finally{Object.assign(globalThis,native);}
console.log('PASS: phase soundtrack, announcement cues/assets, all 21 English theme cards, intro handoff, crossfade, ducking, recovery, mute, and announcer sequence/retry, stalled tracks, blocked playback, rapid transitions and one-shot fanfare.');

// Exercise the actual scroll-reset hook with a deterministic DOM and dependency runner.
let hookIndex=0,scrollCalls=0,frames=[],effects=[];
const stubReact={useLayoutEffect(fn,deps){const i=hookIndex++,old=effects[i];if(old&&deps.every((v,j)=>Object.is(v,old.deps[j])))return;old?.cleanup?.();effects[i]={deps,cleanup:fn()};}};
const viewport=await load('src/round-viewport.ts',id=>id==='react'?stubReact:require(id));
const shell={scrollTop:300,scrollLeft:12,contains:()=>false};
const root={setAttribute(){},removeAttribute(){},toggleAttribute(){},style:{setProperty(){},removeProperty(){}}};
globalThis.HTMLElement=class{};globalThis.innerWidth=390;globalThis.innerHeight=700;
globalThis.document={documentElement:root,querySelector:()=>shell,activeElement:null};
globalThis.window={scrollTo(){scrollCalls++;},addEventListener(){},removeEventListener(){}};
globalThis.requestAnimationFrame=fn=>{frames.push(fn);return frames.length;};globalThis.cancelAnimationFrame=()=>{};
const render=key=>{hookIndex=0;viewport.useRoundViewport(true,key);const pending=frames;frames=[];pending.forEach(fn=>fn());};
render('room:write:1');assert.equal(shell.scrollTop,0);assert.equal(shell.scrollLeft,0);const calls=scrollCalls;
shell.scrollTop=420;render('room:write:1');assert.equal(shell.scrollTop,420);assert.equal(scrollCalls,calls);
render('room:results:1');assert.equal(shell.scrollTop,0);assert.ok(scrollCalls>calls);
shell.scrollTop=250;render('room:write:2');assert.equal(shell.scrollTop,0);
effects.forEach(e=>e.cleanup?.());console.log('PASS: mobile scroll resets on phase/question transitions, not ordinary updates.');
