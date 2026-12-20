import {useState,useEffect,useRef} from 'react';
import {Trophy,X,ArrowLeft,ArrowRight,Check,GraduationCap,Lock,RefreshCw,Volume2,VolumeX,Image as ImageIcon} from 'lucide-react';
import {AnimatedLogo} from './animated-logo';
import {Avatar} from './avatars';
import {avatarOptions} from './avatar-catalog';
import {learnApi,type LearnState} from './learn-api';
import {stopShowCue} from './show-audio';
import {Mortcoin,CoinBurst,CoinExplosion} from './mortcoins';
import {playScoreReward,playCoinExplosion} from './score-reward';
import {coinArrival,coinProgress} from './mortcoin-timing';
import {ExerciseVisual,pictureUrl} from './learn-visual';
import './learn.css';

const message=(e:unknown,fallback:string)=>e instanceof Error?e.message:fallback;
import {createPortal} from 'react-dom';
import {Sprout,Flame,Calculator,BookOpen,Languages,SlidersHorizontal} from 'lucide-react';
const LEARN_COINS=5, LEARN_REWARD_MS=900, LEARN_SCREEN_MS=2000, LEARN_REVEAL_MS=200, LEARN_WRONG_MS=4200;
const learnTotal=(correct:number)=>correct*LEARN_COINS;
const levels=['Very easy','Easy','Medium','Hard','Very hard'];
type Card=LearnState['profile'];
const MATH_GROUPS=[{name:'Addition',ids:[1]},{name:'Subtraction',ids:[2]},{name:'Number bonds',ids:[3]},{name:'Number sense',ids:[5,11,12,7]},{name:'Patterns',ids:[6]},{name:'Clock',ids:[13]},{name:'Shapes',ids:[14]},{name:'Multiplication and division',ids:[9,10],min:8}];
const READING_GROUPS=[{name:'Picture → word',ids:[1]},{name:'Word → picture',ids:[2]},{name:'Missing letter',ids:[3]},{name:'Read a short phrase',ids:[4],min:7}];
const ALL_MATH=MATH_GROUPS.flatMap(x=>x.ids),ALL_READING=READING_GROUPS.flatMap(x=>x.ids);
const toggleGroup=(current:number[],ids:number[])=>ids.some(x=>current.includes(x))?current.filter(x=>!ids.includes(x)):[...current,...ids];
function hasMath(skills:number[],age:number,advanced:boolean){return MATH_GROUPS.some(g=>g.ids.some(x=>skills.includes(x))&&(!g.min||age>=g.min&&advanced))}
function hasReading(skills:number[],age:number){return READING_GROUPS.some(g=>g.ids.some(x=>skills.includes(x))&&(!g.min||age>=g.min))}

export function LearnMenu(){
 const [cards,setCards]=useState<Card[]>([]),[id,select]=useState(''),[age,level]=useState(7),[mask,toggle]=useState(1),[advanced,setAdvanced]=useState(false),[length,setLength]=useState(10),[mathSkills,setMathSkills]=useState(ALL_MATH),[readingSkills,setReadingSkills]=useState(ALL_READING);
 const [game,play]=useState<LearnState|null>(null),[error,fail]=useState(''),[busy,wait]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),settings=useRef<HTMLDialogElement>(null);
 const selectedMath=hasMath(mathSkills,age,advanced),selectedReading=hasReading(readingSkills,age),valid=(!(mask&1)||selectedMath)&&(!(mask&8)||selectedReading);
 useEffect(()=>{
  let live=true;
  try{localStorage.removeItem('mortplash-learn-session')}catch{}
  learnApi<{profiles:Card[]}>('learn_cards').then(({profiles})=>{
   if(live){setCards(profiles);if(!profiles.length)fail('No players available.')}
  }).catch(e=>{if(live)fail(message(e,'Could not load players.'))});
  return ()=>{live=false};
 },[]);
 useEffect(()=>{if(game)dialog.current?.showModal()},[game]);
 function choose(p:Card){select(p.id);level(p.age);toggle(p.categories);setAdvanced(!!p.advanced);setLength(p.sessionLength??10);setMathSkills(p.mathSkills??ALL_MATH);setReadingSkills(p.readingSkills??ALL_READING);fail('')}
 async function start(){
  if(!id||busy||!valid)return;
  wait(true);fail('');
  try{play(await learnApi<LearnState>('learn_start',{id,age,categories:mask,advanced:advanced&&age>=8&&!!(mask&1),sessionLength:length,mathSkills,readingSkills}))}
  catch(e){fail(message(e,'Could not start Learn.'))}finally{wait(false)}
 }
 function back(p:Card){
  setCards(list=>list.map(x=>x.id===p.id?p:x));choose(p);play(null)
 }
 return <section className="practice-menu" aria-label="Learn options">
  <div className="practice-cards">{cards.map(p=>{
   const next=p.thresholds[p.unlocked],prev=p.thresholds[p.unlocked-1]??0;
   return <button type="button" key={p.id} disabled={busy} aria-pressed={id===p.id} onClick={()=>choose(p)}>
    <Avatar id={p.avatar} size={68}/><strong>{p.name}</strong>
    <span><Mortcoin/>{learnTotal(p.correct).toLocaleString('nb-NO')}</span>
    <progress aria-label="Next avatar" max={next?next-prev:1} value={next?p.correct-prev:1}/>
    <small>{next===undefined?'Alle figurer':Math.max(0,next-p.correct)+' til neste figur'}</small>
   </button>
  })}</div>
  {error&&<p role="alert">{error}</p>}
  {!cards.length&&!error&&<p>Loading…</p>}
  <fieldset disabled={!id||busy}>
   <div className="practice-level"><Sprout aria-label="Easy"/><div>
    <input aria-label="Difficulty" aria-valuetext={levels[age-5]} type="range" min="5" max="9" step="1" value={age} onChange={e=>level(+e.target.value)}/>
    <span style={{left:((age-5)*25)+'%'}}><Mortcoin/></span>
   </div><Flame aria-label="Hard"/></div>
   <div className="practice-types">{[{bits:1,label:'Maths',Icon:Calculator},{bits:8,label:'Norwegian',Icon:BookOpen},{bits:6,label:'English',Icon:Languages}].map(({bits,label,Icon})=><button key={bits} type="button" aria-pressed={!!(mask&bits)} onClick={()=>toggle(m=>(m&bits?(m&~bits):(m|bits))||m)}><Icon/><strong>{label}</strong>{!!(mask&bits)&&<Check className="practice-check"/>}</button>)}</div>
   <button type="button" className="practice-settings-button" aria-label="Exercise options" onClick={()=>settings.current?.showModal()}><SlidersHorizontal size={18}/> Exercise options</button>
   <dialog ref={settings} className="practice-settings-dialog" aria-label="Exercise options">
    <header><strong>Exercise options</strong><button type="button" className="learn-icon" aria-label="Close exercise options" onClick={()=>settings.current?.close()}><X/></button></header>
    <div className="practice-settings-content">
     <section><h3>Maths</h3>{MATH_GROUPS.map(g=><label key={g.name}><input type="checkbox" checked={g.ids.some(x=>mathSkills.includes(x))&&(!g.min||advanced)} disabled={!!g.min&&age<g.min} onChange={()=>{if(g.min){setAdvanced(x=>!x);if(!advanced&&!g.ids.some(x=>mathSkills.includes(x)))setMathSkills(x=>[...x,...g.ids]);}else setMathSkills(x=>toggleGroup(x,g.ids));}}/>{g.name}</label>)}</section>
     <section><h3>Norwegian</h3>{READING_GROUPS.map(g=><label key={g.name}><input type="checkbox" checked={g.ids.some(x=>readingSkills.includes(x))} disabled={!!g.min&&age<g.min} onChange={()=>setReadingSkills(x=>toggleGroup(x,g.ids))}/>{g.name}</label>)}</section>
     <section><h3>English</h3>{[{bit:2,label:'Norwegian to English'},{bit:4,label:'English to Norwegian'}].map(({bit,label})=><label key={bit}><input type="checkbox" checked={!!(mask&bit)} onChange={()=>toggle(m=>(m^bit)||m)}/>{label}</label>)}</section>
     <section><h3>Practice length</h3><div className="practice-session-choice" role="group" aria-label="Practice length" lang="nb"><button type="button" aria-pressed={length===10} onClick={()=>setLength(10)}>10 oppgaver</button><button type="button" aria-pressed={length===0} onClick={()=>setLength(0)}>Fri øving</button></div></section>
    </div><button className="button primary" type="button" onClick={()=>settings.current?.close()}>Done <Check size={18}/></button>
   </dialog>
   {!valid&&<small role="status">Choose at least one exercise for each selected subject.</small>}
   <button type="button" className="button primary" disabled={!valid} onClick={start}>PLAY <ArrowRight/></button>
  </fieldset>
  {game&&createPortal(<dialog className="practice-dialog" aria-label="Learn" ref={dialog} onCancel={e=>e.preventDefault()}><LearnPlayer initial={game} back={back}/></dialog>,document.body)}
 </section>
}
function Progress({state,onCollection,start,total}:{start:number;total:number;state:LearnState;onCollection:()=>void}){
 const p=state.profile,thresholds=p.thresholds,threshold=thresholds[p.unlocked],prev=thresholds[p.unlocked-1]??0,pct=threshold===undefined?100:Math.max(0,Math.min(100,(p.correct-prev)/(threshold-prev)*100));
 return <section className="learn-progress"><div className="learn-player"><span className={start?"learn-hop":""} style={start?{animationDelay:(LEARN_REVEAL_MS+coinArrival(0,LEARN_COINS)*LEARN_REWARD_MS)+"ms"}:undefined}><Avatar id={p.avatar} size={70}/></span><div><h2>{p.name}</h2><strong>{p.correct} riktige</strong><span className="learn-coins mortcoin-counter"><Mortcoin/><b>{total}</b>{!!start&&<><CoinBurst points={LEARN_COINS} steps={LEARN_COINS} duration={LEARN_REWARD_MS} startedAt={start} compact/><CoinExplosion points={LEARN_COINS} steps={LEARN_COINS} endsAt={start+LEARN_SCREEN_MS} compact/></>}</span></div><button className="learn-icon" onClick={onCollection} disabled={!!start} aria-label="Mine figurer"><ImageIcon size={25}/><small>{p.unlocked}/28</small></button></div>
 <div className="learn-progress-info"><span>{threshold===undefined?'Alle figurer er låst opp!':'Neste figur'}</span>{threshold!==undefined&&<b>{Math.max(0,threshold-p.correct)} riktige igjen!</b>}</div><div className="learn-track" role="progressbar" aria-label="Fremgang mot neste figur" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><i style={{width:pct+'%'}}/></div></section>;
}
function LearnPlayer({initial,back}:{initial:LearnState;back:(p:Card)=>void}){
 const [state,setState]=useState(initial),[error,setError]=useState(''),[busy,setBusy]=useState(false),[collection,setCollection]=useState(false),[muted,setMuted]=useState(()=>{try{return localStorage.getItem('mortplash-learn-muted')==='true';}catch{return false;}}),[celebrate,setCelebrate]=useState<number|null>(null);
 const unlockButton=useRef<HTMLButtonElement>(null);
 const [sessionDone,setSessionDone]=useState(false);
 const [motionPaused,setMotionPaused]=useState(()=>document.hidden);
 useEffect(()=>{const update=()=>setMotionPaused(document.hidden);document.addEventListener("visibilitychange",update);return()=>document.removeEventListener("visibilitychange",update)},[]);
 useEffect(()=>{if(celebrate!==null)unlockButton.current?.focus();},[celebrate]);
 const pending=useRef(false),live=useRef(false),audio=useRef<AudioContext|null>(null),seen=useRef(new Set<string>()),awardQuestion=useRef('');
 function unlockAudio(){if(muted||document.hidden)return;try{const C=window.AudioContext||(window as any).webkitAudioContext;if(!C)return;audio.current??=new C();void audio.current?.resume().catch(()=>{});}catch{}}
 const [award,setAward]=useState(0),[gain,setGain]=useState(LEARN_COINS);
 const quiet=useRef(muted);
 quiet.current=muted;
 useEffect(()=>{
  if(!award)return;
  let frame=0,stop=()=>{},played=false,exploded=false;
  const tick=()=>{
   const elapsed=Date.now()-award;
   if(document.hidden||elapsed>=LEARN_SCREEN_MS){
    setAward(0);setGain(LEARN_COINS);awardQuestion.current='';
    if(state?.question.unlockedNow!=null)setCelebrate(state.question.unlockedNow);
    return;
   }
   if(elapsed>=0){
    const ctx=audio.current;
    if(!played){played=true;if(ctx&&!quiet.current)stop=playScoreReward(ctx,award,LEARN_REWARD_MS,LEARN_COINS,1,true,LEARN_COINS);}
    if(quiet.current)stop();
    setGain(Math.round(LEARN_COINS*coinProgress(Math.min(1,elapsed/LEARN_REWARD_MS),LEARN_COINS)));
    if(!exploded&&elapsed>=LEARN_SCREEN_MS-1000){
     exploded=true;if(ctx&&!quiet.current&&elapsed<LEARN_SCREEN_MS-800)playCoinExplosion(ctx,1,true);
    }
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  const hide=()=>{if(document.hidden){stop();setAward(0);setGain(LEARN_COINS);awardQuestion.current='';if(state.question.unlockedNow!=null)setCelebrate(state.question.unlockedNow);}};
  document.addEventListener('visibilitychange',hide);
  return ()=>{cancelAnimationFrame(frame);stop();document.removeEventListener('visibilitychange',hide);};
 },[award]);
 async function run(action:string,data:Record<string,unknown>={}){
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{
   const value=await learnApi<LearnState>(action,{...data,id:initial.profile.id});
   if(!live.current)return;
   const q=value.question;
   // Never play or finish a stale reward if another device has moved on.
   if(awardQuestion.current&&awardQuestion.current!==q.id){awardQuestion.current='';setAward(0);setGain(LEARN_COINS);setCelebrate(null);}
   if(action==='learn_answer'&&q.id===data.questionId&&q.selected===data.choice&&!seen.current.has(q.id)){
    seen.current.add(q.id);
    if(!document.hidden){
     if(q.correct){awardQuestion.current=q.id;setGain(0);setAward(Date.now()+LEARN_REVEAL_MS);}
     // No error buzzer: mistakes are part of learning.
    }else if(q.unlockedNow!=null)setCelebrate(q.unlockedNow);
   }
   setState(value);
  }catch(e){
   if(!live.current)return;
   setError(message(e,'Tilkoblingen ble brutt. Prøv igjen.'));
  }finally{pending.current=false;if(live.current){setBusy(false);}}
 }
 useEffect(()=>{live.current=true;const visibility=()=>{if(document.hidden){stopShowCue(audio.current);void audio.current?.close().catch(()=>{});audio.current=null;return;}if(!pending.current)void run('learn_state');};const online=()=>{if(!pending.current)void run('learn_state');};document.addEventListener('visibilitychange',visibility);window.addEventListener('online',online);
 return()=>{live.current=false;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('online',online);stopShowCue(audio.current);if(audio.current){void audio.current.close().catch(()=>{});audio.current=null;}};
 },[]);
 function mute(){setMuted(v=>{const next=!v;try{localStorage.setItem('mortplash-learn-muted',String(next));}catch{}if(next){stopShowCue(audio.current);void audio.current?.close().catch(()=>{});audio.current=null;}return next;});}

 const q=state.question,answered=q.selected!==undefined,word=q.kind==='word'||(!q.kind&&state.profile.subject==='english'),finished=!!state.session?.length&&state.session.answered>=state.session.length;
 useEffect(()=>{setSessionDone(false)},[q.id]);
 // Only advance the exact answered question once its reveal/reward has finished.
 // Collection, avatar choice, hidden tabs and errors all suspend the local timer.
 // The server's question ID check makes reconnects and duplicate next calls safe.
 useEffect(()=>{
  if(!answered||award||busy||collection||celebrate!==null||motionPaused||error||sessionDone)return;
  const questionId=q.id;
  const timer=window.setTimeout(()=>{
   if(!document.hidden&&!pending.current&&live.current){if(finished)setSessionDone(true);else void run('learn_next',{questionId});}
  },q.correct?160:LEARN_WRONG_MS);
  return()=>window.clearTimeout(timer);
 },[q.id,answered,q.correct,award,busy,collection,celebrate,motionPaused,error,finished,sessionDone]);
 return <main className="learn-app mort-app" lang="nb" data-motion-paused={motionPaused||undefined}><div className="learn-shell learn-player-shell">
 <header className="learn-header"><button className="learn-icon" aria-label="Tilbake" disabled={busy} onClick={()=>back(state.profile)}><ArrowLeft/></button>
 <div className="learn-brand"><AnimatedLogo/><strong><GraduationCap size={19}/> LEARN</strong></div>
 <div className="learn-tools"><button className="learn-icon" aria-label={muted?'Slå på lyd':'Slå av lyd'} onClick={mute}>{muted?<VolumeX/>:<Volume2/>}</button></div></header>
 {error&&<div className="learn-error" role="alert">{error}<button onClick={()=>void run('learn_state')} disabled={busy}><RefreshCw size={16}/> Koble til på nytt</button></div>}
 <Progress start={award} total={learnTotal(state.profile.correct)-(award?LEARN_COINS-gain:0)} state={state} onCollection={()=>{setCollection(true)}}/>
 {!!state.session?.length&&<div className="learn-session-progress" aria-label={state.session.answered+' av '+state.session.length+' oppgaver'}><span>{state.session.answered}/{state.session.length}</span><div>{Array.from({length:state.session.length},(_,i)=><i key={i} className={i<state.session!.answered?'done':''}/>)}</div></div>}
 {collection?<section className="learn-card learn-collection"><div className="learn-collection-title"><h2>Mine figurer</h2><button className="learn-secondary" onClick={()=>setCollection(false)}>Tilbake</button></div><div className="learn-avatar-grid">{avatarOptions.map(a=>{const locked=a.id>=state.profile.unlocked;return <button key={a.id} className={'learn-avatar-choice'+(state.profile.avatar===a.id?' chosen':'')} disabled={locked||busy} aria-label={a.nb+(locked?' – låst opp ved '+state.profile.thresholds[a.id]+' riktige':'')} onClick={()=>void run('learn_avatar',{avatar:a.id})}><Avatar id={a.id} size={68}/>{locked?<><Lock size={16}/><small>{state.profile.thresholds[a.id]}</small></>:<small>{a.nb}</small>}{state.profile.avatar===a.id&&<Check size={17}/>}</button>;})}</div></section>:sessionDone?<section className="learn-card learn-session-done" aria-label="Økt ferdig"><div className="learn-session-trophy"><Trophy size={58}/>{Array.from({length:8},(_,i)=><i key={i} style={{'--n':i,'--angle':(i*45)+'deg'} as React.CSSProperties}/>)}</div><h1>Bra jobbet!</h1><strong>{state.session?.correct??0} riktige av {state.session?.length??10}</strong><span className="learn-session-reward"><Mortcoin/> +{(state.session?.correct??0)*LEARN_COINS}</span><button className="learn-primary" disabled={busy} onClick={()=>void run('learn_continue')}>Øv litt til <ArrowRight/></button><button className="learn-secondary" disabled={busy} onClick={()=>back(state.profile)}>Ferdig</button></section>:q&&<section className="learn-game" aria-label="Oppgave" key={q.id}><div data-kind={q.kind??undefined} className={'learn-question'+(q.visual?' has-visual':'')}><h1>{word&&<small>{q.reverse?'Hva heter dette på norsk?':'Hva heter dette på engelsk?'}</small>}{q.kind==='reading_word'&&<small>Velg riktig bilde</small>}{q.kind==='reading_missing'&&<small>Hvilken bokstav mangler?</small>}{q.prompt}</h1>{q.visual&&<ExerciseVisual visual={q.visual} word={q.prompt}/>}
</div><div className={q.kind==='clock'?"learn-answers clock":q.optionPictures?"learn-answers pictures":q.labels?"learn-answers words":"learn-answers"}>{q.options.map((value,i)=><button type="button" key={value} data-choice={i} disabled={busy||answered} className={answered?(value===q.answer?'correct':value===q.selected?'mistake':'dim'):''} onClick={()=>{unlockAudio();void run('learn_answer',{questionId:q.id,choice:value});}}>{q.optionPictures?<><img src={pictureUrl(q.optionPictures[i])} alt={q.labels?.[i]??"Bilde"}/>{answered&&<span>{q.labels?.[i]}</span>}</>:<span>{q.labels?.[i]??value}</span>}{answered&&value===q.selected&&!q.correct&&<X size={30} strokeWidth={4}/>}{answered&&value===q.answer&&<Check size={23}/>}</button>)}</div>
 {answered&&<div className="learn-feedback" role="status"><strong className={q.correct?'right':''}>{q.correct?'Helt riktig!':'Prøv igjen senere!'} {q.correct?(award&&gain===0?'':'+'+LEARN_COINS):''}</strong>{!q.correct&&<span className="learn-explanation">{q.explanation||'Riktig svar: '+(q.labels?.[q.options.indexOf(q.answer??0)]??q.answer)}</span>}</div>}{!answered&&busy&&<p className="learn-status" role="status">Lagrer…</p>}</section>}
 {celebrate!==null&&!collection&&<div className="learn-unlock-overlay" role="dialog" aria-modal="true" aria-label="Ny figur" onKeyDown={e=>{if(e.key==='Escape'){setCelebrate(null);return;}if(e.key==='Tab'){const controls=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));if(controls.length&&((e.shiftKey&&document.activeElement===controls[0])||(!e.shiftKey&&document.activeElement===controls.at(-1)))){e.preventDefault();controls[e.shiftKey?controls.length-1:0].focus();}}}}><article className="learn-unlock"><div className="learn-confetti" aria-hidden="true">{Array.from({length:16},(_,i)=><i key={i} style={{'--n':i,'--angle':i*22.5+'deg'} as React.CSSProperties}/>)}</div><h2>NY FIGUR!</h2><Avatar id={celebrate} size={154} highlighted/><strong>{avatarOptions[celebrate]?.nb}</strong><button ref={unlockButton} className="learn-primary" disabled={busy} onClick={()=>{void run('learn_avatar',{avatar:celebrate});setCelebrate(null);}}>Bruk figuren <Check/></button><button className="learn-secondary" onClick={()=>setCelebrate(null)}>Fortsett</button></article></div>}
 </div></main>;
}
