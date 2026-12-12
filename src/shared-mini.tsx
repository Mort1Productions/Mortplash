import {PremiumLabel} from './bot-controls';
import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
import {translateError} from './locale';
import {gameApi} from './game-api';
import type {State} from './game-types';
import {MiniScene} from './party-minigames';
import {RoundTitle,ROUND_TITLES} from './round-title';
import {Avatar} from './avatars';
import {CountUp} from './round-presentation';
import {Mortcoin,CoinBurst,CoinExplosion} from './mortcoins';
import {MiniRaceTv} from './mini-race-tv';
export type MiniKind='panser'|'cat'|'hand'|'milk'|'shorts';
export function SharedMini(props:{state:State;tv?:boolean;startedAt?:number;endsAt?:number}){return props.tv?<MiniRaceTv state={props.state} startedAt={props.startedAt} endsAt={props.endsAt}/>:<MiniController {...props}/>;}
function MiniController({state,tv=false,startedAt,endsAt}:{state:State;tv?:boolean;startedAt?:number;endsAt?:number}){
 const nb=false,mini=state.mini!,kind=mini.kind,own=mini.scores.find(s=>s.id===state.me?.id),ended=state.room.phase==='mini_results';
 const [score,setScore]=useState(own?.points??0),[step,setStep]=useState(own?.step??0),[streak,setStreak]=useState(own?.streak??0),[frame,setFrame]=useState({position:0,elapsed:0}),[hit,setHit]=useState(0),[feedback,setFeedback]=useState(''),[pending,setPending]=useState(false),[pouring,setPouring]=useState(false),[now,setNow]=useState(Date.now());
 const position=frame.position,displayed=useRef(frame);
 useLayoutEffect(()=>{displayed.current=frame;},[frame]);
 const offset=useRef(state.serverTime-Date.now()),held=useRef<number|null>(null),requesting=useRef(false),last=useRef(0),mounted=useRef(true);
 useEffect(()=>{offset.current=state.serverTime-Date.now();},[state.serverTime]);
 useEffect(()=>{if(own&&own.step>=step){setScore(own.points);setStep(own.step);setStreak(own.streak);}},[own?.step,own?.points]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const target=25+(mini.seed+step*17)%51,zone=(mini.seed+step*7)%3,period=360+(mini.seed+step*31)%360,pourSpeed=14+(mini.seed+step)%9;
 useEffect(()=>{let frame=0;const tick=()=>{const time=Date.now();if(!document.hidden){setNow(time);setFrame({elapsed:time+offset.current-mini.start,position:kind==='milk'?(held.current===null?0:Math.min(115,(performance.now()-held.current)/pourSpeed)):50+48*Math.sin((time+offset.current-mini.start+mini.seed*13)/period)});}frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[kind,mini.start,mini.seed,step]);
 async function attempt(petZone?:number,hold?:number){
  if(Date.now()+offset.current<mini.start||requesting.current||ended||score>=300||Date.now()-last.current<750)return;
  requesting.current=true;last.current=Date.now();setPending(true);setHit(h=>h+1);
  window.dispatchEvent(new CustomEvent('mortplash-mini',{detail:{kind}}));
  try{const result=await gameApi<{points:number;step:number;streak:number;award:number}>('mini_attempt',{expectedRound:state.room.round,minigame:kind,step,elapsed:['cat','milk'].includes(kind)?Date.now()+offset.current-mini.start:displayed.current.elapsed,zone:petZone,hold},state.room.code);
   if(mounted.current){setScore(result.points);setStep(result.step);setStreak(result.streak);setFeedback(result.award===30?(nb?'PERFEKT! +30':'PERFECT! +30'):result.award>0?`+${result.award}!`:nb?'NESTEN!':'SO CLOSE!');}
  }catch(e){if(mounted.current)setFeedback(e instanceof Error?translateError(e.message,nb?'nb':'en'):nb?'Prøv igjen':'Try again');}finally{requesting.current=false;if(mounted.current)setPending(false);}
 }
 function stop(){if(held.current===null)return;const hold=performance.now()-held.current;held.current=null;setPouring(false);void attempt(undefined,hold);}
 const ready=now+offset.current<mini.start,seconds=Math.min(45,Math.max(0,Math.ceil((state.room.deadline!-now-offset.current)/1000))),leaders=[...state.players].sort((a,b)=>(mini.scores.find(s=>s.id===b.id)?.points??0)-(mini.scores.find(s=>s.id===a.id)?.points??0)||a.slot-b.slot),max=Math.max(0,...mini.scores.map(s=>s.points)),winners=leaders.filter(p=>(mini.scores.find(s=>s.id===p.id)?.points??0)===max&&max>0);
 return <section className={`shared-mini mini-${kind} ${tv?'mini-tv':''} ${ended?'mini-finished':''}`} data-minigame={kind} data-step={step}>
 <header><RoundTitle kind={ended?(max===300?'max':'time'):tv?kind:'bonus'} nb={nb} small={!tv||ended}/><strong className={'race-clock '+(seconds<=10?'urgent':'')}>{ended?'★':ready?Math.ceil((mini.start-now-offset.current)/1000):seconds}<small>{ended?(nb?'RESULTAT':'RESULT'):ready?(nb?'KLAR?':'READY?'):'s'}</small></strong></header>
 {!ended&&!tv&&<RoundTitle kind={kind} nb={nb}/>}
 {ended?<div className="mini-podium"><RoundTitle kind={winners.length>1?'tie':'winner'} nb={nb}/><div className="winner-avatars">{winners.map(p=><div key={p.id}><Avatar premium={p.isPremium} id={p.avatarId} slot={p.slot} size={tv?136:100}/><h2>{p.nickname}</h2>{p.isPremium&&<PremiumLabel/>}</div>)}</div><div className="mini-big-points"><span className="mortcoin-counter"><Mortcoin/>+<CountUp to={Math.max(max,...winners.map(p=>p.resultGain??max))} startedAt={startedAt}/><CoinBurst points={Math.max(max,...winners.map(p=>p.resultGain??max))} startedAt={startedAt}/><CoinExplosion points={Math.max(max,...winners.map(p=>p.resultGain??max))} endsAt={endsAt}/></span></div><p>{nb?'Alle beholder poengene de tjente.':'Everyone keeps the points they earned.'}</p></div>:<>
 <div className={'mini-scene shared-mini-scene '+(hit?'mini-reacted':'')} style={{'--target':target+'%','--mini-tick':hit,'--precision':position+'%'} as CSSProperties}>
 <MiniScene kind={kind} hit={hit} progress={position} target={target} variant={step}/>
 {kind==='cat'&&!tv&&<div className="cat-pet-zones">{[0,1,2].map(z=><button key={z} className={z===zone?'requested':''} disabled={pending||score>=300||ended||ready} onClick={()=>void attempt(z)}>{z===0?(nb?'ØRER':'EARS'):z===1?(nb?'HAKE':'CHIN'):(nb?'RYGG':'BACK')}{z===zone?' ♥':''}</button>)}</div>}
 {streak>=3&&!tv&&<span className="streak-flare" key={step}>🔥 {streak} COMBO</span>}
 </div>
 {(!tv||kind!=='cat')&&kind!=='cat'&&<div className="mini-meter shared-meter" role="meter" aria-label={nb?'Presisjon':'Precision'} aria-valuenow={Math.round(position)} aria-valuemin={0} aria-valuemax={100}><i style={{left:target+'%',width:'25%',transform:'translateX(-50%)'}}/><em style={{left:target+'%'}}/><b style={{left:Math.min(100,position)+'%'}}/></div>}
 <p className="mini-instructions">{tv?(nb?'Spill på mobilen. Først til 300 avslutter pausen!':'Play on your phone. First to 300 ends the break!'):kind==='cat'?(nb?'Katten vil ha kos på ':'Pet the ')+(zone===0?(nb?'ørene':'ears'):zone===1?(nb?'haka':'chin'):(nb?'ryggen':'back')):ROUND_TITLES[kind][nb?2:3]}</p>
 {!tv&&state.me&&<><div className="mini-personal-score"><strong><Mortcoin/>{score}<small>/300</small></strong><span>{streak>0?`${streak} ${nb?'på rad':'streak'}`:nb?'10 · 20 · 30 poeng per treff':'10 · 20 · 30 points per hit'}</span></div>{kind!=='cat'&&<button className="button primary mini-action" disabled={pending||score>=300||seconds<=0||ready} onClick={kind==='milk'?e=>{if(e.detail===0){if(held.current===null){held.current=performance.now();setPouring(true);}else stop();}}:()=>void attempt()} onPointerDown={kind==='milk'?e=>{e.currentTarget.setPointerCapture(e.pointerId);if(!pending&&held.current===null){held.current=performance.now();setPouring(true);}}:undefined} onPointerUp={kind==='milk'?stop:undefined} onPointerCancel={kind==='milk'?()=>{held.current=null;setPouring(false);}:undefined}>{kind==='milk'?(pouring?(nb?'SLIPP!':'RELEASE!'):(nb?'HOLD FOR Å HELLE':'HOLD TO POUR')):kind==='panser'?(nb?'SLIPP RUMPA!':'DROP IT!'):kind==='hand'?'HIGH FIVE!':(nb?'KLIPP!':'SNIP!')}</button>}<p className="mini-feedback" role="status" key={feedback+hit}>{score===300?(nb?'MAKSPOENG!':'MAX SCORE!'):feedback}</p></>}
 </>}
 <div className="mini-live-board">{leaders.map(p=>{const points=mini.scores.find(s=>s.id===p.id)?.points??0,shown=p.id===state.me?.id?Math.max(points,score):points;return <div className={'mini-racer '+(p.id===state.me?.id?'mini-me':'')} key={p.id}><Avatar premium={p.isPremium} id={p.avatarId} slot={p.slot} size={tv?50:34}/><span>{p.nickname}{p.isPremium&&<PremiumLabel/>}<i style={{width:100*shown/300+'%'}}/></span><b><Mortcoin/>{ended?<CountUp to={p.resultGain??shown} startedAt={startedAt}/>:shown}</b></div>;})}</div>
 </section>;
}
