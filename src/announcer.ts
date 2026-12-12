export class Announcer {
 private cache=new Map<string,Promise<AudioBuffer>>();
 private source:AudioBufferSourceNode|null=null;
 private generation=0;
 private disposed=false;
 constructor(private audio:AudioContext,private duck:(active:boolean)=>void){}
 play(clip:string){
  if(this.disposed||! /^[a-z0-9-]+$/.test(clip))return;
  this.stop();const generation=this.generation;
  let pending=this.cache.get(clip);
  if(!pending){pending=fetch('/announcer/'+clip+'.mp3?v=6.3.0').then(r=>{if(!r.ok)throw Error('Announcement unavailable');return r.arrayBuffer();}).then(b=>this.audio.decodeAudioData(b)).catch(e=>{this.cache.delete(clip);throw e;});this.cache.set(clip,pending);}
  void pending.then(buffer=>{
   if(this.disposed||generation!==this.generation||this.audio.state!=='running'||document.hidden)return;
   const source=this.audio.createBufferSource(),gain=this.audio.createGain(),limiter=this.audio.createDynamicsCompressor();
   source.buffer=buffer;gain.gain.value=.8;limiter.threshold.value=-8;limiter.ratio.value=6;
   source.connect(gain);gain.connect(limiter);limiter.connect(this.audio.destination);this.source=source;this.duck(true);
   source.onended=()=>{source.disconnect();gain.disconnect();limiter.disconnect();if(this.source===source){this.source=null;this.duck(false);}};
   source.start();
  }).catch(()=>{if(generation===this.generation)this.duck(false);});
 }
 stop(){this.generation++;const source=this.source;this.source=null;if(source){try{source.stop();}catch{}}this.duck(false);}
 dispose(){this.disposed=true;this.stop();this.cache.clear();}
}
