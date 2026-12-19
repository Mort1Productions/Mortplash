import { useEffect, useRef, useState } from 'react';
import type { State } from './game-types';
import { useLocale } from './locale';
import {COIN_REWARD_MS,coinCount,coinProgress} from './mortcoin-timing';

export const ROUND_REVEAL_MS=10_000;
export const COUNT_UP_MS=COIN_REWARD_MS;
const resultKey=(state:State|null)=>state&&['results','mini_results'].includes(state.room.phase) ? `${state.room.code}:${state.room.round}:${state.room.phase}:${state.room.flowMode?`${state.room.resultKind}:${state.room.questionNumber}`:'classic'}` : '';
type Presentation={state:State|null;key:string;startedAt:number;receivedAt:number;endsAt:number};

// Keep a full ten-second reveal on each device, including a TV whose poll is
// later than the host's. Polls update the snapshot without restarting its clock.
export function useRoundPresentation(game:State|null) {
  const latest=useRef(game);latest.current=game;
  const [view,setView]=useState<Presentation>({state:null,key:'',startedAt:0,receivedAt:0,endsAt:0});
  const [now,setNow]=useState(Date.now());
  function adopt(previous:Presentation,next:State|null):Presentation {
    const time=Date.now(),key=resultKey(next);
    if(!next?.room.aborted && !next?.room.opensAt && previous.key && previous.state?.room.code===next?.room.code && key!==previous.key && time<previous.endsAt)return previous;
    const startedAt=key===previous.key ? previous.startedAt : time;
    const endsAt=key ? (key===previous.key?previous.endsAt:Math.max(startedAt+(next?.room.gameMode==='quiz'?0:ROUND_REVEAL_MS),next?.room.resultsRevealUntil!=null&&next.serverTime!=null?time+next.room.resultsRevealUntil-next.serverTime:0)) : 0;
    return {state:next,key,startedAt,receivedAt:time,endsAt};
  }
  // Adopt normal input immediately, so controlled lobby fields do not briefly
  // revert to an old snapshot. Only an unfinished result reveal is buffered.
  const canAdopt=game?.room.aborted || !!game?.room.opensAt || !view.key || view.state?.room.code!==game?.room.code || resultKey(game)===view.key || Date.now()>=view.endsAt;
  if(view.state!==game && canAdopt)setView(adopt(view,game));
  useEffect(()=>{
    if(!view.key)return;
    setNow(Date.now());
    const end=view.endsAt;
    const ticker=setInterval(()=>{const time=Date.now();setNow(time);if(time>=end)clearInterval(ticker);},100);
    const release=setTimeout(()=>setView(previous=>adopt(previous,latest.current)),Math.max(0,end-Date.now())+10);
    return ()=>{clearInterval(ticker);clearTimeout(release);};
  },[view.key,view.startedAt]);
  const currentTime=Math.max(now,view.startedAt);
  const remaining=view.key ? Math.max(0,view.endsAt-currentTime) : 0;
  return {state:view.state,startedAt:view.startedAt,endsAt:view.endsAt,remaining,locked:remaining>0,seconds:Math.ceil(remaining/1000)};
}

export function CountUp({from=0,to,startedAt,steps:sharedSteps}:{from?:number;to:number;startedAt?:number;steps?:number}) {
  const [value,setValue]=useState(startedAt ? from : to);
  const [motion,setMotion]=useState({scale:1,glow:0});
  useEffect(()=>{
    if(!startedAt || matchMedia('(prefers-reduced-motion: reduce)').matches){setValue(to);setMotion({scale:1,glow:0});return;}
    let frame=0;
    const tick=()=>{
      const progress=Math.min(1,Math.max(0,(Date.now()-startedAt)/COUNT_UP_MS));
      const steps=sharedSteps??coinCount(Math.abs(to-from));
      const awarded=coinProgress(progress,steps);
      setValue(Math.round(from+(to-from)*awarded));
      const landing=Math.max(0,Math.min(1,(Date.now()-startedAt-COUNT_UP_MS)/450));
      const bounce=progress<1?Math.pow(Math.max(0,Math.sin(Math.max(0,(progress-.24)/.76)*Math.PI*steps*2)),3)*.085:Math.sin(landing*Math.PI)*.23;
      setMotion({scale:from===to?1:1+bounce,glow:from===to?0:progress<1?.25:Math.sin(landing*Math.PI)});
      if(progress<1||landing<1)frame=requestAnimationFrame(tick);
    };
    tick();return ()=>cancelAnimationFrame(frame);
  },[from,to,startedAt,sharedSteps]);
  return <b className="counting-number" data-from={from} data-final={to} aria-label={String(to)} style={{display:"inline-block",fontVariantNumeric:"tabular-nums",transform:`scale(${motion.scale})`,textShadow:motion.glow?`0 0 ${Math.round(motion.glow*22)}px rgba(255,215,80,${motion.glow})`:undefined}}>{value.toLocaleString('en-US')}</b>;
}

export function RevealCountdown({seconds,label}:{seconds:number;label?:string;automatic?:boolean}) {
  const {t}=useLocale();
  return <p className="reveal-countdown" role="status">{label ? `${label} · ${Math.max(0,seconds)} s` : seconds>0 ? t(`Runderesultat · neste runde om ${seconds} s`,`Round results · next round in ${seconds}s`) : t('Runderesultatet er klart','Round results complete')}</p>;
}
