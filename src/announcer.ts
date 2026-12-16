import {ANNOUNCER_CLIPS} from './show-audio';
export class Announcer {
 private cache=new Map<string,Promise<AudioBuffer>>();
 private source:AudioBufferSourceNode|null=null;
 private sourceGain:GainNode|null=null;
 private generation=0;
 private disposed=false;
 private speaking=false;
 private lastFailure='';
 get error(){return this.lastFailure;}
 get active(){return this.speaking;}
 constructor(private audio:AudioContext,private duck:(active:boolean)=>void){}
 private load(clip:string){
  let pending=this.cache.get(clip);
  if(!pending){const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),4500);pending=fetch(clip==='mortplash-intro'?'/intro/sfx/mortplash-announcer.mp3':'/announcer/'+clip+'.mp3?v=6.3.0',{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('Announcement unavailable');return r.arrayBuffer();}).then(b=>this.audio.decodeAudioData(b)).catch(e=>{this.cache.delete(clip);throw e;}).finally(()=>clearTimeout(timeout));this.cache.set(clip,pending);}
  return pending;
 }
 preload(){for(const clip of ['mortplash-intro',...ANNOUNCER_CLIPS])void this.load(clip).catch(()=>{});}
 play(clips:string|string[]){
  if(this.disposed)return Promise.resolve(false);
  const list=(Array.isArray(clips)?clips:[clips]).filter(clip=>/^[a-z0-9-]+$/.test(clip));
  if(!list.length)return Promise.resolve(false);
  this.stop();this.lastFailure='';const generation=this.generation;this.speaking=true;this.duck(true);
  const valid=()=>!this.disposed&&generation===this.generation&&this.audio.state==='running'&&!document.hidden;
  const run=async()=>{
   let heard=false;
   for(const clip of list){
    if(!valid())break;
    let buffer:AudioBuffer;
    try{buffer=await this.load(clip);}catch{try{buffer=await this.load(clip);}catch{this.lastFailure='Announcement load failed';continue;}}
    if(!valid())break;
    const played=await new Promise<boolean>(resolve=>{
     const source=this.audio.createBufferSource(),gain=this.audio.createGain(),limiter=this.audio.createDynamicsCompressor();
     source.buffer=buffer;gain.gain.value=.8;limiter.threshold.value=-8;limiter.ratio.value=6;
     source.connect(gain);gain.connect(limiter);limiter.connect(this.audio.destination);this.source=source;this.sourceGain=gain;
     let finished=false;const finish=(ok:boolean)=>{if(finished)return;finished=true;clearTimeout(watchdog);source.disconnect();gain.disconnect();limiter.disconnect();if(this.source===source){this.source=null;this.sourceGain=null;}resolve(ok);};
     const watchdog=setTimeout(()=>{this.lastFailure='Announcement playback timed out';try{source.stop();}catch{}finish(false);},Math.max(2000,(buffer.duration||4)*1000+1500));
     source.onended=()=>finish(valid());
     try{source.start();}catch{this.lastFailure='Announcement start failed';finish(false);}
    });
    heard=heard||played;
   }
   return heard;
  };
  return run().catch(()=>{this.lastFailure='Announcement playback failed';return false;}).finally(()=>{if(generation===this.generation){this.speaking=false;this.duck(false);}});
 }
 stop(){this.generation++;const source=this.source,gain=this.sourceGain;this.source=null;this.sourceGain=null;if(source){try{const t=this.audio.currentTime;gain?.gain.cancelScheduledValues(t);gain?.gain.setTargetAtTime(0,t,.008);source.stop(t+.035);}catch{try{source.stop();}catch{}}}this.speaking=false;this.duck(false);}
 dispose(){this.disposed=true;this.stop();this.cache.clear();}
}
