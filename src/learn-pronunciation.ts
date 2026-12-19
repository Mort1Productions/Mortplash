import bank from './learn-pronunciation.json';
const clips=bank as Record<string,number[]>;
const buffers=new WeakMap<AudioContext,Map<number,Promise<AudioBuffer>>>();
export function hasPronunciation(word:string|undefined|null){return !!word&&Object.prototype.hasOwnProperty.call(clips,word);}
export async function preparePronunciation(ctx:AudioContext,word:string){
 const [level,start,duration]=clips[word]??[];
 if(!level)throw Error('Audio unavailable');
 let levels=buffers.get(ctx);if(!levels){levels=new Map();buffers.set(ctx,levels);}
 let pending=levels.get(level);
 if(!pending){pending=fetch('/learn-audio/level-'+level+'.mp3').then(res=>{if(!res.ok)throw Error('Audio unavailable');return res.arrayBuffer()}).then(bytes=>ctx.decodeAudioData(bytes));levels.set(level,pending);pending.catch(()=>levels?.delete(level));}
 const buffer=await pending;
 const source=ctx.createBufferSource();source.buffer=buffer;source.connect(ctx.destination);
 return {source,start,duration};
}
