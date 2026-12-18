import {playMedia} from './browser-compat';
import {GAME_START_MS,START_TRACK} from './start-timing';
let cue:HTMLAudioElement|null=null;
let key:string|null=null;
let timer:ReturnType<typeof setInterval>|null=null;
let deadline=0,offset=0;
let timelineKey:string|null=null,duck=1;
export function setStartDuck(active:boolean){duck=active?.25:1;}
export function startMusicPlaying(){return !!key&&!!cue&&!cue.paused;}
const left=()=>deadline-Date.now()-offset;
export function retryStartMusic(){if(key&&cue&&cue.paused&&left()>0)void playMedia(cue).catch(()=>{});}
export function setStartMusic(nextKey:string|null,end=0,serverTime=Date.now()){
 if(nextKey===key){retryStartMusic();return;}
 if(timer){clearInterval(timer);timer=null;}
 cue?.pause();key=nextKey;
 if(!nextKey)return;
 if(timelineKey!==nextKey){timelineKey=nextKey;deadline=end;offset=serverTime-Date.now();}
 if(!cue){cue=new Audio(START_TRACK);cue.preload='auto';cue.autoplay=true;cue.loop=false;}
 const track=cue;
 const sync=()=>{try{track.currentTime=Math.max(0,(GAME_START_MS-left())/1000);}catch{}};
 track.onloadedmetadata=sync;sync();
 const tick=()=>{const remaining=left();track.volume=.35*duck*Math.max(0,Math.min(1,remaining/3000,(GAME_START_MS-remaining)/400));if(remaining<=0){track.pause();if(timer)clearInterval(timer);timer=null;}};
 tick();retryStartMusic();timer=setInterval(tick,40);
}
