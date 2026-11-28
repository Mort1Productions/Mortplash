// One lobby element survives the intro, joining and lobby polling. Never reset
// its playhead at handoff. The outgoing intro stays owned here until it fades.
export const LOBBY_VOLUME=.12;
export const INTRO_HANDOFF_MS=2400;
let track:HTMLAudioElement|null=null;
let outgoing:HTMLAudioElement|null=null;
let frame:number|null=null;
let active=false;
export function lobbyTrack(){if(!track){track=new Audio('/music/mortplash-lobby.mp3');track.loop=true;track.preload='auto';}return track;}
function cancelFade(){if(frame!==null)cancelAnimationFrame(frame);frame=null;}
function retireIntro(){outgoing?.pause();outgoing=null;}
function play(t:HTMLAudioElement){if(t.paused)void t.play().catch(()=>{});}
export function setLobbyMusic(enabled:boolean){
 active=enabled&&!document.hidden;
 const t=lobbyTrack();
 if(!active){cancelFade();t.pause();retireIntro();return;}
 t.muted=false;
 if(frame===null)t.volume=LOBBY_VOLUME;
 play(t);
}
export function handoffIntroMusic(intro:HTMLAudioElement,enabled:boolean){
 cancelFade();retireIntro();outgoing=intro;
 active=enabled&&!document.hidden;
 const t=lobbyTrack(),from=intro.volume,start=performance.now();
 t.volume=0;t.muted=false;
 if(active)play(t);
 const fade=(now:number)=>{
  const progress=Math.min(1,(now-start)/INTRO_HANDOFF_MS);
  // Equal-power overlap avoids a quiet dip while replacing the short intro
  // recording with the supplied looping lobby track.
  intro.volume=from*Math.cos(progress*Math.PI/2);
  t.volume=active?LOBBY_VOLUME*Math.sin(progress*Math.PI/2):0;
  if(progress<1){frame=requestAnimationFrame(fade);return;}
  frame=null;retireIntro();
 };
 frame=requestAnimationFrame(fade);
}
