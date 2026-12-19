import {useState,useEffect,useRef,type FormEvent} from 'react';
import {X,ArrowLeft,ArrowRight,Check,GraduationCap,Lock,LogOut,RefreshCw,Volume2,VolumeX,Image as ImageIcon,KeyRound,Shield,ExternalLink} from 'lucide-react';
import {AnimatedLogo} from './animated-logo';
import {Avatar} from './avatars';
import {avatarOptions} from './avatar-catalog';
import {FullscreenControl} from './fullscreen';
import {navigate} from './navigation';
import {gameApi} from './game-api';
import {learnApi,getLearnToken,clearLearnToken,LEARN_SESSION,type LearnState,type LearnProfile} from './learn-api';
import {playShowCue,stopShowCue} from './show-audio';
import {Mortcoin,CoinBurst,CoinExplosion} from './mortcoins';
import {playScoreReward,playCoinExplosion} from './score-reward';
import {COIN_REWARD_MS,COIN_SCREEN_MS,coinCount,coinProgress} from './mortcoin-timing';
import './learn.css';

const message=(e:unknown,fallback:string)=>e instanceof Error?e.message:fallback;
function Back({href,label}:{href:string;label:string}){return <a className="learn-icon" href={href} aria-label={label} onClick={e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();navigate(href);}}><ArrowLeft/></a>;}
function LearnHeader({player=false,children}:{player?:boolean;children?:React.ReactNode}){return <header className="learn-header"><Back href={player?'/':'/host'} label={player?'Tilbake':'Back to host'}/><div className="learn-brand"><AnimatedLogo/><strong><GraduationCap size={19}/> LEARN</strong></div><div className="learn-tools">{children}</div></header>;}
type ParentList={profiles:LearnProfile[]};
export function LearnProfiles(){
 const [profiles,setProfiles]=useState<LearnProfile[]|null>(null),[name,setName]=useState(''),[password,setPassword]=useState(''),[reset,setReset]=useState(''),[newPassword,setNewPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const pending=useRef(false),live=useRef(false);
 async function run(action:string,data:Record<string,unknown>={}){
  if(pending.current)return false;pending.current=true;setBusy(true);setError('');
  try{const value=await learnApi<ParentList>(action,data);if(live.current)setProfiles(value.profiles);return true;}
  catch(e){if(live.current)setError(message(e,'Learn is unavailable.'));return false;}
  finally{pending.current=false;if(live.current)setBusy(false);}
 }
 useEffect(()=>{live.current=true;void run('learn_admin_list');return()=>{live.current=false;};},[]);
 async function create(e:FormEvent){e.preventDefault();if(await run('learn_admin_create',{name,password})){setName('');setPassword('');}}
 async function changePassword(e:FormEvent){e.preventDefault();if(await run('learn_admin_reset',{id:reset,password:newPassword})){setReset('');setNewPassword('');}}
 return <section className="learn-profiles admin-group"><div className="learn-profile-title"><h2>Player profiles</h2><button className="room-manage" aria-label="Refresh profiles" disabled={busy} onClick={()=>void run('learn_admin_list')}><RefreshCw size={17}/></button></div>
 {error&&<p role="alert" className="learn-error">{error}</p>}
 {profiles===null?<p role="status">{busy?'Loading…':'Profiles unavailable.'}</p>:<><div className="learn-profile-list">{profiles.map(p=><div className="learn-profile-row" key={p.id}><Avatar id={p.avatar} size={62}/><div><strong>{p.name}</strong><small>{p.correct} correct · {p.unlocked}/28 avatars{p.enabled===false?' · Disabled':''}</small></div><button className="learn-icon" aria-label={'Reset password for '+p.name} disabled={busy} onClick={()=>{setReset(p.id);setNewPassword('');}}><KeyRound size={20}/></button><button className="room-manage" disabled={busy} onClick={()=>void run('learn_admin_enabled',{id:p.id,enabled:!p.enabled})}>{p.enabled?'Disable':'Enable'}</button></div>)}</div>
 {reset&&<form className="learn-form learn-reset" onSubmit={changePassword}><label>New password for {profiles.find(p=>p.id===reset)?.name}<input type="password" minLength={6} maxLength={72} autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} required/></label><div className="learn-form-actions"><button type="button" onClick={()=>{setReset('');setNewPassword('');}}>Cancel</button><button disabled={busy} className="learn-primary">Save password</button></div></form>}
 <form className="learn-form" onSubmit={create}><div className="learn-form-fields"><label>Player name<input autoComplete="off" maxLength={18} value={name} onChange={e=>setName(e.target.value)} required/></label><label>Password<input type="password" minLength={6} maxLength={72} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label></div><button className="learn-primary" disabled={busy}>Add player</button></form></>}
 </section>;
}
function useLearnVisibility(){useEffect(()=>{const update=()=>document.documentElement.toggleAttribute('data-motion-paused',document.hidden);update();document.addEventListener('visibilitychange',update);return()=>{document.removeEventListener('visibilitychange',update);document.documentElement.removeAttribute('data-motion-paused');};},[]);}
export function LearnParent(){
 useLearnVisibility();
 const [status,setStatus]=useState<'loading'|'allowed'|'locked'>('loading'),[error,setError]=useState(''),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false);
 const pending=useRef(false);
 async function check(){
  try{const s=await gameApi<{loggedIn:boolean;username?:string;capabilities?:{quizOnly?:boolean}}>();setStatus(s.loggedIn&&s.username==='Mort1'&&s.capabilities?.quizOnly===false?'allowed':'locked');}
  catch{setStatus('locked');setError('Could not check access. Try again.');}
 }
 useEffect(()=>{void check();},[]);
 async function login(e:FormEvent){e.preventDefault();if(pending.current)return;pending.current=true;setBusy(true);setError('');try{await gameApi('login',{username,password});setPassword('');await check();}catch(e){setError(message(e,'Could not sign in.'));}finally{pending.current=false;setBusy(false);}}
 return <main className="learn-app mort-app" lang="en"><div className="learn-shell"><LearnHeader><FullscreenControl/></LearnHeader>
 {status==='loading'?<p className="learn-status">Checking access…</p>:status==='locked'?<section className="learn-card learn-login"><Lock size={40}/><h1>Learn</h1><p>Reserved for Mort1</p>{error&&<p role="alert" className="learn-error">{error}</p>}<form className="learn-form" onSubmit={login}><label>Host username<input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" required/></label><label>Host password<input value={password} onChange={e=>setPassword(e.target.value)} type="password" autoComplete="current-password" required/></label><button className="learn-primary" disabled={busy}>Sign in</button></form></section>:<><section className="learn-card learn-parent-hero"><GraduationCap size={48}/><h1>Mathematics</h1><p>Norwegian · Grade 2</p><a className="learn-primary" href="/learn/play" onClick={e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();navigate('/learn/play');}}>Play <ArrowRight size={21}/></a><a className="learn-play-link" href="/learn/play" target="_blank" rel="noreferrer"><ExternalLink size={15}/> Player link: /learn/play</a></section><LearnProfiles/></>}
 </div></main>;
}
function Progress({state,onCollection,start,total}:{start:number;total:number;state:LearnState;onCollection:()=>void}){
 const p=state.profile,thresholds=p.thresholds,threshold=thresholds[p.unlocked],pct=threshold===undefined?100:Math.max(0,Math.min(100,p.correct/threshold*100));
 return <section className="learn-progress"><div className="learn-player"><span className={start?"learn-hop":""}><Avatar id={p.avatar} size={70}/></span><div><h2>{p.name}</h2><strong>{p.correct} riktige</strong><span className="learn-coins mortcoin-counter"><Mortcoin/><b>{total}</b>{!!start&&<><CoinBurst points={750} startedAt={start} compact/><CoinExplosion points={750} endsAt={start+COIN_SCREEN_MS} compact/></>}</span></div><button className="learn-icon" onClick={onCollection} disabled={!!start} aria-label="Mine figurer"><ImageIcon size={25}/><small>{p.unlocked}/28</small></button></div>
 <div className="learn-progress-info"><span>{threshold===undefined?'Alle figurer er låst opp!':'Neste figur'}</span>{threshold!==undefined&&<b>{p.correct}/{threshold}</b>}</div><div className="learn-track" role="progressbar" aria-label="Fremgang mot neste figur" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><i style={{width:pct+'%'}}/></div></section>;
}
export function LearnPlayer(){
 useLearnVisibility();
 const [token,setToken]=useState(getLearnToken),tokenRef=useRef(token),[state,setState]=useState<LearnState|null>(null),[loading,setLoading]=useState(!!token),[name,setName]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[collection,setCollection]=useState(false),[muted,setMuted]=useState(()=>{try{return localStorage.getItem('mortplash-learn-muted')==='true';}catch{return false;}}),[celebrate,setCelebrate]=useState<number|null>(null);
 const unlockButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(celebrate!==null)unlockButton.current?.focus();},[celebrate]);
 const pending=useRef(false),live=useRef(false),audio=useRef<AudioContext|null>(null),seen=useRef(new Set<string>());
 const setSession=(value:string)=>{tokenRef.current=value;setToken(value);};
 function unlockAudio(){if(muted||document.hidden)return;try{const C=window.AudioContext||(window as any).webkitAudioContext;if(!C)return;audio.current??=new C();void audio.current?.resume().catch(()=>{});}catch{}}
 const [award,setAward]=useState(0),[gain,setGain]=useState(750);
 const quiet=useRef(muted);
 quiet.current=muted;
 useEffect(()=>{
  if(!award)return;
  let frame=0,stop=()=>{},played=false,exploded=false;
  const tick=()=>{
   const elapsed=Date.now()-award;
   if(document.hidden||elapsed>=COIN_SCREEN_MS){
    setAward(0);setGain(750);
    if(!document.hidden&&state?.question.unlockedNow!=null)setCelebrate(state.question.unlockedNow);
    return;
   }
   if(elapsed>=0){
    const ctx=audio.current;
    if(!played){played=true;if(ctx&&!quiet.current)stop=playScoreReward(ctx,award,COIN_REWARD_MS,750,1,true);}
    if(quiet.current)stop();
    setGain(Math.round(750*coinProgress(Math.min(1,elapsed/COIN_REWARD_MS),coinCount(750))));
    if(!exploded&&elapsed>=COIN_SCREEN_MS-1000){
     exploded=true;if(ctx&&!quiet.current&&elapsed<COIN_SCREEN_MS-800)playCoinExplosion(ctx,1,true);
    }
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  const hide=()=>{if(document.hidden){stop();setAward(0);setGain(750);}};
  document.addEventListener('visibilitychange',hide);
  return ()=>{cancelAnimationFrame(frame);stop();document.removeEventListener('visibilitychange',hide);};
 },[award]);
 async function run(action:string,data:Record<string,unknown>={},credential=tokenRef.current){
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{
   const value=await learnApi<LearnState>(action,data,credential);
   if(!live.current)return;
   if(action==='learn_login'&&value.learnToken){setSession(value.learnToken);try{localStorage.setItem(LEARN_SESSION,value.learnToken);}catch{}setPassword('');}
   if(action==='learn_logout'){clearLearnToken();setSession('');setState(null);setCollection(false);setCelebrate(null);return;}
   const q=value.question;
   if(action==='learn_answer'&&q.id===data.questionId&&q.selected===data.choice&&!seen.current.has(q.id)){
    seen.current.add(q.id);
    if(!document.hidden){
     if(q.correct){setGain(0);setAward(Date.now()+850);}
     else if(audio.current&&!quiet.current)playShowCue(audio.current,'timeout');
    }
   }
   setState(value);
  }catch(e){
   if(!live.current)return;
   if((e as {status?:number})?.status===401&&action!=='learn_login'){clearLearnToken();setSession('');setState(null);setCollection(false);}
   setError(message(e,'Tilkoblingen ble brutt. Prøv igjen.'));
  }finally{pending.current=false;if(live.current){setBusy(false);setLoading(false);}}
 }
 useEffect(()=>{live.current=true;if(tokenRef.current)void run('learn_state');const visibility=()=>{if(document.hidden){stopShowCue(audio.current);return;}if(tokenRef.current&&!pending.current)void run('learn_state');};const online=()=>{if(tokenRef.current&&!pending.current)void run('learn_state');};document.addEventListener('visibilitychange',visibility);window.addEventListener('online',online);
 return()=>{live.current=false;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('online',online);stopShowCue(audio.current);if(audio.current){void audio.current.close().catch(()=>{});audio.current=null;}};
 },[]);
 function mute(){setMuted(v=>{const next=!v;try{localStorage.setItem('mortplash-learn-muted',String(next));}catch{}if(next){stopShowCue(audio.current);void audio.current?.close().catch(()=>{});audio.current=null;}return next;});}
 async function logout(){if(pending.current)return;pending.current=true;setBusy(true);try{await learnApi('learn_logout',{},tokenRef.current);}catch{}finally{clearLearnToken();setSession('');setState(null);setCollection(false);setCelebrate(null);setError('');pending.current=false;setBusy(false);}}
 function login(e:FormEvent){e.preventDefault();if(!name.trim()||!password)return;void run('learn_login',{name,password},'');}
 const q=state?.question,answered=q?.selected!==undefined;
 return <main className="learn-app mort-app" lang="nb"><div className="learn-shell learn-player-shell"><LearnHeader player><button className="learn-icon" aria-label={muted?'Slå på lyd':'Slå av lyd'} onClick={mute}>{muted?<VolumeX/>:<Volume2/>}</button>{state&&<button className="learn-icon" aria-label="Logg ut" disabled={busy||!!award} onClick={()=>void logout()}><LogOut/></button>}</LearnHeader>
 {error&&<div className="learn-error" role="alert">{error}{token&&<button onClick={()=>void run('learn_state')} disabled={busy}><RefreshCw size={16}/> Koble til på nytt</button>}</div>}
 {loading?<p role="status" className="learn-status">Henter fremgang…</p>:!state?<section className="learn-card learn-login"><GraduationCap size={48}/><h1>Matte og engelsk</h1><form className="learn-form" onSubmit={login}><label>Navn<input value={name} onChange={e=>setName(e.target.value)} autoComplete="username" maxLength={18} required/></label><label>Passord<input value={password} onChange={e=>setPassword(e.target.value)} type="password" autoComplete="current-password" required/></label><button className="learn-primary" disabled={busy}>Spill <ArrowRight size={20}/></button></form>{token&&<button className="learn-secondary" onClick={()=>void run('learn_state')} disabled={busy}>Fortsett</button>}</section>:<>
 <div className="learn-settings">
 <select aria-label="Fag" disabled={busy||!!award} value={state.profile.subject} onChange={e=>void run('learn_settings',{questionId:q?.id,subject:e.target.value,age:state.profile.age})}><option value="math">Matte</option><option value="english">Engelsk</option></select>
 <select aria-label="Nivå" disabled={busy||!!award} value={state.profile.age} onChange={e=>void run('learn_settings',{questionId:q?.id,age:Number(e.target.value),subject:state.profile.subject})}>{[5,6,7,8,9].map(a=><option key={a} value={a}>{a} år</option>)}</select></div>
 <Progress start={award} total={state.profile.coins-(award?750-gain:0)} state={state} onCollection={()=>setCollection(true)}/>
 {collection?<section className="learn-card learn-collection"><div className="learn-collection-title"><h2>Mine figurer</h2><button className="learn-secondary" onClick={()=>setCollection(false)}>Tilbake</button></div><div className="learn-avatar-grid">{avatarOptions.map(a=>{const locked=a.id>=state.profile.unlocked;return <button key={a.id} className={'learn-avatar-choice'+(state.profile.avatar===a.id?' chosen':'')} disabled={locked||busy} aria-label={a.nb+(locked?' – låst opp ved '+state.profile.thresholds[a.id]+' riktige':'')} onClick={()=>void run('learn_avatar',{avatar:a.id})}><Avatar id={a.id} size={68}/>{locked?<><Lock size={16}/><small>{state.profile.thresholds[a.id]}</small></>:<small>{a.nb}</small>}{state.profile.avatar===a.id&&<Check size={17}/>}</button>;})}</div></section>:q&&<section className="learn-game" aria-label="Oppgave" key={q.id}><div className="learn-question"><h1>{q.labels&&<small>Hva heter dette på engelsk?</small>}{q.prompt}</h1></div><div className={q.labels?"learn-answers words":"learn-answers"}>{q.options.map((value,i)=><button type="button" key={value} data-choice={i} disabled={busy||answered} className={answered?(value===q.answer?'correct':value===q.selected?'mistake':'dim'):''} onClick={()=>{unlockAudio();void run('learn_answer',{questionId:q.id,choice:value});}}>{q.labels?.[i]??value}{answered&&value===q.selected&&!q.correct&&<X size={30} strokeWidth={4}/>}{answered&&value===q.answer&&<Check size={23}/>}</button>)}</div>
 {answered&&<div className="learn-feedback" role="status"><strong className={q.correct?'right':''}>{q.correct?'Helt riktig!':'Ikke helt!'} {q.correct?(award&&gain===0?'':'+750'):'Riktig svar: '+(q.labels?.[(q.answer??1)-1]??q.answer)}</strong><button className="learn-primary" disabled={busy||!!award} onClick={()=>{setCelebrate(null);void run('learn_next',{questionId:q.id});}}>Neste <ArrowRight/></button></div>}{!answered&&busy&&<p className="learn-status" role="status">Lagrer…</p>}</section>}
 {celebrate!==null&&!collection&&<div className="learn-unlock-overlay" role="dialog" aria-modal="true" aria-label="Ny figur" onKeyDown={e=>{if(e.key==='Escape'){setCelebrate(null);return;}if(e.key==='Tab'){const controls=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));if(controls.length&&((e.shiftKey&&document.activeElement===controls[0])||(!e.shiftKey&&document.activeElement===controls.at(-1)))){e.preventDefault();controls[e.shiftKey?controls.length-1:0].focus();}}}}><article className="learn-unlock"><div className="learn-confetti" aria-hidden="true">{Array.from({length:16},(_,i)=><i key={i} style={{'--n':i,'--angle':i*22.5+'deg'} as React.CSSProperties}/>)}</div><h2>NY FIGUR!</h2><Avatar id={celebrate} size={154} highlighted/><strong>{avatarOptions[celebrate]?.nb}</strong><button ref={unlockButton} className="learn-primary" disabled={busy} onClick={()=>{void run('learn_avatar',{avatar:celebrate});setCelebrate(null);}}>Bruk figuren <Check/></button><button className="learn-secondary" onClick={()=>setCelebrate(null)}>Fortsett</button></article></div>}
 </>}
 </div></main>;
}

