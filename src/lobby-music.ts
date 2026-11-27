// Shared across intro and game controllers. Never reset currentTime at handoff.
let track:HTMLAudioElement|null=null;
export function lobbyTrack(){if(!track){track=new Audio('/music/mortplash-lobby.mp3');track.loop=true;track.preload='auto';}return track;}
export function setLobbyMusic(active:boolean){const t=lobbyTrack();if(!active){t.pause();return;}t.muted=false;t.volume=.12;if(t.paused)void t.play().catch(()=>{});}
