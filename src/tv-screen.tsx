import {FullscreenControl} from './fullscreen';
import {CreditsScreen,CreditsOption,CreditsLink,useCreditsPresentation} from './credits';
import {LobbyRoom} from './lobby-room';
import {HostPlayButton,readHostPlayer,saveHostPlayer,forgetHostPlayer,checkHostPlayerStorage} from './host-play';
import {GetReady,useAnticipation,openingTime} from './anticipation';
import {KidsOption} from './kids-options';
import {DisplayOptions} from './display-options';
import {hostPath,watchMediaChange} from './browser-compat';
import {isRewardScene,splitRewardPresentation} from './mortcoin-timing';
import {GameModePicker,QuizStage,QuizModifiers,QUIZ_MODIFIERS,QuizGameplayHeader,QuizRoomDetails,usesQuizGameplayHeader} from './quiz';
import {useRoomSync} from './use-room-sync';
import {useResultViewport} from './result-viewport';
import {useScreenScrollReset} from './round-viewport';
import {createPortal} from 'react-dom';
import {AdminPanel} from './admin-panel';
import {navigate} from './navigation';
import {GameStart} from './game-start';
import {ThemeBadge,themeName} from './theme-picker';
import {AnimatedLogo} from './animated-logo';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock3, Monitor, Pause, Play, Settings, Shield, Users } from 'lucide-react';
import { gameApi } from './game-api';
import type { State } from './game-types';
import { Highscores, MatchupBadge, RoundResults, Scoreboard, WinnerCelebration, MobileClassicResults } from './round-ui';
import { SoundControl, useGameSound } from './game-sound';
import { translateError, useLocale } from './locale';
import { questionTheme, nextStage, TvTimer } from './question-scene';
import { QuestionLanguagePicker,questionLanguageName } from './question-language';
import { PartyTvWriting, AnswerText } from './party-ui';
import {StudioBackdrop} from './studio-backdrop';
import {RoundBrand,RoundLabel} from './round-title';
import {SharedMini} from './shared-mini';
import {SpecialStage} from './special-stage';
import { RevealCountdown, useRoundPresentation } from './round-presentation';

function TvResults({ game,startedAt,endsAt,locked,seconds }: { game: State; startedAt:number; endsAt:number; locked:boolean; seconds:number }) {
  const {t}=useLocale();
  const [slide,setSlide]=useState(0),[paused,setPaused]=useState(false);
  const groups=game.room.phase==='results'&&!game.room.flowMode ? game.matchups ?? [] : [];
  const count=groups.length+1;
  useEffect(()=>setSlide(0),[game.room.code,game.room.round,game.room.phase]);
  useEffect(()=>{
    if(count<2 || paused || locked || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const id=setInterval(()=>{if(!document.hidden)setSlide(i=>(i+1)%count);},8000);
    return ()=>clearInterval(id);
  },[count,paused,locked,game.room.round]);
  const current=groups[slide-1];
  return <div className="tv-results-carousel">
    {slide===0 || !current ? <WinnerCelebration state={game} startedAt={startedAt} endsAt={endsAt}/> : <><div className="tv-winner-reminder">{t("RUNDEVINNER","ROUND WINNER")}: <strong>{game.roundWinners?.map(p=>p.nickname).join(' + ') || t('Ingen stemmer denne runden','No votes this round')}</strong></div><RoundResults state={{...game,matchups:[current]}}/></>}
    {game.room.phase==='results'&&locked&&<RevealCountdown seconds={seconds} automatic={game.room.flowMode} label={game.room.flowMode?nextStage(game,t('nb','en')==='nb'):undefined}/>}
    {count>1 && <nav className="tv-result-navigation" aria-label={t("Resultater på TV","TV result slides")}><button disabled={locked} onClick={()=>setSlide(i=>(i+count-1)%count)} aria-label={t("Forrige resultat","Previous result")}><ChevronLeft size={22}/></button><span aria-live="polite">{slide===0 ? t('Rundevinnere','Round winners') : t(`Oppgjør ${current?.index}`,`Matchup ${current?.index}`)} · {slide+1} / {count}</span><button onClick={()=>setPaused(p=>!p)} aria-label={paused ? t('Fortsett resultatvisning','Resume result rotation') : t('Pause resultatvisning','Pause result rotation')}>{paused ? <Play size={18}/> : <Pause size={18}/>}</button><button disabled={locked} onClick={()=>setSlide(i=>(i+1)%count)} aria-label={t("Neste resultat","Next result")}><ChevronRight size={22}/></button></nav>}
  </div>;
}

export default function TvScreen() {
  const {t,language}=useLocale();
  const [motionPaused,setMotionPaused]=useState(()=>document.hidden);
  useEffect(()=>{const update=()=>setMotionPaused(document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
  const code=new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '';
  const [token,setToken]=useState(()=>{
    const fragment=location.hash.slice(1);
    try {if(/^[a-f0-9]{64}$/.test(fragment)){ sessionStorage.setItem('mortplash-tv-'+code,fragment); return fragment; } return sessionStorage.getItem('mortplash-tv-'+code) ?? '';}
    catch {return fragment;}
  });
  const [latestGame,setGame]=useState<State|null>(null),[error,setError]=useState(''),[offline,setOffline]=useState(false),[now,setNow]=useState(Date.now());
  const presentation=useRoundPresentation(latestGame),game=presentation.state;
  const [compact,setCompact]=useState(()=>matchMedia('(max-width: 700px)').matches);
  useEffect(()=>{const mq=matchMedia('(max-width: 700px)'),update=()=>setCompact(mq.matches);return watchMediaChange(mq,update);},[]);
  const [lobbyError,setLobbyError]=useState('');
  const [hostName,setHostName]=useState(''),[hostAnswerBusy,setHostAnswerBusy]=useState(false),[hostInputError,setHostInputError]=useState('');
  const hostPlayer=useRef(''),hostAction=useRef(false),ownerName=useRef('');
  const [quizOnly,setQuizOnly]=useState(true);
  const [owner,setOwner]=useState(false),[admin,setAdmin]=useState(false),[sessionReady,setSessionReady]=useState(false),[controls,setControls]=useState(new URLSearchParams(location.search).get('controls')==='1');
  const splitReward=splitRewardPresentation(game?.room.phase,game?.room.gameMode,game?.room.flowMode,compact);
  const rewardVisible=!splitReward||isRewardScene(presentation.seconds);
  const tvScreenKey=[code,game?.room.phase,game?.room.round,game?.room.resultKind,game?.room.questionNumber,game?.room.questionOrdinal,game?.matchup?.id,game?.mini?.start,splitReward?(rewardVisible?'reward':'answer'):''].join(':');
  useResultViewport(game?.room.phase==='results'&&!controls&&!compact&&game.room.gameMode!=='quiz');
  useScreenScrollReset(!!game&&!controls,tvScreenKey,'.tv-display');
  const adminDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(controls)adminDialog.current?.showModal();},[controls,admin]);
  useEffect(()=>{let disposed=false;void gameApi<{loggedIn:boolean;username?:string;rooms?:{code:string}[];capabilities?:{wordBank?:boolean;quizOnly?:boolean}}>(undefined,{},'').then(s=>{if(!disposed){const owns=s.loggedIn&&!!s.rooms?.some(r=>r.code===code);setAdmin(s.loggedIn);setOwner(owns);setHostName(owns?s.username??'':'');ownerName.current=owns?s.username??'':'';hostPlayer.current=ownerName.current?readHostPlayer(code,ownerName.current):'';setQuizOnly(s.capabilities?.quizOnly!==false);}}).catch(()=>{}).finally(()=>{if(!disposed)setSessionReady(true);});return()=>{disposed=true;};},[]);
  useEffect(()=>{if(!admin||token||!/^[A-Z]{4}$/.test(code))return;let disposed=false;void gameApi<{screenToken:string}>('screen_link',{},code).then(data=>{if(disposed)return;if(!/^[a-f0-9]{64}$/.test(data.screenToken))throw new Error('Invalid host display token');sessionStorage.setItem('mortplash-tv-'+code,data.screenToken);setToken(data.screenToken);}).catch(e=>{if(!disposed)setError(translateError(e.message,language));});return()=>{disposed=true;};},[admin,token,code]);
  useEffect(()=>{if(sessionReady&&!admin&&!token)navigate(hostPath(),true);},[sessionReady,admin,token]);
  const [starting,setStarting]=useState(false),[stopping,setStopping]=useState(false);
  async function stopGame(){if(stopping||!confirm(t('Avslutte spillet og vise poengene?','End the game and show the scores?')))return;setStopping(true);try{await gameApi('finish',{},code);await refresh();}catch(e){setError(translateError(e instanceof Error?e.message:'Could not connect.',language));}finally{setStopping(false);}}
  const inflight=useRef<Promise<false|void>|null>(null),mounted=useRef(true),offset=useRef(0);
  const credits=useCreditsPresentation(game,{automatic:true,suspended:controls||!!error||!sessionReady});
  const finishAction=useRef<HTMLAnchorElement>(null),previousCredits=useRef(credits.stage);
  useEffect(()=>{const before=previousCredits.current;previousCredits.current=credits.stage;if(credits.stage==='done'&&(before==='rolling'||before==='waiting'))finishAction.current?.focus();},[credits.stage]);
  const sound=useGameSound(game,{tv:true,compact,rewardVisible,startedAt:presentation.startedAt,endsAt:presentation.endsAt,creditsMode:credits.music,creditsSerial:credits.serial});
  async function refresh(afterMutation=false) {
    if(!token || !/^[A-Z]{4}$/.test(code))return;
    if(inflight.current){if(!afterMutation)return;await inflight.current;if(inflight.current)return inflight.current;}
    const task=(async():Promise<false|void>=>{try {
      let state:State|undefined;
      const participant=hostPlayer.current,username=ownerName.current;
      // One existing subscription and one state read per refresh. Only the
      // signed-in owner who explicitly joined receives their player snapshot.
      if(participant&&username){
        try{
          const personal=await gameApi<State>('state',{},code,{playerToken:participant});
          if(personal.isHost&&personal.me&&personal.room.gameMode==='quiz')state=personal;
          else if(!personal.isHost){ownerName.current='';hostPlayer.current='';setOwner(false);setAdmin(false);}
          else{hostPlayer.current='';if(!personal.me)forgetHostPlayer(code,username,participant);}
        }catch(e){
          if((e as {status?:number}).status!==401)throw e;
          ownerName.current='';hostPlayer.current='';setOwner(false);setAdmin(false);
        }
      }
      if(!state)state=await gameApi<State>('screen_state',{screenToken:token},code);
      if(mounted.current){offset.current=state.serverTime-Date.now();setGame(state);setError('');setOffline(false);}
    }catch(e){if(mounted.current){const err=e as Error & {status?:number}; if([401,404,410].includes(err.status??0))setError(translateError(err.message,language)); else setOffline(true);}return false;}
    })();
    inflight.current=task;try{return await task;}finally{if(inflight.current===task)inflight.current=null;}
  }
  useEffect(()=>{
    mounted.current=true;
    if(location.hash)history.replaceState(null,'',location.pathname+location.search);
    return ()=>{mounted.current=false;};
  },[code,token]);
  useRoomSync({code,enabled:sessionReady&&!!token&&/^[A-Z]{4}$/.test(code),refresh,phase:latestGame?.room.phase,syncDriver:latestGame?.syncDriver,nextBotAt:latestGame?.nextBotAt,serverTime:latestGame?.serverTime});
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),500);return ()=>clearInterval(id);},[]);
  useEffect(()=>{
    if(!latestGame)return;
    const due=(latestGame.room.phase==='results'?latestGame.room.resultsRevealUntil:null)||latestGame.room.deadline;
    if(!due)return;
    const ms=due-latestGame.serverTime;
    if(ms<0)return;
    const id=setTimeout(()=>void refresh(),ms+120);return()=>clearTimeout(id);
  },[latestGame?.room.phase,latestGame?.room.deadline,latestGame?.room.resultsRevealUntil]);
  async function startGame(){setStarting(true);try{await gameApi('screen_start',{screenToken:token,expectedRound:0},code);await refresh();}catch(e){setError(translateError(e instanceof Error?e.message:'Could not connect.',language));}finally{setStarting(false);}}
  async function changeBots(count:number){if(starting||!owner||latestGame?.room.phase!=='lobby')return;setStarting(true);setLobbyError('');try{await gameApi('bots',{count},code);await refresh(true);}catch(e){setLobbyError(translateError(e instanceof Error?e.message:'Could not change Mortbots.',language));}finally{setStarting(false);}}
  const hostPlaying=!!(owner&&hostPlayer.current&&game?.isHost&&game.me&&game.room.gameMode==='quiz');
  const hostPlayAvailable=owner&&!!hostName&&game?.room.gameMode==='quiz'&&game.room.phase==='lobby';
  async function joinHostPlayer(nickname:string,avatarId:number){
    if(!owner||!ownerName.current||latestGame?.room.gameMode!=='quiz'||latestGame.room.phase!=='lobby'||hostAction.current)throw new Error('Host & Play is available in the Quiz lobby.');
    const username=ownerName.current;
    hostAction.current=true;setStarting(true);setLobbyError('');
    try{
      let existing=hostPlayer.current||readHostPlayer(code,username);
      if(existing){
        // Recover a previously joined seat instead of creating duplicates.
        const state=await gameApi<State>('state',{},code,{playerToken:existing});
        if(!state.isHost)throw new Error('Please log in as host first.');
        if(state.me){if(state.room.phase!=='lobby'||state.room.gameMode!=='quiz')throw new Error('The game has already started.');hostPlayer.current=existing;await gameApi('avatar',{avatarId},code,{playerToken:existing});}
        else{forgetHostPlayer(code,username,existing);hostPlayer.current='';existing='';}
      }
      if(!existing){
        checkHostPlayerStorage(code,username);
        // A fresh join uses no /play token, so it cannot accidentally change
        // the avatar or identity of an unrelated player using this browser.
        const result=await gameApi<{token?:string}>('join',{nickname,avatarId},code,{playerToken:''});
        if(!result.token||!/^[a-f0-9]{64}$/.test(result.token))throw new Error('Could not establish your player session.');
        hostPlayer.current=result.token;
        try{saveHostPlayer(code,username,result.token);}catch{setLobbyError('Joined, but this browser could not save your player session for reconnecting.');}
      }
      await refresh(true);
    }catch(e){throw new Error(translateError(e instanceof Error?e.message:'Could not join the quiz.',language));}
    finally{hostAction.current=false;setStarting(false);}
  }
  useEffect(()=>setHostInputError(''),[game?.room.phase,game?.room.questionOrdinal]);
  async function submitHostQuiz(action:'quiz_answer'|'quiz_wager',ordinal:number,answer:Record<string,unknown>){
    const state=latestGame,participant=hostPlayer.current,serverNow=Date.now()+offset.current;
    if(!owner||!participant||!state?.isHost||!state.me||state.room.gameMode!=='quiz'||state.quiz?.ordinal!==ordinal||hostAction.current||offline||
      state.room.phase!==(action==='quiz_answer'?'write':'setup')||serverNow<openingTime(state)||!state.room.deadline||serverNow>=state.room.deadline)return;
    hostAction.current=true;setHostAnswerBusy(true);setHostInputError('');
    try{await gameApi(action,{ordinal,...answer},code,{playerToken:participant});}
    catch(e){setHostInputError(translateError(e instanceof Error?e.message:'Could not submit your answer.',language));}
    finally{await refresh(true);hostAction.current=false;setHostAnswerBusy(false);}
  }
  const anticipation=useAnticipation(game,offset.current);
  const seconds=game?.room.deadline ? Math.max(0,Math.ceil((game.room.deadline-Math.max(now+offset.current,openingTime(game)))/1000)):0;
  const quizHeader=usesQuizGameplayHeader(game);
  const headerLogo=<a className="image-logo" href="/" aria-label={t('Hovedmeny','Main menu')}><AnimatedLogo/></a>;
  const hostMenu=<div className="tv-menu-group">{admin&&game?.room.phase==='lobby'&&<button className="compact-admin" aria-label="Admin controls" onClick={()=>{document.querySelector(".host-menu[open]")?.removeAttribute("open");setControls(true);}}><Shield size={18}/><span>Admin</span></button>}<details className="host-menu"><summary aria-label={t('Host-meny','Host menu')}>{game?.room.phase==='lobby'?<><Settings size={18}/><span>Options</span></>:"•••"}</summary><div className="tv-tools">{quizHeader&&game&&<QuizRoomDetails state={game}/>}{owner&&latestGame&&!["lobby","finished"].includes(latestGame.room.phase)&&<button className="sound-control" disabled={stopping} onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");void stopGame();}}>End game</button>}{admin&&<>{game?.room.phase!=='lobby'&&<button className="sound-control" onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');setControls(true);}}>{t('Administrasjon','Admin controls')}</button>}<a className="sound-control" href={hostPath()+"?view=admin&tab=rooms"} onClick={e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();navigate(hostPath()+'?view=admin&tab=rooms');}}>{t('Dine rom','Your rooms')}</a></>}<div className="device-settings" aria-label="Device options"><SoundControl sound={sound}/><DisplayOptions/><CreditsOption/></div><FullscreenControl/></div></details></div>;
  return <main className="mort-app tv-display" data-motion-paused={motionPaused||undefined} data-lobby-owner={owner&&game?.room.phase==='lobby'||undefined} data-quiz-header={quizHeader||undefined} data-reward-scene={splitReward&&rewardVisible||undefined} data-game-mode={game?.room.gameMode??'classic'} data-round={game?.room.round || 0} data-phase={game?.room.phase || 'loading'} data-result-kind={game?.room.resultKind} data-question={game?.room.questionOrdinal??0} style={questionTheme(game)}>{game?.room.phase==='theme_roll'&&game.room.gameMode!=='quiz'&&<GameStart state={game}/>}<StudioBackdrop state={game} lights/><div className="ambient-gradient" aria-hidden="true"/>{quizHeader&&game?<QuizGameplayHeader state={game} seconds={seconds} anticipation={anticipation} logo={headerLogo} menu={hostMenu}/>:<header className="tv-topbar">{headerLogo}{game&&game.room.phase!=='lobby'&&themeName(game.room.theme)&&<div className="host-theme-context"><small>{t('Tema','Theme')}</small>{themeName(game.room.theme)}</div>}{hostMenu}</header>}{admin&&controls&&createPortal(<dialog ref={adminDialog} className="word-dialog host-admin-dialog" aria-labelledby="admin-title" onClose={()=>setControls(false)}><AdminPanel onClose={()=>adminDialog.current?.close()} onRoomChanged={()=>void refresh()}/></dialog>,document.body)}
    {error ? <section className="tv-message"><h1>{t("Host-visningen er satt på pause","Host view paused")}</h1><p role="alert">{error}</p><a className="button secondary" href={hostPath()}>{t("Tilbake til rommene","Back to rooms")}</a></section> : (!sessionReady||!token) ? <section className="tv-message"><span className="spinner"/><h1>{t("Åpner host-skjermen","Opening host screen")}</h1></section> : !game ? <section className="tv-message"><span className="spinner"/><p>{t("Kobler til …","Connecting …")}</p>{offline && <p>{t("Kobler til på nytt …","Reconnecting …")}</p>}</section> : <>
      {game.room.gameMode!=='quiz'&&<RoundBrand state={game} presentationOnly/>}
      {offline && <p className="notice tv-reconnecting" role="status">{t("Kobler til spillet på nytt …","Reconnecting to the game …")}</p>}
      {game.room.phase==='lobby'&&game.room.gameMode!=='quiz'&&<RoundBrand state={game}/>}{!quizHeader&&game.room.phase!=='lobby'&&<div className="tv-status"><strong><b>{code}</b></strong><span><Users size={20}/>{game.stats.players} {t("spillere","players")}</span>{!(owner&&game.room.phase==='lobby')&&<span className="tv-question-language">{t("Spørsmål","Questions")}: {questionLanguageName(game.room.questionLanguage)}</span>}{game.room.round>0 && <span className="tv-round-marker">{t("RUNDE","ROUND")} {game.room.round} / {game.room.maxRounds}</span>}{game.room.gameMode!=='quiz'&&['write','vote','setup','shortlist'].includes(game.room.phase)&&<span className="tv-format"><RoundLabel kind={game.room.roundKind??(game.room.finalRound?'finale':'duel')} nb={false}/></span>}{game.room.gameMode!=='quiz'&&['write','vote'].includes(game.room.phase) && (anticipation>0?<GetReady remaining={anticipation} compact/>:<TvTimer seconds={seconds} phase={game.room.phase} writeSeconds={game.room.writeSeconds}/>)}</div>}
      <div className={'tv-content host-focus '+(game.room.gameMode!=='quiz'&&['results','finished'].includes(game.room.phase) ? 'tv-results-layout' : '')}><section className="tv-main">
        {game.room.gameMode==='quiz'&&game.room.phase!=='lobby'?<><QuizStage key={tvScreenKey} state={game} anticipation={anticipation} tv compact={compact} headerContext={quizHeader} hostPlaying={hostPlaying} busy={hostPlaying&&(hostAnswerBusy||offline)} submit={hostPlaying?(ordinal,answer)=>submitHostQuiz('quiz_answer',ordinal,answer):undefined} wagerSubmit={hostPlaying?(ordinal,wager)=>submitHostQuiz('quiz_wager',ordinal,{wager}):undefined} seconds={game.room.phase==='results'?presentation.seconds:seconds} startedAt={presentation.startedAt} endsAt={presentation.endsAt}/>{hostInputError&&hostPlaying&&<p className="quiz-host-notice" role="alert">{hostInputError}</p>}</>:<>
        {game.room.phase==='lobby' && <><LobbyRoom state={game} tv disabled={starting} onBots={owner?count=>void changeBots(count):undefined} showLanguage={!owner}/><div className="lobby-theme">{game.room.gameMode==='quiz'?<h1>MORTPLASH QUIZ</h1>:<ThemeBadge id={game.room.theme}/>}</div>{owner&&<GameModePicker value={game.room.gameMode??'classic'} disabled={starting||hostPlaying} quizOnly={quizOnly} learnAllowed={owner&&!quizOnly} onChange={async mode=>{setStarting(true);try{await gameApi('set_game',{gameMode:mode,quizMods:[...QUIZ_MODIFIERS]},code);await refresh();}catch(e){setError(e instanceof Error?e.message:'Could not change game.');}finally{setStarting(false);}}}/>} {owner&&<div className="lobby-option-row"><QuestionLanguagePicker name="tv-question-language" value={game.room.questionLanguage??'en'} disabled={starting} onChange={async questionLanguage=>{setStarting(true);setLobbyError('');try{await gameApi('language',{questionLanguage},code);await refresh();}catch(e){setLobbyError(e instanceof Error?e.message:'Could not change question language.');}finally{setStarting(false);}}}/>{typeof game.room.kidsMode==='boolean'&&<KidsOption enabled={game.room.kidsMode} disabled={starting} onChange={async enabled=>{setStarting(true);setLobbyError('');try{await gameApi('set_kids',{enabled},code);await refresh();}catch(e){setLobbyError(e instanceof Error?e.message:'Could not change Family Friendly setting.');}finally{setStarting(false);}}}/>}</div>}{lobbyError&&<p role="alert">{lobbyError}</p>}{!owner&&game.room.kidsMode&&<span className="kids-status">Family Friendly</span>}{owner&&game.room.gameMode==='quiz'&&<QuizModifiers value={game.room.quizMods??[]} disabled={starting} onChange={async modifiers=>{setStarting(true);try{await gameApi('quiz_modifiers',{modifiers},code);await refresh();}catch(e){setError(e instanceof Error?e.message:'Could not change modifiers.');}finally{setStarting(false);}}}/>}{game.room.flowMode?(hostPlayAvailable?<div className="host-play-launch"><button className="button primary tv-start" disabled={starting||!game.canStart||!!hostPlayer.current&&!hostPlaying} onClick={()=>void startGame()}>{starting?'Please wait…':'Start game'}</button><HostPlayButton username={hostName} me={hostPlaying?game.me:null} disabled={starting||offline||!hostPlaying&&game.stats.players>=12||!hostPlaying&&!!hostPlayer.current} onJoin={joinHostPlayer}/></div>:<button className="button primary tv-start" disabled={starting||!game.canStart} onClick={()=>void startGame()}>{starting?t('Starter …','Starting …'):t('Start spillet','Start game')}</button>):<p className="intro">{game.stats.players<4 ? '' : t('Verten starter spillet på mobilen.','The host starts the game on their phone.')}</p>}</>}
        {['mini','mini_results'].includes(game.room.phase)&&<SharedMini key={code+':mini'} state={game} tv startedAt={presentation.startedAt} endsAt={presentation.endsAt}/>}
        {['setup','shortlist'].includes(game.room.phase)&&<SpecialStage state={game} seconds={seconds} tv/>}
        {game.room.phase==='write' && (game.room.partyMode?<PartyTvWriting state={game}/>:<>{game.room.flowMode&&<MatchupBadge state={game}/>}<h1>{t("Skriv et svar","Write an answer")}</h1><p className="intro">{game.stats.answers}/{game.stats.writers??game.stats.players} {t("har svart","answered")}</p><div className={game.room.flowMode?"tv-current-question":"tv-writing-prompts"}>{game.matchups?.map(m=><div className="prompt-card" key={m.id}><span className="eyebrow">{t("OPPGJØR","MATCHUP")} {m.index} · {m.size} {t("SPILLERE","PLAYERS")}</span><h2>{m.prompt}</h2></div>)}</div></>)}
        {game.room.phase==='vote' && <><MatchupBadge state={game}/><h1>{t("Stem på mobilen","Vote on your phone")}</h1><div className="prompt-card"><span className="eyebrow">{t("SPØRSMÅL","QUESTION")}</span><h2>{game.room.prompt}</h2></div><div className="tv-answers" data-count={game.answers.length} data-long={game.answers.some(a=>a.text.length>100) || undefined}>{game.answers.map((a,i)=><div className="answer-option" key={a.id}><span className="answer-letter">{String.fromCharCode(65+i)}</span><span><AnswerText answer={a}/></span></div>)}</div><p className="quiet-note">{game.stats.votes} / {game.stats.eligibleVoters ?? game.stats.players} {t("har stemt","have voted")}</p></>}
        {compact&&game.room.phase==='results'&&game.room.flowMode?<MobileClassicResults state={game} seconds={presentation.seconds} startedAt={presentation.startedAt} endsAt={presentation.endsAt}/>:['results','finished'].includes(game.room.phase) && <><TvResults game={game} startedAt={presentation.startedAt} endsAt={presentation.endsAt} locked={presentation.locked} seconds={presentation.seconds}/></>}
      </>}</section>{game.room.gameMode!=='quiz'&&(game.room.phase==='finished'||(game.room.phase==='results'&&!compact&&game.room.resultKind!=='question')) && <aside className="tv-leaderboard"><Scoreboard state={game} startedAt={presentation.startedAt} endsAt={presentation.endsAt}/><Highscores state={game}/></aside>}</div>
      {game.room.phase==='finished'&&<nav className="tv-finish-actions" aria-label="Game complete">
        {credits.stage==='waiting'&&<button className="mort-credits-skip credits-hold-skip" type="button" onClick={credits.skip}>Skip credits <ChevronRight size={18}/></button>}
        {credits.stage!=='waiting'&&<CreditsLink show={credits.eligible&&credits.enabled&&!credits.rolling} onClick={credits.open}/>}
        {owner?<a ref={finishAction} className="button primary" href={hostPath()+'?create=1&mode='+(game.room.gameMode??'classic')} onClick={e=>{e.preventDefault();credits.skip();navigate(hostPath()+'?create=1&mode='+(game.room.gameMode??'classic'));}}>Play again <Play size={18}/></a>:<a className="button secondary" href={hostPath()}>Back to rooms</a>}
      </nav>}
    </>}
    {credits.rolling&&<CreditsScreen key={code+':'+credits.serial} seed={code+':'+game?.room.gameMode+':'+credits.serial} onSkip={credits.skip} onVisible={credits.onVisible} paused={credits.paused}/>}
  </main>;
}
