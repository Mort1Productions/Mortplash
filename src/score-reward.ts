import {coinCount,coinArrival,coinNoise} from './mortcoin-timing';
// One reward sequence per presentation, never one per scoreboard row.
export function playScoreReward(audio:AudioContext,startedAt:number,duration:number,points=750,level=1,compact=false,steps=coinCount(points)):()=>void {
 const elapsed=Date.now()-startedAt;
 if(elapsed>=duration||audio.state!=='running')return ()=>{};
 const origin=audio.currentTime-elapsed/1000;
 const bus=audio.createGain(), limiter=audio.createDynamicsCompressor();
 const intensity=Math.max(.7,Math.min(1,points/750));
 bus.gain.value=(compact?1.05:1.45)*intensity*level;limiter.threshold.value=-12;limiter.ratio.value=12;bus.connect(limiter);limiter.connect(audio.destination);
 const nodes=new Set<OscillatorNode>();let stopped=false;
 function note(f:number,offset:number,length:number,volume:number,type:OscillatorType='triangle',endHz?:number){
  const t=origin+offset;if(t<audio.currentTime)return;
  const osc=audio.createOscillator(),gain=audio.createGain(),filter=audio.createBiquadFilter();
  osc.type=type;osc.frequency.setValueAtTime(f,t);if(endHz)osc.frequency.exponentialRampToValueAtTime(endHz,t+length);
  filter.type='lowpass';filter.frequency.value=type==='sawtooth'?1550:4000;
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+length);
  osc.connect(filter);filter.connect(gain);gain.connect(bus);nodes.add(osc);
  osc.onended=()=>{nodes.delete(osc);osc.disconnect();filter.disconnect();gain.disconnect();};
  osc.start(t);osc.stop(t+length+.02);
 }
 const seconds=duration/1000;
 note(95,.025,.35,.28,'sine',42);
 (points>=500?[196,247,294,392]:[196,294]).forEach(f=>note(f,.035,.24,.065,compact?'triangle':'sawtooth'));
 const scale=[0,2,4,7,9,12,14,16,19,21,24];
 const count=steps;
 for(let i=0;i<count;i++){
  const t=coinArrival(i,count)*seconds;
  const f=261.63*Math.pow(2,scale[Math.floor(i*scale.length/count)]/12)*(0.94+coinNoise(i,count,6)*.12);
  const v=.75+coinNoise(i,count,7)*.5;note(f,t,.11+coinNoise(i,count,8)*.09,(.11+i*.001)*v);if(!compact){note(f*2.01,t,.10,.06*v,'sine');note(f*3.14,t,.07,.028*v,'sine');}
 }
 note(115,seconds,.38,.25,'sine',48);
 (points>=500?[261.63,329.63,392,523.25,659.25,783.99]:[261.63,392,523.25]).forEach((f,i)=>note(f,seconds+i*.025,.48,.072,compact?'triangle':'sawtooth'));
 [523.25,659.25,783.99,1046.5].forEach((f,i)=>note(f,seconds+.04+i*.08,.29,.095));
 const timer=setTimeout(cleanup,Math.max(0,duration-elapsed)+1000);
 function cleanup(){if(stopped)return;stopped=true;clearTimeout(timer);const t=audio.currentTime;try{bus.gain.cancelScheduledValues(t);bus.gain.setTargetAtTime(0,t,.008);}catch{}for(const osc of nodes){try{osc.stop(t+.035);}catch{}}setTimeout(()=>{bus.disconnect();limiter.disconnect();},80);}
 return cleanup;
}

// A single short metallic shower on the TV, not one sound per particle.
export function playCoinExplosion(audio:AudioContext,level=1,compact=false){
 const bus=audio.createGain(),limiter=audio.createDynamicsCompressor();bus.gain.value=1.25*level;limiter.threshold.value=-12;limiter.ratio.value=12;bus.connect(limiter);limiter.connect(audio.destination);
 const now=audio.currentTime,tones=compact?10:18;let remaining=tones;
 for(let i=0;i<tones;i++){const osc=audio.createOscillator(),gain=audio.createGain(),at=now+coinArrival(i,tones)*.47,duration=.19+(i%4)*.035;osc.type=i%3?'sine':'triangle';osc.frequency.setValueAtTime([1320,1760,2200,2637,3136,3951][i%6],at);gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.065+coinNoise(i,tones,2)*.045,at+.006);gain.gain.exponentialRampToValueAtTime(.0001,at+duration);osc.connect(gain);gain.connect(bus);osc.start(at);osc.stop(at+duration+.015);osc.onended=()=>{osc.disconnect();gain.disconnect();if(--remaining===0){bus.disconnect();limiter.disconnect();}};}
}
