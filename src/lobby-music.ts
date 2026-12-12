import {LOBBY_TRACK} from './start-timing';
// One player survives lobby, writing, intro and admin navigation.
let track:HTMLAudioElement|null=null;
let transition:{intro:HTMLAudioElement;timer:ReturnType<typeof setInterval>}|null=null;
const playlist=[LOBBY_TRACK,'/music/mortplash-lobby-2.mp3'];
let trackIndex=0,targetVolume=.12,duck=1;
export function setLobbyDuck(active:boolean){duck=active?.25:1;if(track&&!transition)track.volume=targetVolume*duck;}
export function lobbyTrack(){if(!track){track=new Audio(playlist[trackIndex]);track.loop=false;track.preload='auto';track.addEventListener('ended',()=>{trackIndex=(trackIndex+1)%playlist.length;track!.src=playlist[trackIndex];track!.volume=targetVolume*duck;if(desired)void track!.play().catch(()=>{});});}return track;}
let desired=false;
export function lobbyMusicPlaying(){return desired&&!!track&&!track.paused;}
export function retryLobbyMusic(){if(desired&&track?.paused)void track.play().catch(()=>{});}
export function setLobbyMusic(active:boolean,volume=.12){desired=active;targetVolume=volume;const t=lobbyTrack();if(!active){if(transition){clearInterval(transition.timer);transition.intro.pause();transition=null;}t.pause();return;}t.muted=false;if(!transition)t.volume=volume*duck;if(t.paused)void t.play().catch(()=>{});}
export function handoffIntroMusic(intro:HTMLAudioElement,seconds=3,continueLobby=true){
 if(transition?.intro===intro)return;
 if(transition){clearInterval(transition.timer);transition.intro.pause();transition=null;}
 let enabled=continueLobby;try{enabled=enabled&&localStorage.getItem('mortplash-sound')!=='off'&&localStorage.getItem('mortplash-music-phone')!=='off';}catch{}
 if(intro.muted||document.hidden){intro.pause();return;}
 const lobby=continueLobby?lobbyTrack():null,from=intro.volume,start=performance.now();if(lobby){lobby.volume=0;lobby.muted=false;}
 desired=enabled;if(enabled&&lobby)void lobby.play().catch(()=>{});else lobby?.pause();
 const state={intro,timer:setInterval(()=>{const p=Math.min(1,(performance.now()-start)/(seconds*1000));intro.volume=from*(1-p);if(lobby)lobby.volume=enabled?targetVolume*p*duck:0;if(p===1){clearInterval(state.timer);intro.pause();if(transition===state)transition=null;}},40)};
 transition=state;
}
