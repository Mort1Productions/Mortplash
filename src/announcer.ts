import {ANNOUNCER_CLIPS} from './show-audio';
export class Announcer {
 private cache=new Map<string,Promise<AudioBuffer>>();
 private source:AudioBufferSourceNode|null=null;
 private generation=0;
 private disposed=false;
 private speaking=false;
 get active(){return this.speaking;}
 constructor(private audio:AudioContext,private duck:(active:boolean)=>void){}
 private load(clip:string){
  let pending=this.cache.get(clip);
  if(!pending){pending=fetch(clip==='mortplash-intro'?'/intro/sfx/mortplash-announcer.mp3':'/announcer/'+clip+'.mp3?v=6.3.0').then(r=>{if(!r.ok)throw Error('Announcement unavailable');return r.arrayBuffer();}).then(b=>this.audio.decodeAudioData(b)).catch(e=>{this.cache.delete(clip);throw e;});this.cache.set(clip,pending);}
  return pending;
 }
 preload(){for(const clip of ['mortplash-intro',...ANNOUNCER_CLIPS])void this.load(clip).catch(()=>{});}
 play(clips:string|string[]){
  if(this.disposed)return;
  const list=(Array.isArray(clips)?clips:[clips]).filter(clip=>/^[a-z0-9-]+$/.test(clip));
  if(!list.length)return;
  this.stop();const generation=this.generation;this.speaking=true;this.duck(true);
  const valid=()=>!this.disposed&&generation===this.generation&&this.audio.state==='running'&&!document.hidden;
  const run=async()=>{
   for(const clip of list){
    if(!valid())break;
    let buffer:AudioBuffer;
    try{buffer=await this.load(clip);}catch{try{buffer=await this.load(clip);}catch{continue;}}
    if(!valid())break;
    await new Promise<void>(resolve=>{
     const source=this.audio.createBufferSource(),gain=this.audio.createGain(),limiter=this.audio.createDynamicsCompressor();
     source.buffer=buffer;gain.gain.value=.8;limiter.threshold.value=-8;limiter.ratio.value=6;
     source.connect(gain);gain.connect(limiter);limiter.connect(this.audio.destination);this.source=source;
     source.onended=()=>{source.disconnect();gain.disconnect();limiter.disconnect();if(this.source===source)this.source=null;resolve();};
     try{source.start();}catch{source.disconnect();gain.disconnect();limiter.disconnect();this.source=null;resolve();}
    });
   }
  };
  void run().finally(()=>{if(generation===this.generation){this.speaking=false;this.duck(false);}});
 }
 stop(){this.generation++;const source=this.source;this.source=null;if(source){try{source.stop();}catch{}}this.speaking=false;this.duck(false);}
 dispose(){this.disposed=true;this.stop();this.cache.clear();}
}
