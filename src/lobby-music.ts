import {playMedia} from './browser-compat';
import {LOBBY_TRACK,START_TRACK,GAME_START_MS} from './start-timing';

// Persistent soundtrack: screen components submit intent, never stop each
// other's tracks. A new track must actually start before the old one fades.
type Scene='lobby'|'results'|'start'|'fanfare'|'round'|'credits';
type Intent={scene:Scene;level:number;key:string;offset?:number;at?:number};
type Voice={audio:HTMLAudioElement;url:string;key:string;scene:Scene|'intro';level:number};
type Pending={voice:Voice;timer:ReturnType<typeof setTimeout>;fade?:ReturnType<typeof setInterval>};
const playlist=[LOBBY_TRACK,'/music/mortplash-lobby-2.mp3'];
const writingTrack='/music/question-mark-writing.mp3';
export function roundMusicUrl(key:string){const [,room='',round='1']=key.split(':');const flip=[...room].reduce((n,c)=>n+c.charCodeAt(0),0)%2;return round==='3'?writingTrack:playlist[(flip+(round==='2'?1:0))%2];}
const urls={results:'/music/question-mark-results.mp3',start:START_TRACK,fanfare:'/music/brass-winner.mp3',credits:'/music/mort1-credits.mp3'};
const pool=new Map<string,HTMLAudioElement>();
let index=0,duck=1,voiceDuck=false,rewardDuck=false,rewardTimer:ReturnType<typeof setTimeout>|null=null,intent:Intent|null=null,current:Voice|null=null,pending:Pending|null=null;
let retryTimer:ReturnType<typeof setTimeout>|null=null,stopFade:ReturnType<typeof setInterval>|null=null;
let lastError='',status='idle',fadeLength=650;
let lastTime=0,lastProgress=0;
const completed=new Set<string>();
const urlFor=(s:Scene,key:string)=>s==='lobby'?playlist[index]:s==='round'?roundMusicUrl(key):urls[s];
const level=()=> (intent?.level??0)*duck;
const voiceLevel=(v:Voice)=>v.level*duck;
function volume(t:HTMLAudioElement,v:number){try{t.volume=Math.max(0,Math.min(1,v));}catch{}}
// iOS may ignore element volume; use an immediate handoff once the next
// track is actually playing, rather than an unsupported volume fade.
function canFade(t:HTMLAudioElement){if(typeof navigator!=='undefined'&&(/iPhone|iPad|iPod/i.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))return false;const v=t.volume;try{const probe=v===.31?.32:.31;t.volume=probe;const ok=Math.abs(t.volume-probe)<.01;t.volume=v;return ok;}catch{return false;}}
function clearRetry(){if(retryTimer!==null)clearTimeout(retryTimer);retryTimer=null;}
function later(){if(!intent||retryTimer!==null)return;retryTimer=setTimeout(()=>{retryTimer=null;retryLobbyMusic();},1200);}
function clearStop(){if(stopFade!==null)clearInterval(stopFade);stopFade=null;}
function cancelPending(){const p=pending;if(!p)return;pending=null;clearTimeout(p.timer);if(p.fade!==undefined)clearInterval(p.fade);if(!intent||p.voice.audio!==current?.audio)p.voice.audio.pause();if(current&&intent)volume(current.audio,voiceLevel(current));}
function record(message:string){lastError=message;status='recovering';}
function get(url:string){
 const existing=pool.get(url);if(existing)return existing;
 const t=new Audio(url);t.preload='metadata';t.autoplay=false;t.loop=false;volume(t,0);pool.set(url,t);
 t.addEventListener('ended',()=>{
  if(current?.audio!==t||!intent)return;
  if(current.scene==='fanfare'){completed.add(current.key);try{sessionStorage.setItem('mortplash-fanfare:'+current.key,'played');}catch{}status='complete';return;}
  if(current.scene==='lobby'&&intent.scene==='lobby')index=(playlist.indexOf(current.url)+1)%playlist.length;
  if(!pending)retryLobbyMusic();
 });
 t.addEventListener('timeupdate',()=>{
  if(current?.audio!==t||current.scene!=='lobby'||intent?.scene!=='lobby'||pending||document.hidden||t.paused||!Number.isFinite(t.duration))return;
  // Start the alternate track just before the old one ends. Changing index once
  // prevents repeated restarts while a slow incoming track is retried.
  const remaining=t.duration-t.currentTime;
  if(remaining>0&&remaining<=.9&&playlist[index]===current.url){
   index=(index+1)%playlist.length;retryLobbyMusic();
  }
 });
 t.addEventListener('error',()=>{if(pending?.voice.audio===t)fail(pending,'Media error');else if(current?.audio===t){record('Media error');later();}});
 t.addEventListener('waiting',()=>{if(current?.audio===t){status='buffering';lastProgress=performance.now();later();}});
 t.addEventListener('playing',()=>{if(current?.audio===t){status='playing';lastProgress=performance.now();}});
 return t;
}
// Only the host calls this; reuse the same media elements across all screens.
export function preloadShowMusic(){get(playlist[index]);get(playlist[(index+1)%playlist.length]);}
function complete(v:Voice){v.level=intent?.level??v.level;current=v;lastTime=v.audio.currentTime;lastProgress=performance.now();lastError='';status='playing';}
function fail(p:Pending,message:string){
 if(pending!==p)return;
 cancelPending();record(message);later();
 // The winner cue should never linger under the credits after a failed
 // music fetch. Keep the ordinary gameplay handoff fallback unchanged.
 if(p.voice.scene==='credits'&&current?.scene==='fanfare')current.audio.pause();
 // An old track is a useful fallback, even when the incoming play() is blocked.
 if(current&&current.audio!==p.voice.audio&&current.scene!=='fanfare'&&current.audio.paused&&!current.audio.ended)void playMedia(current.audio).catch(()=>{});
}
function start(v:Voice,resume=false){
 if(!intent||document.hidden)return;
 cancelPending();
 const t=v.audio,old=current;
 if(t.error){try{t.load();}catch{}}
 t.loop=v.scene==='results'||v.scene==='start'||v.scene==='round'||v.scene==='credits';t.muted=false;
 if(!resume){
  if(v.scene==='start'){try{t.currentTime=Math.max(0,(intent.offset??0)+(performance.now()-(intent.at??performance.now()))/1000);}catch{}}
  else if(v.scene==='fanfare'||v.scene==='credits'||t.ended){try{t.currentTime=0;}catch{}}
  // The second retained lobby recording has 1.17s of leading silence.
  if(v.scene==='lobby'&&v.url===playlist[1]&&t.currentTime<1.2){try{t.currentTime=1.2;}catch{}}
 }
 const crossfade=!!old&&old.audio!==t&&canFade(t)&&canFade(old.audio);
 if(t!==old?.audio){volume(t,crossfade?0:level());
  // The old lobby recording may reach its end while the new file buffers.
  // Let it loop temporarily rather than introducing silence.
  if(old?.scene==='lobby'&&!old.audio.ended)old.audio.loop=true;
 }
 // In fixed-volume browsers the old implementation paused here, before
 // play() had even resolved. Keep it audible through loading and rejection.
 const p:Pending={voice:v,timer:setTimeout(()=>fail(p,'Playback timed out'),4000)};pending=p;status='loading';
 let promise:Promise<void>;
 try{promise=t.play();}catch(e){fail(p,e instanceof Error?e.name:'Playback failed');return;}
 void Promise.resolve(promise).then(()=>{
  if(pending!==p){if(!intent||pending?.voice.audio!==t&&(current?.audio!==t||current.key!==intent.key))t.pause();return;}
  if(!intent||document.hidden){cancelPending();return;}
  if(t.paused||t.ended){fail(p,'Track did not start');return;}
  clearTimeout(p.timer);
  if(!crossfade||!old||old.audio===t||old.audio.paused||old.audio.ended){pending=null;if(old&&old.audio!==t){old.audio.pause();if(old.scene==='lobby')old.audio.loop=false;}volume(t,level());fadeLength=650;complete(v);return;}
  const from=old.audio.volume,started=performance.now(),duration=fadeLength,initialDuck=duck;
  fadeLength=650;status='crossfading';
  p.fade=setInterval(()=>{
   if(pending!==p)return;
   if(t.paused||t.ended||t.error){fail(p,'Track stopped during crossfade');return;}
   const progress=Math.min(1,(performance.now()-started)/duration);
   volume(old.audio,from*(1-progress)*duck/initialDuck);volume(t,level()*progress);
   if(progress>=1){clearInterval(p.fade);pending=null;old.audio.pause();if(old.scene==='lobby')old.audio.loop=false;volume(old.audio,0);complete(v);}
  },40);
 }).catch(e=>fail(p,e instanceof Error?e.name:'Playback rejected'));
}
export function retryLobbyMusic(_gesture=false){
 if(!intent||document.hidden)return;
 if(pending)return; // Rapid taps must not restart unresolved play().
 const wanted=intent;
 if(wanted.scene==='fanfare'&&(completed.has(wanted.key)||(!current||current.key!==wanted.key)&&heard(wanted.key))){status='complete';return;}
 const url=urlFor(wanted.scene,wanted.key),same=current?.url===url&&current.key===wanted.key;
 if(same&&current){
  const t=current.audio;
  if(wanted.scene==='lobby')t.loop=false;
  if(t.ended&&wanted.scene==='fanfare'){completed.add(wanted.key);status='complete';return;}
  if(!t.paused&&!t.ended&&!t.error){
   // Detect a media element reporting "playing" while its playhead is frozen.
   if(t.currentTime!==lastTime){lastTime=t.currentTime;lastProgress=performance.now();}
   if(typeof t.readyState==='number'&&performance.now()-lastProgress>5000){record('Playback stalled');t.pause();start(current,true);}
   return;
  }
  if(t.ended){try{t.currentTime=0;}catch{}}start(current,true);return;
 }
 start({audio:get(url),url,key:wanted.key,scene:wanted.scene,level:wanted.level});
}
function heard(key:string){try{return sessionStorage.getItem('mortplash-fanfare:'+key)==='played';}catch{return false;}}
function request(next:Intent){
 clearStop();const changed=!intent||intent.scene!==next.scene||intent.key!==next.key;
 intent=next;
 if(changed){clearRetry();cancelPending();if(next.scene==='round'||current?.scene==='round')fadeLength=1500;}
 if(current&&!pending&&current.scene===next.scene&&current.key===next.key&&current.url===urlFor(next.scene,next.key)){current.level=next.level;volume(current.audio,voiceLevel(current));}
 retryLobbyMusic();
}
function stop(seconds=0){
 intent=null;clearRetry();cancelPending();clearStop();status='idle';lastError='';if(rewardTimer!==null)clearTimeout(rewardTimer);rewardTimer=null;rewardDuck=false;duck=voiceDuck?.25:1;
 const v=current;if(!v)return;
 if(seconds>0&&!v.audio.paused&&canFade(v.audio)){const from=v.audio.volume,at=performance.now();stopFade=setInterval(()=>{const p=Math.min(1,(performance.now()-at)/(seconds*1000));volume(v.audio,from*(1-p));if(p>=1){clearStop();v.audio.pause();}},40);}
 else v.audio.pause();
}
function updateDuck(){duck=Math.min(voiceDuck?.25:1,rewardDuck?.50:1);if(current&&!stopFade&&intent&&pending?.fade===undefined)volume(current.audio,voiceLevel(current));}
export function setLobbyDuck(active:boolean){voiceDuck=active;updateDuck();}
export function duckMusicForReward(ms:number){if(rewardTimer!==null)clearTimeout(rewardTimer);rewardDuck=true;updateDuck();rewardTimer=setTimeout(()=>{rewardTimer=null;rewardDuck=false;updateDuck();},ms);}
export function lobbyTrack(){return pending?.voice.audio??current?.audio??get(playlist[index]);}
export function lobbyMusicPlaying(){return !!intent&&!!current&&!current.audio.paused&&!current.audio.ended;}
export function setLobbyMusic(active:boolean,level=.12,mode:'lobby'|'results'='lobby',fade=false){
 if(!active){stop(fade?.45:0);return;}
 request({scene:mode,key:mode,level});
}
// Leaving the winner display consumes its fanfare even if the long recording
// hasn't reached its end. Credits and replay must not restart the old cue.
export function completeFanfare(key:string){completed.add(key);try{sessionStorage.setItem('mortplash-fanfare:'+key,'played')}catch{}}
export function fadeOutShowMusic(seconds=.35){stop(seconds);}
export function setShowMusic(mode:Scene|null,level=.12,key:string=mode??'',deadline=0,serverTime=Date.now(),startDuration=GAME_START_MS){
 if(!mode){stop();return;}
 if(mode==='fanfare'&&(completed.has(key)||heard(key))){stop();status='complete';return;}
 const offset=mode==='start'?Math.max(0,(startDuration-(deadline-serverTime))/1000):undefined;
 request({scene:mode,key,level,offset,at:performance.now()});
}
export function handoffIntroMusic(intro:HTMLAudioElement,seconds=3,continueLobby=true){
 let enabled=continueLobby;try{enabled=enabled&&localStorage.getItem('mortplash-sound')!=='off'&&localStorage.getItem('mortplash-music-tv')!=='off';}catch{}
 if(current?.audio===intro&&intent?.scene==='lobby')return;
 stop();current={audio:intro,url:intro.src,key:'intro',scene:'intro',level:intro.volume};
 if(intro.muted||document.hidden){stop();return;}
 if(!enabled){stop(seconds);return;}
 // Do not raise the intro volume to the lobby level before the new track starts.
 intent={scene:'lobby',key:'lobby',level:.12};fadeLength=seconds*1000;
 start({audio:get(playlist[index]),url:playlist[index],key:'lobby',scene:'lobby',level:.12});
}
export function musicDiagnostics(){
 return {desired:intent?.scene??'off',track:current?.url.split('/').pop()??'',incoming:pending?.voice.url.split('/').pop()??'',status,volume:current?.audio.volume??0,paused:current?.audio.paused??true,position:Math.round(current?.audio.currentTime??0),error:lastError};
}
