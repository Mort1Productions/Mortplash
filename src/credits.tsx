import {useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {Clapperboard,Film,SkipForward} from 'lucide-react';
import type {State} from './game-types';
import {watchMediaChange} from './browser-compat';
import catalog from './credits-catalog.json';
import {Mortcoin} from './mortcoins';
import './credits.css';

export const CREDITS_DURATION_MS=78_000;
export const CREDITS_SCORE_HOLD_MS=12_000;
const PREFERENCE='mortplash-credits',DISMISS='mortplash-credits-dismiss';
let fallback=true;
export function getCreditsEnabled(){try{return localStorage.getItem(PREFERENCE)!=='off'}catch{return fallback}}
export function setCreditsEnabled(value:boolean){fallback=value;try{localStorage.setItem(PREFERENCE,value?'on':'off')}catch{}window.dispatchEvent(new Event('mortplash-credits-preference'))}
export function useCreditsEnabled(){
 const [enabled,setEnabled]=useState(getCreditsEnabled);
 useEffect(()=>{const update=()=>setEnabled(getCreditsEnabled());window.addEventListener('mortplash-credits-preference',update);window.addEventListener('storage',update);return()=>{window.removeEventListener('mortplash-credits-preference',update);window.removeEventListener('storage',update)}},[]);
 return enabled;
}
export function CreditsOption(){
 const value=useCreditsEnabled();
 return <button type="button" className="credits-option sound-control" role="switch" aria-checked={value} aria-label="End credits" onClick={()=>setCreditsEnabled(!value)}><Film size={17}/><span>End credits</span><strong>{value?'ON':'OFF'}</strong></button>;
}
function hash(text:string){let h=2166136261;for(const c of text)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0}
function randomFor(seed:string){let n=hash(seed);return ()=>{n=(n+0x6d2b79f5)|0;let t=Math.imul(n^(n>>>15),1|n);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296}}
export function selectCredits(seed:string){
 const random=randomFor(seed),pick=(roles:string[],n:number)=>[...roles].map(role=>({role,sort:random()})).sort((a,b)=>a.sort-b.sort).slice(0,n).map(x=>x.role);
 return catalog.map((group,i)=>({
  title:group.title,
  roles:i===0?['Executive Producer','Chief Mort Officer',...pick(group.roles.filter(x=>!['Executive Producer','Chief Mort Officer'].includes(x)),3)]:i===catalog.length-1?[...pick(group.roles.filter(x=>x!=='For Absolutely Everything'),4),'For Absolutely Everything']:
  i===12?([...pick(group.roles.filter(x=>!['Invention of the Norwegian Language','Strategic Planning of the Big Bang','Construction of the Pyramids'].includes(x)),2),...(random()<.09?pick(group.roles.filter(x=>['Invention of the Norwegian Language','Strategic Planning of the Big Bang','Construction of the Pyramids'].includes(x)),1):[])]):pick(group.roles,5)
 }));
}
export const creditsRoleCount=catalog.reduce((total,g)=>total+g.roles.length,0);
export type CreditsStage='score'|'waiting'|'rolling'|'done';
type Run={room:string;stage:CreditsStage;serial:number};
const initial:Run={room:'',stage:'score',serial:0};
function seen(room:string){try{return sessionStorage.getItem('mortplash-credits-seen:'+room)==='yes'}catch{return false}}
function remember(room:string){try{sessionStorage.setItem('mortplash-credits-seen:'+room,'yes')}catch{}}
function rememberDismiss(room:string){
 remember(room);
 // Same-device host displays can agree without a network call. Phones stay
 // on their final score by default and never wait for a credit roll.
 try{localStorage.setItem(DISMISS,JSON.stringify({room,time:Date.now()}))}catch{}
}

export function useCreditsPresentation(state:State|null,{automatic=false,suspended=false}:{automatic?:boolean;suspended?:boolean}={}){
 const enabled=useCreditsEnabled(),room=state?.room.code??'',phase=state?.room.phase??'',eligible=!!room&&phase==='finished'&&!state?.room.aborted;
 const [run,setRun]=useState<Run>(initial),previous=useRef({room:'',phase:''});
 const [hidden,setHidden]=useState(()=>document.hidden);
 const [visible,setVisible]=useState(false); // only set while credits really mount
 useEffect(()=>{const change=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change)},[]);
 useEffect(()=>{
  const before=previous.current;previous.current={room,phase};
  if(!eligible){setRun(r=>r.room||r.stage!=='score'?{...initial,serial:r.serial}:r);return;}
  if(automatic&&before.room===room&&before.phase&&before.phase!=='finished'&&enabled&&!seen(room)){
   remember(room);setRun(r=>({room,stage:'waiting',serial:r.serial+1}));
  }else if(automatic&&before.room!==room&&seen(room)){
   // A refreshed or reopened completed room must never replay old credits.
   setRun(r=>({room,stage:'done',serial:r.serial}));
  }
 },[room,phase,eligible,automatic,enabled]);
 const stage=eligible?(run.room===room?run.stage:automatic&&seen(room)?'done':'score'):'score';
 function dismiss(broadcast=true){setRun(r=>({room,stage:'done',serial:r.serial}));if(automatic&&broadcast)rememberDismiss(room);}
 function open(){if(!eligible||!enabled)return;remember(room);setRun(r=>({room,stage:'rolling',serial:r.serial+1}));}
 useEffect(()=>{if((stage==='waiting'||stage==='rolling')&&!enabled){dismiss();}},[stage,enabled]);
 useEffect(()=>{
  if(!automatic||stage!=='waiting'||hidden||suspended)return;
  const timer=setTimeout(()=>setRun(r=>r.room===room&&r.stage==='waiting'?{...r,stage:'rolling'}:r),CREDITS_SCORE_HOLD_MS);
  return()=>clearTimeout(timer);
 },[automatic,stage,room,hidden,suspended]);
 useEffect(()=>{
  if(!automatic)return;
  const sync=(e:StorageEvent)=>{if(e.key!==DISMISS||!e.newValue)return;try{const value=JSON.parse(e.newValue);if(value.room===room&&eligible&&(stage==='waiting'||stage==='rolling'))dismiss(false);}catch{}};
  window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);
 },[automatic,room,eligible,stage]);
 const rolling=stage==='rolling'&&!suspended&&enabled;
 // Track actual mounted overlay to keep audio tied to its presentation.
 useEffect(()=>{if(!rolling)setVisible(false)},[rolling]);
 return {enabled,eligible,stage,rolling,paused:hidden,serial:run.serial,open,skip:()=>dismiss(),music:automatic?(rolling&&visible?'rolling':stage==='done'||stage==='rolling'&&!rolling?'done':'score'):'score',onVisible:setVisible} as const;
}

// Reuse the in-game Mortcoin artwork. Bounded compositor-only particles, no
// new assets, canvas loops or timers; decorative layers never capture input.
function CreditsCoins({finale=false}:{finale?:boolean}){
 return <div className={finale?'credits-coin-finale':'credits-coin-rain'} aria-hidden="true">
  {Array.from({length:finale?16:12},(_,i)=>{
   const side=i%2,angle=i*2.399963,spread=43+(i%4)*8;
   const style=finale?{'--coin-x':Math.cos(angle)*spread+'vw','--coin-y':Math.sin(angle)*spread*.8+'vh','--coin-turn':(i%2?1:-1)*(190+i*23)+'deg','--coin-size':30+i%4*12+'px'}:
    {'--coin-left':(side?83+(i*7%15):2+(i*7%15))+'%','--coin-size':25+i%4*11+'px','--coin-duration':(5.6+i%5*.7)+'s','--coin-delay':-(i*.83)+'s','--coin-drift':(side?-1:1)*(16+i%4*15)+'px','--coin-turn':(side?-1:1)*(240+i*19)+'deg'};
   return <span key={i} style={style as CSSProperties}><Mortcoin/></span>;
  })}
 </div>;
}

export function CreditsScreen({seed,onSkip,onVisible,paused=false}:{seed:string;onSkip:()=>void;onVisible?:(v:boolean)=>void;paused?:boolean}){
 const groups=useMemo(()=>selectCredits(seed),[seed]),dialog=useRef<HTMLDialogElement>(null),skipButton=useRef<HTMLButtonElement>(null);
 const callbacks=useRef({onSkip,onVisible});callbacks.current={onSkip,onVisible};
 const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
 useEffect(()=>{const mq=matchMedia('(prefers-reduced-motion: reduce)');return watchMediaChange(mq,()=>setReduced(mq.matches))},[]);
 useEffect(()=>{
  const el=dialog.current;if(!el)return;
  try{if(!el.open&&typeof el.showModal==='function')el.showModal();else el.setAttribute('open','')}catch{el.setAttribute('open','')}
  skipButton.current?.focus({preventScroll:true});callbacks.current.onVisible?.(true);
  return()=>{callbacks.current.onVisible?.(false);try{if(el.open&&typeof el.close==='function')el.close()}catch{}};
 },[]);
 return createPortal(<dialog ref={dialog} className="mort-credits" aria-label="Mortplash end credits" data-paused={paused||undefined} data-reduced={reduced||undefined}
  onCancel={e=>{e.preventDefault();callbacks.current.onSkip()}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();callbacks.current.onSkip()}}}>
  <div className="credits-stage" aria-hidden="true"/><div className="credits-pattern" aria-hidden="true"/>
  <CreditsCoins/>
  <div className="mort-credits-vignette" aria-hidden="true"/>
  <div className="mort-credits-scroll">
   <div className="mort-credits-roll" style={{'--credits-duration':CREDITS_DURATION_MS+'ms','--credits-finale-delay':Math.round(CREDITS_DURATION_MS*.85)+'ms'} as CSSProperties} onAnimationEnd={e=>{if(e.target===e.currentTarget&&e.animationName==='mort-credits-roll'&&!reduced)callbacks.current.onSkip()}}>
    <section className="mort-credits-opening">
     <img className="credits-main-logo" src="/brand/mortplash-logo-v4.webp" alt="Mortplash"/>
     <div className="credits-opening-credit"><Mortcoin/><span>Directed, written & produced by <strong>Mort1</strong></span><Mortcoin/></div>
    </section>
    <div className="mort-credits-departments">
    {groups.map(group=><section className="mort-credits-department" key={group.title}><h2><Mortcoin/>{group.title}</h2>
     {group.roles.map(role=><div className="mort-credits-credit" key={role}><span>{role}</span><strong>Mort1</strong></div>)}
    </section>)}
    </div>
    <section className="mort-credits-ending">
     <div className="credits-finale-sunburst" aria-hidden="true"/>
     <CreditsCoins finale/>
     <div className="credits-finale-confetti" aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{'--confetti-x':Math.cos(i*2.39996)*45+'vw','--confetti-y':Math.sin(i*2.39996)*42+'vh','--confetti-turn':(180+i*63)+'deg','--confetti-color':['#ffda57','#e775ff','#54f0be','#ff9747'][i%4]} as CSSProperties}/>)}</div>
     <div className="credits-finale-content">
      <img className="credits-finale-logo" src="/intro/mort1-productions-d20.webp" alt="Mort1 Productions"/>
      <h2>ONE MAN. ALL THE CREDIT.</h2><h1>Mort1</h1>
      <p>No Mortbots were harmed.<br/>Several were emotionally disappointed.</p>
     </div>
    </section>
   </div>
  </div>
  <button className="mort-credits-skip" ref={skipButton} type="button" onClick={()=>callbacks.current.onSkip()}><span>Skip credits</span><SkipForward size={20}/></button>
 </dialog>,document.body);
}
export function CreditsLink({show,onClick}:{show:boolean;onClick:()=>void}){return show?<button type="button" className="credits-link sound-control" onClick={onClick}><Clapperboard size={17}/> View credits</button>:null}
