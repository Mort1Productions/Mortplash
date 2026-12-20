import {GetReady} from './anticipation';
import {Avatar} from './avatars';
import {Gamepad2} from 'lucide-react';
import {useState,useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import type {State} from './game-types';
import {ThemeSpin} from './theme-spin';
import {ThemeBadge,themeName} from './theme-picker';
import {MobileCountdown} from './mobile-countdown';
import {Scoreboard,WinnerCelebration,Highscores,MobileCoinReward,TvCoinReward} from './round-ui';
import {Brain,MessageCircle,Check,X,Flame,Zap,Target,Shield,Crown,Coins,Lock,GraduationCap} from 'lucide-react';
import {rewardStart,isRewardScene} from './mortcoin-timing';
import './quiz.css';
import {lazy,Suspense} from 'react';
const LearnMenu=lazy(()=>import('./learn').then(m=>({default:m.LearnMenu})));

export type GameMode='classic'|'quiz';
export const QUIZ_MODIFIERS=['double','mystery','closest','streak','underdog','gamble'] as const;
const MODS=[['double','Double or Nothing','Once per game'],['mystery','Mystery Question','Double points'],['closest','Closest Wins','Numerical estimate'],['streak','Answer Streaks','3 and 5 correct'],['underdog','Underdog','Comeback bonus'],['gamble','Final Gamble','Wager up to 30%']] as const;
export function QuizModifiers({value,onChange,disabled=false,modal=false}:{value:string[];onChange:(v:string[])=>void;disabled?:boolean;modal?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 const content=<div className="quiz-mod-grid">{MODS.map(([id,name,desc])=><label key={id} className="quiz-mod-option"><input type="checkbox" checked={value.includes(id)} disabled={disabled} onChange={e=>onChange(e.target.checked?[...value,id]:value.filter(v=>v!==id))}/><span><strong>{name}</strong><small>{desc}</small></span></label>)}</div>;
 if(modal)return <><button className="quiz-modifiers quiz-mod-open" type="button" disabled={disabled} onClick={()=>ref.current?.showModal()}>QUIZ MODIFIERS · {value.length}/6</button><dialog ref={ref} className="quiz-mod-dialog" aria-label="Quiz modifiers"><header><strong>QUIZ MODIFIERS</strong><button className="icon-link" type="button" aria-label="Close quiz modifiers" onClick={()=>ref.current?.close()}><X/></button></header>{content}<button className="button primary" type="button" onClick={()=>ref.current?.close()}>Done <Check size={18}/></button></dialog></>;
 return <details className="quiz-modifiers"><summary>QUIZ MODIFIERS · {value.length}/6</summary>{content}</details>;
}
export const quizThemeIds=Array.from({length:21},(_,i)=>'t'+i).filter(id=>id!=='t19');
export function GameModePicker({value,onChange,disabled=false,quizOnly=false,learnAllowed=false}:{value:GameMode;onChange:(v:GameMode)=>void;disabled?:boolean;quizOnly?:boolean;learnAllowed?:boolean}){
 const [open,setOpen]=useState(false);
 const learning=open&&learnAllowed;
 return <><div className={'quiz-game-picker'+(learning?' learn-selected':'')} role="group" aria-label="Select game"><div className="quiz-game-options">{(['classic','quiz'] as const).map(mode=>{
  const locked=quizOnly&&mode==='classic',selected=!learning&&!locked&&value===mode;
  return <button key={mode} type="button" disabled={disabled||locked} className={locked?'mode-locked':selected?'selected':''} data-mode={mode} aria-pressed={selected} aria-label={locked?'Classic — locked':undefined} title={locked?'Classic is locked':undefined} onClick={()=>{if(!disabled&&!locked){setOpen(false);if(!learning||mode!==value)onChange(mode);}}}>{locked?<Lock className="mode-lock" size={44} aria-hidden="true"/>:mode==='classic'?<MessageCircle size={44} aria-hidden="true"/>:<Brain size={44} aria-hidden="true"/>}<strong>{mode==='classic'?'CLASSIC':'QUIZ'}</strong></button>;
 })}<button type="button" disabled={disabled||!learnAllowed} className={!learnAllowed?"mode-locked":learning?"selected":""} aria-pressed={learning} data-mode="learn" aria-label={learnAllowed?"Learn":"Learn — locked"} onClick={()=>setOpen(true)}><GraduationCap size={38}/><strong>LEARN</strong>{!learnAllowed&&<Lock className="mode-lock" size={20}/>}</button></div></div>{learning&&<Suspense fallback={<section className="practice-menu" aria-busy="true">Loading…</section>}><LearnMenu/></Suspense>}</>;
}
export function QuizRoundName({state}:{state:State}){return <span>{state.room.round===1?'GENERAL KNOWLEDGE':state.room.round===2?(themeName(state.room.theme)||'THEME SPIN'):'TRUE OR FALSE'}</span>;}
// One gameplay header on the public screen; player screens retain their own context.
export function usesQuizGameplayHeader(state:State|null|undefined){
 return state?.room.gameMode==='quiz'&&['setup','write','results'].includes(state.room.phase);
}
export function QuizGameplayHeader({state,seconds,anticipation=0,logo,menu}:{state:State;seconds:number;anticipation?:number;logo:ReactNode;menu:ReactNode}){
 const r=state.room,q=state.quiz,final=(r.questionOrdinal??q?.ordinal)===15;
 return <header className="tv-topbar quiz-game-header">{logo}<div className="quiz-header-context"><strong><QuizRoundName state={state}/></strong><span>{final?'FINAL QUESTION':`QUESTION ${r.questionNumber??1} / ${r.questionCount??5}`}</span></div><div className="quiz-header-controls"><span className="quiz-header-round">ROUND {r.round} / {r.maxRounds}</span>{q&&['write','setup'].includes(r.phase)&&(anticipation>0?<GetReady remaining={anticipation} compact/>:<MobileCountdown seconds={seconds} duration={q.duration}/>)}{menu}</div></header>;
}
export function QuizRoomDetails({state}:{state:State}){
 return <div className="quiz-room-details"><small>ROOM DETAILS</small><strong>{state.room.code}</strong><span>{state.stats.players} {state.stats.players===1?'player':'players'} · Questions: {state.room.questionLanguage==='nb'?'Norwegian':'English'}</span></div>;
}
export function QuizIntro({state,tv=false}:{state:State;tv?:boolean}){
 if(state.room.round===2&&tv)return <ThemeSpin state={state} allowedIds={quizThemeIds}/>;
 if(state.room.round===2)return <section className="quiz-intro"><h1>THEME SPIN</h1><p>Watch the host screen!</p></section>;
 const scene=<section className={'quiz-intro '+(tv?'quiz-intro-tv':'')} role="status"><small>ROUND {state.room.round}</small><img className="quiz-round-art" src={state.room.round===1?"/quiz/general-knowledge.webp":"/quiz/true-or-false.webp"} alt={state.room.round===1?"General Knowledge":"True or False"}/></section>;
 return tv?createPortal(scene,document.body):scene;
}
export function QuizStage({state,seconds,anticipation=0,startedAt,endsAt,tv=false,compact=!tv,headerContext=false,hostPlaying=false,busy=false,submit,wagerSubmit}:{state:State;seconds:number;anticipation?:number;startedAt:number;endsAt:number;tv?:boolean;compact?:boolean;headerContext?:boolean;hostPlaying?:boolean;busy?:boolean;submit?:(ordinal:number,answer:{choice?:number;guess?:string;double?:boolean})=>Promise<void>;wagerSubmit?:(ordinal:number,wager:number)=>Promise<void>}){
 const q=state.quiz,phase=state.room.phase,me=state.players.find(p=>p.id===state.me?.id),[pending,setPending]=useState<number|null>(null),[double,setDouble]=useState(false),[guess,setGuess]=useState(''),[wager,setWager]=useState(0),submitting=useRef(false);
 if(phase==='theme_roll')return <QuizIntro state={state} tv={tv}/>;
 if(phase==='finished')return <section className="quiz-stage quiz-finished"><WinnerCelebration state={state}/><Scoreboard state={state}/><Highscores state={state}/></section>;
 if(!q)return null;
 if(anticipation>0&&!tv)return <GetReady remaining={anticipation}/>;
 const revealed=phase==='results',choice=q.selected??pending,kind=q.kind??'normal',locked=choice!=null,interactive=(!tv||hostPlaying)&&!!state.me,waiting=hostPlaying&&anticipation>0,disabled=!interactive||revealed||busy||waiting||locked||seconds===0;
 const hostTag=hostPlaying&&state.me?<div className="quiz-host-player-tag"><Gamepad2 size={17}/><Avatar id={state.me.avatarId} slot={state.me.slot} size={28}/><strong>{state.me.nickname}</strong></div>:null;
 const special=kind==='mystery'?{title:'MYSTERY QUESTION',text:'Double Mortcoins for a correct answer',Icon:Zap}:kind==='closest'?{title:'CLOSEST WINS',text:'Closest guesses earn 300 / 200 / 100',Icon:Target}:kind==='underdog'?{title:'UNDERDOG BONUS',text:'Eligible last-place players can earn 500 extra',Icon:Shield}:kind==='gamble'?{title:'FINAL GAMBLE',text:'True or False · Your wager is at stake',Icon:Crown}:null;
 const send=async(answer:{choice?:number;guess?:string;double?:boolean})=>{if(!submit||submitting.current||disabled)return;submitting.current=true;setPending(answer.choice??0);try{await submit(q.ordinal,answer);}finally{submitting.current=false;setPending(null);}};
 if(phase==='setup'&&kind==='gamble'){
  const max=q.wagerMax??0,amount=Math.min(max,wager);
  return <section className={'quiz-stage quiz-gamble '+(tv?'quiz-tv':'quiz-phone')} data-host-playing={hostPlaying||undefined}>{hostTag}<div className="quiz-special quiz-special-gamble"><Crown/><strong>FINAL GAMBLE</strong></div>{!headerContext&&<><div className="quiz-meta"><span>QUESTION 5/5</span><MobileCountdown seconds={seconds} duration={q.duration}/></div><h2>TRUE OR FALSE</h2></>}{q.gambleCategory&&<div className="quiz-wager-category"><small>CATEGORY</small><strong>{q.gambleCategory}</strong></div>}<p>Wager up to 30% of your Mortcoins before the question is revealed.</p>{!interactive?<p className="quiz-progress">{q.wagersReady??0}/{state.stats.players} wagers locked</p>:q.wager!=null?<div className="quiz-wager-amount">Wager locked: {q.wager.toLocaleString('en-US')}</div>:<div className="quiz-wager-controls"><strong className="quiz-wager-amount">{amount.toLocaleString('en-US')} Mortcoins</strong><input type="range" aria-label="Wager amount" min={0} max={max} step={1} value={amount} disabled={busy||waiting||seconds===0} onChange={e=>setWager(Number(e.target.value))}/><div className="quiz-wager-presets">{[0,.1,.2,.3].map(p=><button type="button" className="button secondary" key={p} disabled={busy||waiting||seconds===0} onClick={()=>setWager(Math.min(max,Math.floor((me?.score??0)*p)))}>{Math.round(p*100)}%</button>)}</div><button className="button primary" disabled={busy||waiting||seconds===0} onClick={()=>void wagerSubmit?.(q.ordinal,amount)}>LOCK WAGER</button></div>}</section>;
 }
 if(revealed&&isRewardScene(seconds))return tv?<TvCoinReward state={state} startedAt={rewardStart(startedAt,endsAt,true)} endsAt={endsAt} compact={compact}/>:<MobileCoinReward state={state} startedAt={rewardStart(startedAt,endsAt,true)} endsAt={endsAt}/>;
 return <section className={'quiz-stage '+(tv?'quiz-tv':'quiz-phone')} data-quiz-phase={phase} data-quiz-kind={kind} data-host-playing={hostPlaying||undefined}>
  {!headerContext&&<><div className="quiz-meta"><span>QUESTION {state.room.questionNumber}/5</span>{!revealed&&<MobileCountdown seconds={seconds} duration={q.duration}/>}</div>
  <h3 className="quiz-round-name"><QuizRoundName state={state}/></h3></>}
  {special&&<div className={'quiz-special quiz-special-'+kind}><special.Icon/><div><strong>{special.title}</strong><small>{special.text}</small></div></div>}
  {hostTag}{interactive&&<div className="quiz-perks">{q.streakEnabled&&<span className="quiz-streak"><Flame size={17}/> {q.streak??0} STREAK{revealed&&(q.streak===3||q.streak===5)&&<b> MILESTONE!</b>}</span>}{!revealed&&q.doubleAvailable&&<button className={'quiz-double '+(double?'active':'')} type="button" aria-pressed={double} disabled={disabled} onClick={()=>setDouble(v=>!v)}><Coins size={17}/> DOUBLE OR NOTHING{double?' · ON':''}</button>}{q.doubleUsed&&<small>DOUBLE USED</small>}{q.underdogEligible&&<span className="quiz-streak">+500 IF CORRECT</span>}{kind==='gamble'&&q.wager!=null&&<span>WAGER: {q.wager.toLocaleString('en-US')}</span>}</div>}
  <div className="prompt-card quiz-prompt"><h2>{state.room.prompt}</h2></div>
  {kind==='closest'?revealed?<div className="quiz-number-reveal"><strong>{q.target?.toLocaleString('en-US')}</strong>{tv?<div className="quiz-guess-list">{q.guesses?.map((g,i)=><div key={i}><span>{g.name}</span><b>{g.guess.toLocaleString('en-US')}</b></div>)}</div>:q.guess!=null&&<p>Your guess: {q.guess.toLocaleString('en-US')}</p>}</div>:!interactive?<p className="quiz-progress">Enter your estimate on your phone.</p>:<form className="quiz-guess-form" onSubmit={e=>{e.preventDefault();void send({guess:guess.replace(',','.')});}}><input aria-label="Your numerical guess" inputMode="decimal" type="text" maxLength={14} placeholder="Your estimate" value={q.guess!=null?String(q.guess):guess} disabled={disabled} onChange={e=>setGuess(e.target.value)}/><button className="button primary" disabled={disabled||!/^\d{1,10}([.,]\d{1,3})?$/.test(guess)}>LOCK GUESS</button></form>:<div className="quiz-options" data-count={q.options.length} data-revealed={revealed||undefined}>{q.options.map((option,i)=>{
   const correct=revealed&&q.correct===i,wrong=revealed&&choice===i&&!correct;
   const cls='quiz-option quiz-option-'+i+(correct?' correct':'')+(wrong?' wrong':'')+(choice===i&&(!hostPlaying||revealed)?' chosen':'')+(revealed&&!correct?' dim':'');
   return <button key={i} className={cls} disabled={disabled} onClick={()=>void send({choice:i,double:double&&!!q.doubleAvailable})}><span className="quiz-letter">{q.options.length===2?(i===0?'✓':'✕'):String.fromCharCode(65+i)}</span><strong>{option}</strong>{revealed&&tv&&<small>{q.counts?.[i]??0}</small>}{correct?<span className="quiz-correct-mark" role="img" aria-label="Correct answer"><Check strokeWidth={4} size={30}/></span>:revealed?<span className="quiz-incorrect-mark" role="img" aria-label="Incorrect answer"><X size={18} strokeWidth={2.5}/></span>:null}</button>;
  })}</div>}
  {!revealed&&(locked&&interactive?<p className="quiz-locked" role="status">Answer locked in</p>:<p className="quiz-progress">{state.stats.answers}/{state.stats.players} answered</p>)}
  {revealed&&<><p className="quiz-explanation">{q.explanation}</p>{interactive&&me&&kind!=='closest'&&<p className="quiz-answer-verdict">{choice==null?'NO ANSWER':(q.isCorrect??choice===q.correct)?'CORRECT!':'INCORRECT'}</p>}</>}
 </section>;
}

