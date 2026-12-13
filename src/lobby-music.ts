import {LOBBY_TRACK} from './start-timing';
type Scene='lobby'|'results';
const playlist=[LOBBY_TRACK,'/music/mortplash-lobby-2.mp3'];
let index=0,desired=false,scene:Scene='lobby',targetVolume=.12,duck=1;
let track:HTMLAudioElement|null=null,trackScene:Scene='lobby',incoming:HTMLAudioElement|null=null,fadeTimer:ReturnType<typeof setInterval>|null=null;
let introFade:{intro:HTMLAudioElement;timer:ReturnType<typeof setInterval>}|null=null;
let pauseTimer:ReturnType<typeof setInterval>|null=null;
let generation=0,retryTimer:ReturnType<typeof setTimeout>|null=null;
const urlFor=(mode:Scene)=>mode==='results'?'/music/question-mark-results.mp3':playlist[index];
const volume=()=>targetVolume*duck;
function setVolume(t:HTMLAudioElement,v:number){try{t.volume=Math.max(0,Math.min(1,v));}catch{}}
function clearRetry(){if(retryTimer)clearTimeout(retryTimer);retryTimer=null;}
function retryLater(){if(!desired||retryTimer)return;retryTimer=setTimeout(()=>{retryTimer=null;retryLobbyMusic();},2500);}
function play(t:HTMLAudioElement){return t.play().then(()=>true).catch(()=>false);}
function make(mode:Scene){
 const t=new Audio(urlFor(mode));t.preload='auto';t.loop=mode==='results';t.muted=false;setVolume(t,0);
 t.addEventListener('ended',()=>{if(t!==track||!desired)return;if(trackScene==='lobby')index=(index+1)%playlist.length;switchTo(scene,true);});
 t.addEventListener('error',()=>{if(t===track||t===incoming)retryLater();});
 return t;
}
function cancelSwitch(){generation++;if(fadeTimer)clearInterval(fadeTimer);fadeTimer=null;incoming?.pause();incoming=null;if(track)setVolume(track,volume());}
function cancelPause(){if(pauseTimer)clearInterval(pauseTimer);pauseTimer=null;}
function switchTo(mode:Scene,force=false){
 if(!desired)return;
 if(incoming&&!force&&mode===scene)return;
 if(track&&trackScene===mode&&!force&&!track.ended){setVolume(track,volume());retryLobbyMusic();return;}
 if(!track){track=make(mode);trackScene=mode;setVolume(track,volume());retryLobbyMusic();return;}
 cancelSwitch();const id=generation,t=make(mode),old=track;incoming=t;
 void play(t).then(ok=>{
  if(id!==generation||!desired){t.pause();return;}
  if(!ok){incoming=null;retryLater();return;}
  const start=performance.now(),from=old?.volume??0,duckAtStart=duck;
  fadeTimer=setInterval(()=>{
   if(id!==generation)return;
   const p=Math.min(1,(performance.now()-start)/650);
   if(old)setVolume(old,from*(1-p)*duck/duckAtStart);setVolume(t,volume()*p);
   if(p>=1){if(fadeTimer)clearInterval(fadeTimer);fadeTimer=null;old?.pause();track=t;trackScene=mode;incoming=null;}
  },40);
 });
}
export function setLobbyDuck(active:boolean){duck=active?.25:1;if(track&&!fadeTimer&&!introFade)setVolume(track,volume());}
export function lobbyTrack(){if(!track){track=make(scene);trackScene=scene;}return track;}
export function lobbyMusicPlaying(){return desired&&((!!track&&!track.paused)||(!!incoming&&!incoming.paused));}
export function retryLobbyMusic(){
 if(!desired||document.hidden)return;
 if(incoming)return;
 if(!track||trackScene!==scene||track.ended||track.error){switchTo(scene,true);return;}
 if(track.paused)void play(track).then(ok=>{if(!ok)retryLater();});
}
export function setLobbyMusic(active:boolean,level=.12,mode:Scene='lobby',fade=false){
 const was=desired,changed=scene!==mode;desired=active;targetVolume=level;scene=mode;
 if(!active){clearRetry();if(pauseTimer&&!fade)cancelPause();if(pauseTimer&&fade)return;const t=track,from=t?.volume??0;cancelSwitch();if(introFade){clearInterval(introFade.timer);introFade.intro.pause();introFade=null;}if(fade&&t&&!t.paused){const start=performance.now();pauseTimer=setInterval(()=>{const p=Math.min(1,(performance.now()-start)/450);setVolume(t,from*(1-p));if(p>=1){cancelPause();t.pause();}},35);}else t?.pause();return;}
 cancelPause();
 if(changed||!track){if(changed)cancelSwitch();switchTo(mode);return;}
 if(!fadeTimer&&!introFade)setVolume(track,volume());
 if(!was||track.paused)retryLobbyMusic();
}
export function handoffIntroMusic(intro:HTMLAudioElement,seconds=3,continueLobby=true){
 if(introFade?.intro===intro)return;
 if(introFade){clearInterval(introFade.timer);introFade.intro.pause();introFade=null;}
 let enabled=continueLobby;try{enabled=enabled&&localStorage.getItem('mortplash-sound')!=='off'&&localStorage.getItem('mortplash-music-tv')!=='off';}catch{}
 if(intro.muted||document.hidden){intro.pause();if(!enabled)setLobbyMusic(false);return;}
 cancelPause();cancelSwitch();scene='lobby';if(track&&trackScene!=='lobby'){track.pause();track=null;}
 const lobby=enabled?lobbyTrack():null,from=intro.volume,start=performance.now();desired=enabled;
 if(lobby){setVolume(lobby,0);void play(lobby).then(ok=>{if(!ok)retryLater();});}else track?.pause();
 const state={intro,timer:setInterval(()=>{const p=Math.min(1,(performance.now()-start)/(seconds*1000));setVolume(intro,from*(1-p));if(lobby)setVolume(lobby,volume()*p);if(p===1){clearInterval(state.timer);intro.pause();if(introFade===state)introFade=null;}},40)};
 introFade=state;
}
