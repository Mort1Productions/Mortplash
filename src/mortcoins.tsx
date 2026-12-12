import {useId,useEffect,useState,type CSSProperties} from 'react';
import {COIN_REWARD_MS,coinCount,coinArrival} from './mortcoin-timing';
import './mortcoins.css';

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
 const [mobile,setMobile]=useState(()=>matchMedia('(max-width:700px)').matches);
 const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
 const [visible,setVisible]=useState(!document.hidden);
 const [epoch]=useState(()=>Date.now());
 const start=startedAt||epoch;
 const [active,setActive]=useState(()=>Date.now()-start<COIN_REWARD_MS+500);
 useEffect(()=>{const m=matchMedia('(max-width:700px)'),r=matchMedia('(prefers-reduced-motion: reduce)'),update=()=>{setMobile(m.matches);setReduced(r.matches);},vis=()=>setVisible(!document.hidden);m.addEventListener('change',update);r.addEventListener('change',update);document.addEventListener('visibilitychange',vis);return()=>{m.removeEventListener('change',update);r.removeEventListener('change',update);document.removeEventListener('visibilitychange',vis);};},[]);
 useEffect(()=>{const left=COIN_REWARD_MS+500-(Date.now()-start);setActive(left>0);if(left<=0)return;const timer=setTimeout(()=>setActive(false),left);return()=>clearTimeout(timer);},[start]);
 if(!active||!visible||reduced||points<=0)return null;
 const total=coinCount(points),lite=mobile||compact,count=lite?Math.min(6,total):final?Math.min(36,total+8):total;
 const elapsed=Math.max(0,Date.now()-start);
 return <div className={'mortcoin-burst'+(final?' mortcoin-finale':'')+(lite?' mortcoin-lite':'')} aria-hidden="true">
 {Array.from({length:count},(_,i)=>{
 const arrival=coinArrival(i,count)*COIN_REWARD_MS,duration=Math.min(950,arrival),delay=arrival-duration-elapsed;
 const spread=((i*137.508)%360)*Math.PI/180,dist=(lite?40:95)+(i%5)*(lite?8:23);
 return <span key={i} className="mortcoin-particle" style={{'--coin-x':Math.cos(spread)*dist+'px','--coin-y':-Math.abs(Math.sin(spread)*dist)-25+'px','--coin-turn':(i%2?1:-1)*(180+i%4*90)+'deg','--coin-duration':duration+'ms','--coin-delay':delay+'ms','--coin-size':(lite?19:29)+(i%3)*5+'px'} as CSSProperties}><Mortcoin/></span>;
 })}
 </div>;
}
