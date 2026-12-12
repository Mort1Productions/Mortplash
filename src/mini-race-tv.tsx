import {PremiumLabel} from './bot-controls';
import {useEffect,useRef,useState,useId,type CSSProperties} from 'react';
import {Cat,Heart,Hand,Trophy,Flag} from 'lucide-react';
import {Avatar} from './avatars';
import {RoundTitle} from './round-title';
import {CountUp} from './round-presentation';
import {Mortcoin,CoinBurst,CoinExplosion} from './mortcoins';
import type {State} from './game-types';
import type {MiniKind} from './shared-mini';

function RaceProp({kind,points}:{kind:MiniKind;points:number}){
 const p=Math.min(1,Math.max(0,points/300)),id='race-'+useId().replace(/:/g,'');
 if(kind==='cat')return <span className="race-cat" aria-hidden="true"><Cat/><Heart fill="currentColor" style={{opacity:.15+.85*p,transform:`scale(${.65+.35*p})`}}/></span>;
 if(kind==='hand')return <span className="race-hands" aria-hidden="true"><Hand style={{transform:`translateX(${p*9}px)`}}/><Hand style={{transform:`translateX(${-p*9}px) scaleX(-1)`}}/></span>;
 return <svg viewBox="0 0 100 92" aria-hidden="true">
 {kind==='shorts'&&<><defs><clipPath id={id}><rect width="100" height={87-p*39}/></clipPath></defs><g clipPath={'url(#'+id+')'}><path d="M23 10h54l-3 76H56l-6-42-6 42H26z" fill="#5b94cf" stroke="#a9d4f0" strokeWidth="2"/><path d="M23 17h54M50 18v25M29 24l2 12h10l3-12m27 0-2 12H59l-3-12" fill="none" stroke="#bdddf1" strokeWidth="2"/></g><path d={`M24 ${86-p*39}h52`} stroke="#ffdc85" strokeWidth="3" strokeDasharray="4 3"/></>}
 {kind==='milk'&&<><path d="M27 12h46L68 84H32z" fill="#def7ff18" stroke="#d3eefa" strokeWidth="3"/><defs><clipPath id={id}><path d="M28 13h44L67 83H33z"/></clipPath></defs><rect x="25" y={83-p*65} width="50" height="70" fill="#fff0cc" clipPath={'url(#'+id+')'}/><path d="M29 20h42" stroke="#ed8394" strokeWidth="2" strokeDasharray="4 3"/></>}
 {kind==='panser'&&<><path d="M14 51l13-26h46l13 26v25H14z" fill="#e8dfc5" stroke="#fff2cd" strokeWidth="2"/><path d="M32 30h36l9 19H23z" fill="#1c334c"/><path d={`M17 54Q35 51 50 ${54+p*17}Q65 51 83 54`} fill="none" stroke="#8b738b" strokeWidth="4"/><path d="M19 64h14m34 0h14" stroke="#b4f2f5" strokeWidth="5"/><rect x="20" y="76" width="12" height="8" rx="3" fill="#121c2b"/><rect x="68" y="76" width="12" height="8" rx="3" fill="#121c2b"/></>}
 </svg>;
}

export function MiniRaceTv({state,startedAt,endsAt}:{state:State;startedAt?:number;endsAt?:number}){
 const mini=state.mini!,nb=false,ended=state.room.phase==='mini_results';
 const [now,setNow]=useState(Date.now()),[reactions,setReactions]=useState<Record<string,{points:number;step:number;perfect:boolean}>>({});
 const previous=useRef(new Map(mini.scores.map(s=>[s.id,{points:s.points,step:s.step}])));
 const offset=useRef(state.serverTime-Date.now());
 useEffect(()=>{offset.current=state.serverTime-Date.now();},[state.serverTime]);
 useEffect(()=>{const timer=setInterval(()=>{if(!document.hidden)setNow(Date.now());},250);return()=>clearInterval(timer);},[]);
 useEffect(()=>{
  const updates:Record<string,{points:number;step:number;perfect:boolean}>={};
  for(const s of mini.scores){const before=previous.current.get(s.id);if(before&&s.step>before.step&&s.points>before.points)updates[s.id]={points:s.points-before.points,step:s.step,perfect:s.points-before.points===30&&s.step-before.step===1};previous.current.set(s.id,{points:s.points,step:s.step});}
  if(!Object.keys(updates).length)return;
  setReactions(updates);
 },[mini.scores]);
 useEffect(()=>{if(!Object.keys(reactions).length)return;const timer=setTimeout(()=>setReactions({}),1600);return()=>clearTimeout(timer);},[reactions]);
 const untilStart=Math.max(0,Math.ceil((mini.start-now-offset.current)/1000));
 const seconds=Math.min(45,Math.max(0,Math.ceil(((state.room.deadline??state.serverTime)-now-offset.current)/1000)));
 const max=Math.max(0,...mini.scores.map(s=>s.points)),players=[...state.players].sort((a,b)=>a.slot-b.slot);
 const winners=players.filter(p=>max>0&&mini.scores.find(s=>s.id===p.id)?.points===max);
 return <section className={'mini-race-show race-'+mini.kind+(ended?' race-ended':'')} data-minigame={mini.kind} aria-label={nb?'Minispill – konkurransevisning':'Minigame – live race'}>
  <header className="race-show-header"><div className="race-show-title"><RoundTitle kind={mini.kind} nb={nb}/></div><div className={'race-show-clock '+(seconds<=10&&!ended?'urgent':'')} aria-label={ended?(nb?'Resultat':'Result'):(nb?'Tid igjen':'Time remaining')} style={{'--clock-progress':`${Math.min(100,seconds/45*100)}%`} as CSSProperties}>{ended?<Flag size={28}/>:<><strong>{untilStart||seconds}</strong><small>{untilStart?(nb?'klar':'ready'):'s'}</small></>}</div></header>
  {ended&&<div className="race-winner" role="status"><Trophy aria-hidden="true"/><div className="race-winner-people">{winners.map(p=><div key={p.id}><Avatar premium={p.isPremium} id={p.avatarId} slot={p.slot} size={80}/><strong>{p.nickname}</strong>{p.isPremium&&<PremiumLabel/>}</div>)}</div><span>{max>0?(winners.length>1?(nb?'DELT SEIER!':'JOINT WINNERS!'):(nb?'VINNER!':'WINNER!')):(nb?'TIDEN ER UTE!':'TIME’S UP!')}</span><b><span className="mortcoin-counter"><Mortcoin/>+<CountUp to={Math.max(max,...winners.map(p=>p.resultGain??max))} startedAt={startedAt}/><CoinBurst points={Math.max(max,...winners.map(p=>p.resultGain??max))} startedAt={startedAt}/><CoinExplosion points={Math.max(max,...winners.map(p=>p.resultGain??max))} endsAt={endsAt}/></span></b></div>}
  <div className={'race-lanes '+(players.length>6?'race-lanes-dense':'')} data-count={players.length}>
   {players.map(p=>{const points=mini.scores.find(s=>s.id===p.id)?.points??0,reaction=reactions[p.id],leading=max>0&&points===max;return <div key={p.id} className={'race-lane'+(leading?' race-leading':'')} data-player={p.id} data-points={points}>
    <div className="race-player-name"><span>{p.nickname}</span>{p.isPremium&&<PremiumLabel/>}{leading&&<Trophy size={16} aria-label={nb?'I ledelsen':'Leading'}/>}</div>
    <div className="race-runway" role="progressbar" aria-label={p.nickname} aria-valuenow={points} aria-valuemin={0} aria-valuemax={300}>
     <div className="race-runway-line"><i style={{transform:`scaleX(${points/300})`}}/></div>
     <div className="race-runner" style={{left:`${Math.min(100,points/300*100)}%`}}><RaceProp kind={mini.kind} points={points}/><Avatar premium={p.isPremium} id={p.avatarId} slot={p.slot} size={62}/>{reaction&&<span className="race-reaction" key={reaction.step}>{reaction.perfect?(nb?'PERFEKT!':'PERFECT!'):`+${reaction.points}`}</span>}</div>
     <span className="race-goal" aria-hidden="true">300</span>
    </div>
    <strong className="race-score"><Mortcoin/>{ended?<CountUp to={p.resultGain??points} startedAt={startedAt}/>:points}</strong>
   </div>;})}
  </div>
  <p className="race-show-note">{ended?(nb?'Alle beholder poengene de tjente.':'Everyone keeps the points they earned.'):(nb?'Spill på mobilen · Først til 300!':'Play on your phone · First to 300!')}</p>
 </section>;
}
