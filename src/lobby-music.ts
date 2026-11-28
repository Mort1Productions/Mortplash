import {LOBBY_TRACK} from './start-timing';
// One player survives lobby, writing, intro and admin navigation.
let track:HTMLAudioElement|null=null;
let transition:{intro:HTMLAudioElement;timer:ReturnType<typeof setInterval>}|null=null;
export function lobbyTrack(){if(!track){track=new Audio(LOBBY_TRACK);track.loop=true;track.preload='auto';}return track;}
let desired=false;
export function lobbyMusicPlaying(){return desired&&!!track&&!track.paused;}
export function retryLobbyMusic(){if(desired&&track?.paused)void track.play().catch(()=>{});}
export function setLobbyMusic(active:boolean,volume=.12){desired=active;const t=lobbyTrack();if(!active){if(transition){clearInterval(transition.timer);transition.intro.pause();transition=null;}t.pause();return;}t.muted=false;if(!transition)t.volume=volume;if(t.paused)void t.play().catch(()=>{});}
export function handoffIntroMusic(intro:HTMLAudioElement,seconds=3){
 if(transition?.intro===intro)return;
 if(transition){clearInterval(transition.timer);transition.intro.pause();transition=null;}
 let enabled=true;try{enabled=localStorage.getItem('mortplash-sound')!=='off'&&localStorage.getItem('mortplash-music-phone')!=='off';}catch{}
 if(intro.muted||document.hidden){intro.pause();return;}
 const lobby=lobbyTrack(),from=intro.volume,start=performance.now();lobby.volume=0;lobby.muted=false;
 desired=enabled;if(enabled)void lobby.play().catch(()=>{});else lobby.pause();
 const state={intro,timer:setInterval(()=>{const p=Math.min(1,(performance.now()-start)/(seconds*1000));intro.volume=from*(1-p);lobby.volume=enabled?.12*p:0;if(p===1){clearInterval(state.timer);intro.pause();if(transition===state)transition=null;}},40)};
 transition=state;
}
