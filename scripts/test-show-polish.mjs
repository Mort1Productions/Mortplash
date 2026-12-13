// Release-specific checks use the real modules with deterministic audio stubs.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFile,access} from 'node:fs/promises';
const require=createRequire(import.meta.url);
async function load(entry){
 const code=(await build({entryPoints:[entry],bundle:true,write:false,format:'cjs',platform:'node',packages:'external',jsx:'automatic'})).outputFiles[0].text;
 const mod={exports:{}};new Function('require','module','exports',code)(require,mod,mod.exports);return mod.exports;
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
const themes=JSON.parse(await readFile('src/theme-metadata.json','utf8'));
const {ThemeBadge,themeName}=await load('src/theme-picker.tsx');
for(const theme of themes){const html=renderToStaticMarkup(createElement(ThemeBadge,{id:theme.id}));assert.ok(html.includes('data-theme-art="en"'));assert.ok(html.includes('<svg'));assert.ok(html.includes('data-theme="'+theme.id+'"'));if(theme.name.toLowerCase()!==themeName(theme.id).toLowerCase())assert.ok(!html.includes('/themes/atlas'),'translated theme must not use Norwegian lettering');}
assert.equal(themes.length,21);
const m=await load('src/lobby-music.ts');
const {Announcer}=await load('src/announcer.ts');
// Manual timer advancement: no real sleeps, autoplay/network or flaky clocks.
let clock=0,id=0;const tasks=new Map(),native={setTimeout,clearTimeout,setInterval,clearInterval,performance:globalThis.performance,fetch:globalThis.fetch};
globalThis.performance={now:()=>clock};
const schedule=(fn,ms,repeat)=>{const n=++id;tasks.set(n,{fn,ms,repeat,next:clock+ms});return n;};
globalThis.setInterval=(fn,ms)=>schedule(fn,ms,true);globalThis.setTimeout=(fn,ms)=>schedule(fn,ms,false);globalThis.clearInterval=globalThis.clearTimeout=n=>tasks.delete(n);
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const advance=async(ms)=>{const end=clock+ms;while(true){const next=[...tasks].filter(([,t])=>t.next<=end).sort((a,b)=>a[1].next-b[1].next)[0];if(!next)break;const [key,t]=next;clock=t.next;if(t.repeat)t.next+=t.ms;else tasks.delete(key);t.fn();await flush();}clock=end;await flush();};
const audio=[];
class AudioStub{constructor(src){this.src=src;this.paused=true;this.volume=1;this.currentTime=11;this.muted=false;this.ended=false;this.error=null;audio.push(this);}addEventListener(){}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}}
globalThis.Audio=AudioStub;globalThis.document={hidden:false};const prefs=new Map();globalThis.localStorage={getItem:k=>prefs.get(k)??null};
try{
 const intro=new AudioStub('intro');intro.volume=.35;await intro.play();m.handoffIntroMusic(intro,.4);const lobby=m.lobbyTrack();assert.equal(lobby.volume,0);
 await advance(180);assert.ok(lobby.volume>0&&lobby.volume<.12);m.setLobbyMusic(true);await advance(300);assert.ok(intro.paused);assert.equal(lobby.volume,.12);
 m.setLobbyMusic(true,.075,'lobby');assert.equal(m.lobbyTrack(),lobby);assert.equal(lobby.currentTime,11);
 m.setLobbyDuck(true);assert.equal(lobby.volume,.075*.25);m.setLobbyDuck(false);
 m.setLobbyMusic(true,.105,'results');await flush();assert.equal(lobby.paused,false);await advance(320);const result=audio.at(-1);assert.ok(result.volume>0&&result.volume<.105);assert.equal(lobby.paused,false);await advance(400);assert.equal(lobby.paused,true);assert.equal(m.lobbyTrack(),result);assert.equal(result.volume,.105);
 result.pause();m.retryLobbyMusic();await flush();assert.equal(result.paused,false);
 m.setLobbyMusic(false);assert.equal(result.paused,true);
 prefs.set('mortplash-music-tv','off');const quiet=new AudioStub('intro');quiet.volume=.35;await quiet.play();m.handoffIntroMusic(quiet,.2);await advance(300);assert.equal(quiet.paused,true);assert.equal(result.paused,true);
 const heard=[],ducking=[],requests=new Map();
 globalThis.fetch=async url=>{const clip=url.split('/').at(-1).split('.')[0];requests.set(clip,(requests.get(clip)??0)+1);if(clip==='round-one'&&requests.get(clip)===1)throw Error('temporary fetch failure');return {ok:true,arrayBuffer:async()=>new TextEncoder().encode(clip).buffer};};
 const node=()=>({connect(){},disconnect(){}});
 const fake={state:'running',destination:{},decodeAudioData:async bytes=>({clip:new TextDecoder().decode(bytes)}),createGain:()=>({...node(),gain:{value:0}}),createDynamicsCompressor:()=>({...node(),threshold:{value:0},ratio:{value:0}}),createBufferSource(){return {...node(),buffer:null,onended:null,start(){heard.push(this.buffer.clip);queueMicrotask(()=>this.onended?.());},stop(){queueMicrotask(()=>this.onended?.());}};}};
 const announcer=new Announcer(fake,v=>ducking.push(v));announcer.play(['round-one','duel']);assert.equal(announcer.active,true);
 for(let i=0;i<8;i++)await flush();
 assert.deepEqual(heard,['round-one','duel']);assert.equal(requests.get('round-one'),2);assert.equal(announcer.active,false);assert.deepEqual(ducking,[false,true,false]);announcer.dispose();
}finally{Object.assign(globalThis,native);}
console.log('PASS: phase soundtrack, announcement cues/assets, all 21 English theme cards, intro handoff, crossfade, ducking, recovery, mute, and announcer sequence/retry.');
