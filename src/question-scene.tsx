import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { gameApi } from './game-api';
import { useLocale } from './locale';
import type { State } from './game-types';

const colors=[['#213960','#111e38','#3c6b9a'],['#0e5651','#0b292d','#2b8271'],['#562b59','#2a1c35','#86568a'],['#6f352c','#321f25','#a56847'],['#343a78','#1d2246','#5b64a5'],['#4f5122','#262c19','#8b8845'],['#60432c','#291f27','#a87745']];
export function questionTheme(state:State|null):CSSProperties|undefined {
  const round=state?.room.round;
  if(!round||!Number.isFinite(round)||state?.room.phase==='lobby'||state?.room.phase==='theme_roll')return;
  const [start,end,glow]=colors[(Math.max(1,Math.floor(round))-1)%colors.length];
  return {'--round-start':start,'--round-end':end,'--round-glow':glow} as CSSProperties;
}
export function nextStage(state:State,nb=false){
  const last=state.room.questionNumber===state.room.questionCount;
  if(state.room.resultKind==='question')return last?(nb?'Runderesultat':'Round results'):(nb?'Neste spørsmål':'Next question');
  if(state.room.remixMode&&state.room.round===1&&state.room.resultKind==='round')return nb?'BONUSRUNDE':'BONUS ROUND';
  return state.room.round>=state.room.maxRounds?(nb?'Sluttresultat':'Final scores'):(nb?'Neste runde':'Next round');
}
export function TvTimer({seconds,phase,writeSeconds=90}:{seconds:number;phase:string;writeSeconds?:number}){
  const {t}=useLocale(),duration=phase==='write'?writeSeconds:45;
  return <span className={'tv-big-timer '+(seconds<=10?'timer-urgent':'')} role="timer" aria-label={t(`${seconds} sekunder igjen`,`${seconds} seconds left`)}>
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="53"/><circle className="timer-ring" cx="60" cy="60" r="53" pathLength="100" strokeDasharray="100" strokeDashoffset={100-Math.min(100,100*seconds/duration)}/></svg>
    <strong>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</strong><small>{phase==='write'?t('SKRIV SVAR','WRITE'):phase==='mini'?t('SPILL!','PLAY!'):t('STEM','VOTE')}</small>
  </span>;
}
export function CatBreak({state}:{state:State}){
  const {t}=useLocale();
  const [points,setPoints]=useState(state.me?.catPoints??0),[pops,setPops]=useState(0),[pending,setPending]=useState(false),[error,setError]=useState(false);
  const last=useRef(0),roundKey=`${state.room.code}:${state.room.round}`;
  useEffect(()=>{setPoints(previous=>Math.max(previous,state.me?.catPoints??0));},[roundKey,state.me?.catPoints]);
  async function pet(){
    if(pending || points>=20 || Date.now()-last.current<400)return;
    last.current=Date.now();setPending(true);setError(false);
    try{const result=await gameApi<{points:number}>('pet',{expectedRound:state.room.round,matchupId:state.matchup?.id},state.room.code);if(result.points>points)setPops(n=>n+1);setPoints(result.points);}
    catch{setError(true);}finally{setPending(false);}
  }
  return <section className="cat-break" aria-label={t('Kattepause','Cat break')}>
    <div className="cat-break-heading"><h2>{t('Kattepause','Cat break')}</h2><strong aria-live="polite">🐾 +{points}/20</strong></div>
    <button className={'sofa-cat '+(pending?'cat-petted':'')} type="button" onClick={pet} disabled={points>=20} aria-label={t('Kos med katten','Pet the cat')}>
      <svg viewBox="0 0 380 230" aria-hidden="true"><ellipse cx="190" cy="212" rx="145" ry="12" fill="#0c1427" opacity=".35"/><rect x="55" y="63" width="270" height="128" rx="30" fill="#b66a68" stroke="#492f46" strokeWidth="5"/><path d="M190 72v91" stroke="#965153" strokeWidth="4"/><rect x="35" y="117" width="53" height="81" rx="20" fill="#d7837c" stroke="#492f46" strokeWidth="5"/><rect x="292" y="117" width="53" height="81" rx="20" fill="#d7837c" stroke="#492f46" strokeWidth="5"/><rect x="78" y="160" width="223" height="39" rx="15" fill="#e8a493" stroke="#492f46" strokeWidth="5"/><path d="M72 200v11m238-11v11" stroke="#492f46" strokeWidth="10" strokeLinecap="round"/>
      <g className="cat-body"><path d="M239 157q53-59 54-24q0 31-39 40" fill="none" stroke="#d6964b" strokeWidth="17" strokeLinecap="round"/><ellipse cx="203" cy="151" rx="63" ry="28" fill="#e9b96c" stroke="#6c4634" strokeWidth="4"/><path d="M145 126l-9-51l37 20m20 1l36-24l-2 58" fill="#e9b96c" stroke="#6c4634" strokeWidth="4" strokeLinejoin="round"/><ellipse cx="182" cy="126" rx="48" ry="39" fill="#efc785" stroke="#6c4634" strokeWidth="4"/><path d="M144 90l5 20l13-12m43 0l15-10l-2 24" fill="#d58c83"/><path className="cat-eyes" d="M155 128q9 9 17 0m23 0q9 9 17 0" fill="none" stroke="#5a3c32" strokeWidth="4" strokeLinecap="round"/><path d="M178 138l7 6l7-6" fill="#bd7566"/><path d="M184 144v5m-10 1q10 8 20 0m-43-9l-24-5m25 12l-25 4m86-10l24-6m-24 13l25 3" fill="none" stroke="#6c4634" strokeWidth="2.5" strokeLinecap="round"/><ellipse cx="210" cy="171" rx="23" ry="7" fill="#efc785" stroke="#6c4634" strokeWidth="3"/></g></svg>
      {pops>0&&<span className="cat-heart" key={pops} aria-hidden="true">♥ +1</span>}
    </button>
    <p>{points>=20?t('Katten er fornøyd!','One happy cat!'):t('Trykk på katten: +1 poeng per kos. Maks 20 per runde.','Pet the cat: +1 point per pet. Up to 20 per round.')}</p>
    {error&&<p role="status">{t('Katten tar en pause. Prøv igjen om litt.','The cat is resting. Try again shortly.')}</p>}
  </section>;
}
