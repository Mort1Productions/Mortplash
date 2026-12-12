import {useId,useState,useRef,useLayoutEffect,type CSSProperties} from 'react';
import {COIN_REWARD_MS,coinCount,coinArrival} from './mortcoin-timing';
import './mortcoins.css';
import {createPortal} from 'react-dom';

export function Mortcoin({className=''}:{className?:string}){
 const id=useId().replace(/:/g,'');
 return <svg className={'mortcoin '+className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
 <defs><linearGradient id={id+'rim'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff5ac"/><stop offset=".4" stopColor="#ffc83d"/><stop offset="1" stopColor="#a85a08"/></linearGradient><radialGradient id={id+'face'} cx=".32" cy=".25" r=".85"><stop stopColor="#fff19a"/><stop offset=".55" stopColor="#f7b522"/><stop offset="1" stopColor="#c5750b"/></radialGradient></defs>
 <circle cx="32" cy="34" r="28" fill="#82430b" stroke="#54290a" strokeWidth="2"/>
 <circle cx="32" cy="30" r="28" fill={'url(#'+id+'rim)'} stroke="#fff0a2" strokeWidth="1.5"/>
 <circle cx="32" cy="30" r="22" fill={'url(#'+id+'face)'} stroke="#ad6a0e" strokeWidth="2"/>
 <circle cx="32" cy="30" r="24.5" fill="none" stroke="#fff3a7" strokeWidth="1" strokeDasharray="2 3"/>
 <path d="M17 42V19h7l8 12 8-12h7v23h-7V30l-8 11-8-11v12z" fill="#98500b" transform="translate(0 2)"/>
 <path d="M17 42V19h7l8 12 8-12h7v23h-7V30l-8 11-8-11v12z" fill="#ffea81" stroke="#ffeeb1" strokeWidth=".7" strokeLinejoin="round"/>
 <path d="M11 20Q17 7 32 6" fill="none" stroke="#fffce0" strokeWidth="2.5" strokeLinecap="round"/>
 </svg>;
}

export function CoinBurst({points,startedAt,final=false,compact=false}:{points:number;startedAt?:number;final?:boolean;compact?:boolean}){
 const anchor=useRef<HTMLSpanElement>(null);
 const [epoch]=useState(()=>Date.now());
 const start=startedAt||epoch;
 const [active,setActive]=useState(true);
 const [target,setTarget]=useState<{x:number;y:number;w:number;h:number}|null>(null);
 useLayoutEffect(()=>{
  const left=COIN_REWARD_MS+500-(Date.now()-start);
  setActive(left>0);
  if(left<=0||points<=0)return;
  let frame=0;
  const measure=()=>{const box=anchor.current?.parentElement?.getBoundingClientRect();
   if(box&&box.width>0&&box.height>0&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)setTarget(old=>{const x=box.left+box.width/2,y=box.top+box.height/2,w=innerWidth,h=innerHeight;return old&&old.x===x&&old.y===y&&old.w===w&&old.h===h?old:{x,y,w,h};});
   else setTarget(null);
   frame=requestAnimationFrame(measure);
  };
  measure();const timeout=setTimeout(()=>{cancelAnimationFrame(frame);setActive(false);},left);
  return()=>{cancelAnimationFrame(frame);clearTimeout(timeout);};
 },[start,points]);
 const lite=compact||(target?.w??innerWidth)<701;
 const count=lite?Math.min(6,coinCount(points)):coinCount(points);
 const elapsed=Math.max(0,Date.now()-start);
 return <><span ref={anchor} className="mortcoin-anchor" aria-hidden="true"/>{active&&target&&points>0&&createPortal(<div className={'mortcoin-flight-layer'+(final?' mortcoin-finale':'')} aria-hidden="true">
 {Array.from({length:count},(_,i)=>{
 const arrival=coinArrival(i,count)*COIN_REWARD_MS,duration=Math.min(1250,arrival),delay=arrival-duration-elapsed;
 const angle=i*2.39996,dist=(lite?55:125)+(i%5)*(lite?8:28);
 const x=Math.max(22,Math.min(target.w-22,target.x+Math.cos(angle)*dist))-target.x;
 const y=Math.max(22,Math.min(target.h-22,final?target.y-180-(i%5)*25:target.y-Math.abs(Math.sin(angle)*dist)-40))-target.y;
 return <span key={i} className="mortcoin-particle" style={{left:target.x,top:target.y,'--coin-x':x+'px','--coin-y':y+'px','--coin-turn':(i%2?1:-1)*(180+i%4*90)+'deg','--coin-duration':duration+'ms','--coin-delay':delay+'ms','--coin-size':(lite?24:42)+(i%3)*6+'px'} as CSSProperties}><Mortcoin/></span>;
 })}
 </div>,document.body)}</>;
}
