import {THEME_DRAW_MS} from './start-timing';
import type { State } from './game-types';
import {createCueGate} from './cue-gate.mjs';

type Cue='intro'|'vote'|'reveal'|'round'|'mini'|'max'|'join'|'progress'|'tick'|'timeout'|'win'|'tie'|'ready';
const patterns:Record<Cue,number[]>={intro:[110,165,220,330,440],vote:[330,495,660],reveal:[130,260,520,780],round:[196,294,392,587],mini:[220,440,330,660],max:[392,523,659,784],join:[440,660],progress:[660,880],tick:[880],timeout:[160,110],win:[262,392,523,659,784],tie:[330,330,440],ready:[523,784,1047]};
const lanes=new WeakMap<AudioContext,ReturnType<typeof createCueGate>>();
function lane(audio:AudioContext){let g=lanes.get(audio);if(!g){g=createCueGate();lanes.set(audio,g);}return g;}
export function stopShowCue(audio:AudioContext|null){if(audio)lanes.get(audio)?.stop();}
function release(audio:AudioContext,bus:GainNode){const t=audio.currentTime;try{bus.gain.cancelScheduledValues(t);bus.gain.setTargetAtTime(0,t,.008);}catch{}}
export function playShowCue(audio:AudioContext,cue:Cue){
 if(audio.state!=='running')return;
 const quiet=['progress','tick','join'].includes(cue),large=['intro','round','mini','max','win'].includes(cue);
 const duration=Math.max(quiet?.55:0,(patterns[cue].length-1)*(large?.095:.055)+(large?.24:.11)+.06);
 let bus:GainNode|undefined;
 if(!lane(audio).claim(audio.currentTime,duration,quiet?0:2,()=>{if(bus)release(audio,bus);}))return;
 bus=audio.createGain();const output=bus, now=audio.currentTime+.015, compressor=audio.createDynamicsCompressor();
 output.gain.value=quiet?.13:.30;output.connect(compressor);compressor.connect(audio.destination);
 const variation=['vote','reveal','progress','join'].includes(cue)?[.9439,1,1.0595][Math.floor(Math.random()*3)]:1;
 const notes=patterns[cue].map(f=>f*variation);
 let remaining=notes.length;
 notes.forEach((frequency,i)=>{
  const osc=audio.createOscillator(),gain=audio.createGain(),filter=audio.createBiquadFilter();
  const at=now+i*(large?.095:.055),duration=large?.24:.11;
  osc.type=large?'triangle':'sine';osc.frequency.setValueAtTime(frequency,at);
  if(cue==='timeout')osc.frequency.exponentialRampToValueAtTime(frequency*.65,at+duration);
  filter.type='lowpass';filter.frequency.value=large?1800:3000;
  gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(large?.16:.09,at+.014);gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
  osc.connect(filter);filter.connect(gain);gain.connect(output);osc.start(at);osc.stop(at+duration+.02);
  osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect();if(--remaining===0){output.disconnect();compressor.disconnect();}};
 });
}
export function playMiniCue(audio:AudioContext,kind:string){
 if(audio.state!=='running')return;
 let gain:GainNode|undefined;
 if(!lane(audio).claim(audio.currentTime,.25,kind==='spinReveal'?2:0,()=>{if(gain)release(audio,gain);}))return;
 const low=kind==='panser',osc=audio.createOscillator(),output=audio.createGain(),start=audio.currentTime+.01;gain=output;
 osc.type=low?'triangle':'sine';osc.frequency.setValueAtTime(low?145:kind==='spinTick'?180:kind==='spinReveal'?1046:kind==='cat'?420:660,start);
 osc.frequency.exponentialRampToValueAtTime(low?45:kind==='cat'?250:900,start+.16);
 output.gain.setValueAtTime(0,start);output.gain.linearRampToValueAtTime(kind==='spinTick'?.012:.035,start+.012);output.gain.exponentialRampToValueAtTime(.001,start+.2);
 osc.connect(output);output.connect(audio.destination);osc.onended=()=>{osc.disconnect();output.disconnect();};osc.start(start);osc.stop(start+.22);
}
const rounds:Record<string,string>={duel:'duel',all:'all-against-all',rewrite:'rewrite',partners:'secret-partners',smuggle:'word-smuggling',comeback:'comeback',reverse:'answers-first',finale:'triple-finale'};
export const ANNOUNCER_CLIPS=['duel','all-against-all','rewrite','secret-partners','word-smuggling','comeback','answers-first','triple-finale','panser','cat','hand','milk','shorts','vote','results','tie','game-winner','max-score','round-one','round-two','total-domination','highscore'] as const;
export type ShowEvent={key:string;cue:Cue;clip?:string|string[]};
export function showEvent(s:State):ShowEvent|null{
 const r=s.room,base=r.code+':'+r.round,match=s.matchup?.id??r.questionNumber??'';
 if(r.gameMode==='quiz'){
  if(r.phase==='theme_roll')return {key:base+':quiz-intro',cue:'intro',clip:r.round===1?'round-one':r.round===2?'round-two':undefined};
  if(r.phase==='setup'&&s.quiz?.kind==='gamble')return {key:base+':quiz-wager:'+match,cue:'intro'};
  if(r.phase==='write')return {key:base+':quiz-question:'+match,cue:s.quiz?.kind&&s.quiz.kind!=='normal'&&s.quiz.kind!=='gamble'?'round':'vote'};
  if(r.phase==='results')return {key:base+':quiz-reveal:'+match,cue:'reveal'};
 }
 switch(r.phase){
 case 'theme_roll':return (r.classicThemeRound===2?r.round===0:(r.deadline??0)-s.serverTime>THEME_DRAW_MS)?{key:base+':start:'+r.deadline,cue:'intro',clip:'mortplash-intro'}:null;
 case 'setup':case 'write':{const kind=r.roundKind??(r.finalRound?'finale':'duel'),number=r.round===1?'round-one':r.round===2?'round-two':null;return {key:base+':round',cue:'intro',clip:[...(number?[number]:[]),...(rounds[kind]?[rounds[kind]]:[])]};}
 case 'vote':return {key:base+':vote:'+match,cue:'vote'};
 case 'results':return {key:base+':results:'+r.resultKind+':'+match,cue:(s.roundWinners?.length??0)>1?'tie':r.resultKind==='round'?'round':'reveal',clip:r.resultKind==='round'?(s.roundWinners?.length??0)>1?'tie':(s.roundWinners?.length??0)===1?'results':undefined:undefined};
 case 'mini':return {key:base+':mini:'+s.mini?.start,cue:'mini',clip:s.mini?.kind};
 case 'mini_results':return {key:base+':mini-results:'+s.mini?.start,cue:s.mini?.winner?'max':'reveal',clip:s.mini?.winner?'total-domination':undefined};
 case 'finished':return r.aborted?null:{key:base+':finished',cue:'win',clip:['game-winner',...(s.highscores??[]).some(h=>s.serverTime-h.achievedAt>=0&&s.serverTime-h.achievedAt<20000&&s.players.some(p=>!p.isBot&&p.nickname===h.nickname&&p.score===h.score))?['highscore']:[]]};
 default:return null;
 }
}

// No silent gameplay phase: keep a stable writing playlist for voting and
// question reveals, and use the result track for round and minigame breaks.
export function showMusicMode(state:State|null,preGame=false):'lobby'|'writing'|'results'|null{
 const phase=state?.room.phase;
 if(preGame||!state||phase==='lobby')return 'lobby';
 if(phase==='theme_roll'||phase==='finished')return null;
 if(phase==='mini'||phase==='mini_results'||phase==='results'&&state.room.resultKind==='round')return 'results';
 return 'writing';
}
