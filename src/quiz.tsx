import {useState,useRef} from 'react';
import {createPortal} from 'react-dom';
import type {State} from './game-types';
import {ThemeSpin} from './theme-spin';
import {ThemeBadge,themeName} from './theme-picker';
import {MobileCountdown} from './mobile-countdown';
import {Scoreboard,WinnerCelebration,Highscores,MobileCoinReward} from './round-ui';
import {Brain,MessageCircle,Check,X} from 'lucide-react';
import {rewardStart} from './mortcoin-timing';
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
 const scene=<section className={'quiz-intro '+(tv?'quiz-intro-tv':'')} role="status"><small>ROUND {state.room.round}</small><img className="quiz-round-art" src={state.room.round===1?"/quiz/general-knowledge.webp":"/quiz/true-or-false.webp"} alt={state.room.round===1?"General Knowledge":"True or False"}/></section>;
 return tv?createPortal(scene,document.body):scene;
}
export function QuizStage({state,seconds,startedAt,endsAt,tv=false,compact=!tv,busy=false,submit}:{state:State;seconds:number;startedAt:number;endsAt:number;tv?:boolean;compact?:boolean;busy?:boolean;submit?:(ordinal:number,choice:number)=>Promise<void>}){
 const q=state.quiz,phase=state.room.phase,me=state.players.find(p=>p.id===state.me?.id),[pending,setPending]=useState<number|null>(null),submitting=useRef(false);
 if(phase==='theme_roll')return <QuizIntro state={state} tv={tv}/>;
 if(phase==='finished')return <section className="quiz-stage quiz-finished"><WinnerCelebration state={state}/><Scoreboard state={state}/><Highscores state={state}/></section>;
 if(!q)return null;
 const revealed=phase==='results',choice=q.selected??pending;
 if(revealed&&compact&&seconds<=5)return <MobileCoinReward state={state} startedAt={rewardStart(startedAt,endsAt,true)} endsAt={endsAt}/>;
 return <section className={'quiz-stage '+(tv?'quiz-tv':'quiz-phone')} data-quiz-phase={phase}>
  <div className="quiz-meta"><span>QUESTION {state.room.questionNumber}/5</span>{!revealed&&<MobileCountdown seconds={seconds} duration={q.duration}/>}</div>
  <h3 className="quiz-round-name"><QuizRoundName state={state}/></h3>
  <div className="prompt-card quiz-prompt"><h2>{state.room.prompt}</h2></div>
  <div className="quiz-options" data-count={q.options.length}>{q.options.map((option,i)=>{
   const correct=revealed&&q.correct===i,wrong=revealed&&choice===i&&!correct;
   const cls='quiz-option quiz-option-'+i+(correct?' correct':'')+(wrong?' wrong':'')+(choice===i?' chosen':'')+(revealed&&!correct?' dim':'');
   return <button key={i} className={cls} disabled={tv||revealed||busy||!state.me||choice!==null&&choice!==undefined||seconds===0} onClick={async()=>{if(!submit||submitting.current)return;submitting.current=true;setPending(i);try{await submit(q.ordinal,i);}finally{submitting.current=false;setPending(null);}}}><span className="quiz-letter">{q.options.length===2?(i===0?'✓':'✕'):String.fromCharCode(65+i)}</span><strong>{option}</strong>{revealed&&tv&&<small>{q.counts?.[i]??0}</small>}{correct&&<Check size={22}/>}</button>;
  })}</div>
  {!revealed&&(choice!==null&&choice!==undefined&&!tv?<p className="quiz-locked" role="status">Answer locked in</p>:<p className="quiz-progress">{state.stats.answers}/{state.stats.players} answered</p>)}
  {revealed&&<><p className="quiz-explanation">{q.explanation}</p>{!tv&&me&&<p className="quiz-answer-verdict">{choice===q.correct?'CORRECT!':choice==null?'NO ANSWER':'INCORRECT'}</p>}
   {tv&&!compact&&<div className="quiz-results-board"><Scoreboard state={state} startedAt={startedAt} endsAt={endsAt}/></div>}
   <p className="reveal-countdown">Next {q.ordinal===15?'final results':q.ordinal%5===0?'round':'question'} · {seconds}s</p>
  </>}
 </section>;
}
