// Audio is unlocked by a real host gesture, not by a route mount.
let context:AudioContext|null=null;
export function getShowAudioContext(){
 if(context?.state==='closed')context=null;
 return context;
}
export function unlockShowAudio(){
 const Constructor=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
 if(!Constructor)return null;
 try{if(!getShowAudioContext())context=new Constructor();if(context?.state!=='running')void context?.resume().catch(()=>{});return context;}catch{return null;}
}
