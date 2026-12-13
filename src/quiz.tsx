import {useState,useRef} from 'react';
import {createPortal} from 'react-dom';
import type {State} from './game-types';
import {ThemeSpin} from './theme-spin';
import {ThemeBadge,themeName} from './theme-picker';
import {MobileCountdown} from './mobile-countdown';
import {CountUp} from './round-presentation';
import {CoinBurst,CoinExplosion,Mortcoin} from './mortcoins';
import {Scoreboard,WinnerCelebration,Highscores} from './round-ui';
import {Brain,MessageCircle,Check,X} from 'lucide-react';
import './quiz.css';

export type GameMode='classic'|'quiz';
export const quizThemeIds=Array.from({length:21},(_,i)=>'t'+i).filter(id=>id!=='t19');
export function GameModePicker({value,onChange,disabled=false}:{value:GameMode;onChange:(v:GameMode)=>void;disabled?:boolean}){
 return <div className="quiz-game-picker"><span className="field-label">SELECT GAME</span><div className="quiz-game-options">{(['classic','quiz'] as const).map(mode=><button key={mode} type="button" disabled={disabled} className={value===mode?'selected':''} aria-pressed={value===mode} onClick={()=>onChange(mode)}>{mode==='classic'?<MessageCircle size={27}/>:<Brain size={27}/>}<strong>{mode==='classic'?'CLASSIC':'QUIZ'}</strong><small>3 rounds</small></button>)}</div></div>;
}
export function QuizRoundName({state}:{state:State}){return <span>{state.room.round===1?'GENERAL KNOWLEDGE':state.room.round===2?(themeName(state.room.theme)||'THEME SPIN'):'TRUE OR FALSE'}</span>;}
export function QuizIntro({state,tv=false}:{state:State;tv?:boolean}){
 if(state.room.round===2&&tv)return <ThemeSpin state={state} allowedIds={quizThemeIds}/>;
 if(state.room.round===2)return <section className="quiz-intro"><h1>THEME SPIN</h1><p>Watch the host screen!</p></section>;
 const scene=<section className={'quiz-intro '+(tv?'quiz-intro-tv':'')} role="status"><small>ROUND {state.room.round}</small>{state.room.round===1?<svg className="quiz-general" viewBox="0 0 540 811" role="img" aria-label="General Mort1" xmlns="http://www.w3.org/2000/svg" style={{overflow:"hidden"}}><image href="/brand/mortplash-logo-v4.webp" width="1938" height="811"/><g stroke="#20232a" strokeWidth="13" strokeLinejoin="round"><path fill="#52603a" d="M55 221 L33 148 Q38 105 126 88 L249 48 Q268 42 288 49 L413 87 Q501 103 507 148 L483 221 Z"/><path fill="#73804d" stroke="none" d="M48 146 Q63 117 137 103 L267 65 L398 103 Q469 118 491 145 L460 158 Q268 112 79 158 Z"/><path fill="#343c29" d="M56 182 Q270 140 484 182 L475 235 Q270 207 65 235 Z"/><path fill="#20232a" d="M65 232 Q270 206 475 232 L438 260 Q270 290 102 260 Z"/><path fill="#b58a37" strokeWidth="5" d="M70 214 Q270 181 478 214 L475 229 Q270 200 65 229 Z"/><path fill="#f3d075" strokeWidth="5" d="M270 112 L281 136 L307 139 L288 157 L292 183 L270 170 L248 183 L252 157 L233 139 L259 136 Z"/></g></svg>:<div className="quiz-tf-emblem"><Check/><X/></div>}<h1><QuizRoundName state={state}/></h1>{state.room.round===1&&<p>Orders are simple: know the answer.</p>}</section>;
 return tv?createPortal(scene,document.body):scene;
}
export function QuizStage({state,seconds,startedAt,endsAt,tv=false,busy=false,submit}:{state:State;seconds:number;startedAt:number;endsAt:number;tv?:boolean;busy?:boolean;submit?:(ordinal:number,choice:number)=>Promise<void>}){
 const q=state.quiz,phase=state.room.phase,me=state.players.find(p=>p.id===state.me?.id),[pending,setPending]=useState<number|null>(null),submitting=useRef(false);
 if(phase==='theme_roll')return <QuizIntro state={state} tv={tv}/>;
 if(phase==='finished')return <section className="quiz-stage quiz-finished"><WinnerCelebration state={state}/><Scoreboard state={state}/><Highscores state={state}/></section>;
 if(!q)return null;
 const revealed=phase==='results',choice=q.selected??pending,earned=me?.resultGain??0;
 return <section className={'quiz-stage '+(tv?'quiz-tv':'quiz-phone')} data-quiz-phase={phase}>
  <div className="quiz-meta"><span>ROUND {state.room.round}/3 · {state.room.questionNumber}/5</span>{!revealed&&<MobileCountdown seconds={seconds} duration={q.duration}/>}</div>
  <h3 className="quiz-round-name"><QuizRoundName state={state}/></h3>
  <div className="prompt-card quiz-prompt"><h2>{state.room.prompt}</h2></div>
  <div className="quiz-options" data-count={q.options.length}>{q.options.map((option,i)=>{
   const correct=revealed&&q.correct===i,wrong=revealed&&choice===i&&!correct;
   const cls='quiz-option quiz-option-'+i+(correct?' correct':'')+(wrong?' wrong':'')+(choice===i?' chosen':'')+(revealed&&!correct?' dim':'');
   return <button key={i} className={cls} disabled={tv||revealed||busy||!state.me||choice!==null&&choice!==undefined||seconds===0} onClick={async()=>{if(!submit||submitting.current)return;submitting.current=true;setPending(i);try{await submit(q.ordinal,i);}finally{submitting.current=false;setPending(null);}}}><span className="quiz-letter">{q.options.length===2?(i===0?'✓':'✕'):String.fromCharCode(65+i)}</span><strong>{option}</strong>{revealed&&tv&&<small>{q.counts?.[i]??0}</small>}{correct&&<Check size={22}/>}</button>;
  })}</div>
  {!revealed&&(choice!==null&&choice!==undefined&&!tv?<p className="quiz-locked" role="status">Answer locked in</p>:<p className="quiz-progress">{state.stats.answers}/{state.stats.players} answered</p>)}
  {revealed&&<><p className="quiz-explanation">{q.explanation}</p>{!tv&&me&&<div className="quiz-personal-reward"><span>{earned>0?'CORRECT!':'NO POINTS'}</span><span className="mortcoin-counter"><Mortcoin/>+<CountUp to={earned} startedAt={startedAt}/><CoinBurst points={earned} startedAt={startedAt}/><CoinExplosion points={earned} endsAt={endsAt}/></span><small>Total: {me.score}</small></div>}
   {tv&&<div className="quiz-results-board"><Scoreboard state={state} startedAt={startedAt} endsAt={endsAt}/></div>}
   <p className="reveal-countdown">Next {q.ordinal===15?'final results':q.ordinal%5===0?'round':'question'} · {seconds}s</p>
  </>}
 </section>;
}
