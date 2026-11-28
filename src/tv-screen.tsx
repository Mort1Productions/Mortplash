import {navigate} from './navigation';
import {ThemeSpin} from './theme-spin';
import {ThemeBadge} from './theme-picker';
import {AnimatedLogo} from './animated-logo';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock3, Maximize, Monitor, Pause, Play, Users } from 'lucide-react';
import { gameApi } from './game-api';
import { Avatar } from './avatars';
import type { State } from './game-types';
import { MatchupBadge, RoundIntro, RoundResults, Scoreboard, WinnerCelebration } from './round-ui';
import { SoundControl, useGameSound } from './game-sound';
import { LanguageSwitch, translateError, useLocale } from './locale';
import { questionTheme, nextStage, TvTimer } from './question-scene';
import { BotLabel } from './bot-controls';
import { questionLanguageName } from './question-language';
import { PartyTvWriting, AnswerText } from './party-ui';
import {WordHub} from './word-hub';
import {StudioBackdrop} from './studio-backdrop';
import {RoundBrand} from './round-title';
import {SharedMini} from './shared-mini';
import {SpecialStage} from './special-stage';
import { RevealCountdown, useRoundPresentation } from './round-presentation';

function TvResults({ game,startedAt,locked,seconds }: { game: State; startedAt:number; locked:boolean; seconds:number }) {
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
    {slide===0 || !current ? <WinnerCelebration state={game} startedAt={startedAt}/> : <><div className="tv-winner-reminder">{t("RUNDEVINNER","ROUND WINNER")}: <strong>{game.roundWinners?.map(p=>p.nickname).join(' + ') || t('Ingen stemmer denne runden','No votes this round')}</strong></div><RoundResults state={{...game,matchups:[current]}}/></>}
    {game.room.phase==='results'&&locked&&<RevealCountdown seconds={seconds} automatic={game.room.flowMode} label={game.room.flowMode?nextStage(game,t('nb','en')==='nb'):undefined}/>}
    {count>1 && <nav className="tv-result-navigation" aria-label={t("Resultater på TV","TV result slides")}><button disabled={locked} onClick={()=>setSlide(i=>(i+count-1)%count)} aria-label={t("Forrige resultat","Previous result")}><ChevronLeft size={22}/></button><span aria-live="polite">{slide===0 ? t('Rundevinnere','Round winners') : t(`Oppgjør ${current?.index}`,`Matchup ${current?.index}`)} · {slide+1} / {count}</span><button onClick={()=>setPaused(p=>!p)} aria-label={paused ? t('Fortsett resultatvisning','Resume result rotation') : t('Pause resultatvisning','Pause result rotation')}>{paused ? <Play size={18}/> : <Pause size={18}/>}</button><button disabled={locked} onClick={()=>setSlide(i=>(i+1)%count)} aria-label={t("Neste resultat","Next result")}><ChevronRight size={22}/></button></nav>}
  </div>;
}

export default function TvScreen() {
  const {t,language}=useLocale();
  const code=new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '';
  const [token]=useState(()=>{
    const fragment=location.hash.slice(1);
    try {if(/^[a-f0-9]{64}$/.test(fragment)){ sessionStorage.setItem('mortplash-tv-'+code,fragment); return fragment; } return sessionStorage.getItem('mortplash-tv-'+code) ?? '';}
    catch {return fragment;}
  });
  const [latestGame,setGame]=useState<State|null>(null),[error,setError]=useState(''),[offline,setOffline]=useState(false),[now,setNow]=useState(Date.now());
  const presentation=useRoundPresentation(latestGame),game=presentation.state;
  const [admin,setAdmin]=useState(false);
  useEffect(()=>{let disposed=false;void gameApi<{loggedIn:boolean}>(undefined,{},'').then(s=>{if(!disposed)setAdmin(s.loggedIn);}).catch(()=>{});return()=>{disposed=true;};},[]);
  const [starting,setStarting]=useState(false);
  const inflight=useRef(false),mounted=useRef(true);
  const sound=useGameSound(game,{tv:true});
  async function refresh() {
    if(inflight.current || !token || !/^[A-Z]{4}$/.test(code))return;
    inflight.current=true;
    try {const state=await gameApi<State>('screen_state',{screenToken:token},code); if(mounted.current){setGame(state);setError('');setOffline(false);}}
    catch(e){if(mounted.current){const err=e as Error & {status?:number}; if([401,404,410].includes(err.status??0))setError(translateError(err.message,language)); else setOffline(true);}}
    finally{inflight.current=false;}
  }
  useEffect(()=>{
    mounted.current=true;
    if(location.hash)history.replaceState(null,'',location.pathname+location.search);
    void refresh(); const id=setInterval(()=>{if(!document.hidden)void refresh();},2000);
    const visible=()=>{if(!document.hidden)void refresh();}; document.addEventListener('visibilitychange',visible);
    return ()=>{mounted.current=false;clearInterval(id);document.removeEventListener('visibilitychange',visible);};
  },[code,token]);
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),500);return ()=>clearInterval(id);},[]);
  useEffect(()=>{
    if(!latestGame?.room.deadline)return;
    const ms=latestGame.room.deadline-latestGame.serverTime;
    if(ms<0)return;
    const id=setTimeout(()=>void refresh(),ms+120);return()=>clearTimeout(id);
  },[latestGame?.room.deadline]);
  async function startGame(){setStarting(true);try{await gameApi('screen_start',{screenToken:token,expectedRound:0},code);await refresh();}catch(e){setError(translateError(e instanceof Error?e.message:'Could not connect.',language));}finally{setStarting(false);}}
  const offset=useRef(0);
  useEffect(()=>{if(latestGame)offset.current=latestGame.serverTime-Date.now();},[latestGame]);
  const seconds=game?.room.deadline ? Math.max(0,Math.ceil((game.room.deadline-now-offset.current)/1000)):0;
  return <main className="mort-app tv-display" data-round={game?.room.round || 0} data-phase={game?.room.phase || 'loading'} data-question={game?.room.questionOrdinal??0} style={questionTheme(game)}>{game?.room.phase==='theme_roll'&&<ThemeSpin state={game}/>}<StudioBackdrop state={game}/><div className="ambient-gradient" aria-hidden="true"/><header className="tv-topbar"><a className="image-logo" href="/" aria-label={t("Mortplash forside","Mortplash home")}><AnimatedLogo/></a><ThemeBadge id={game?.room.theme}/><span className="tv-read-only"><Monitor size={17}/>TV</span><div className="tv-tools">{admin&&<><a className="sound-control" href={'/?room='+code+'&view=admin'} onClick={e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();navigate('/?room='+code+'&view=admin');}}>{t('Administrer spill','Admin controls')}</a><a className="sound-control" href={'/host?view=admin'} onClick={e=>{e.preventDefault();navigate('/host?view=admin');}}>{t('Dine rom','Your rooms')}</a></>}<LanguageSwitch/><SoundControl sound={sound}/><WordHub state={game}/>{document.fullscreenEnabled && <button className="sound-control" onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});else void document.documentElement.requestFullscreen().catch(()=>{});}}><Maximize size={17}/>{t("Fullskjerm","Fullscreen")}</button>}</div></header>
    {(!token || !/^[A-Z]{4}$/.test(code)) ? <section className="tv-message"><Monitor size={62}/><h1>{t("TV-visning","TV view")}</h1><p>{t("Be verten dele TV-lenken og åpne den her.","Open the TV link shared by your host.")}</p><a className="button secondary" href="/">{t("Spill på denne enheten","Play on this device")}</a></section> : error ? <section className="tv-message"><h1>{t("TV-visningen er satt på pause","TV view paused")}</h1><p role="alert">{error}</p></section> : !game ? <section className="tv-message"><span className="spinner"/><p>{t("Kobler til …","Connecting …")}</p>{offline && <p>{t("Kobler til på nytt …","Reconnecting …")}</p>}</section> : <>
      {!game.room.remixMode&&game.room.phase==='write' && (!game.room.flowMode||game.room.questionNumber===1) && <RoundIntro key={`${code}-${game.room.round}`} round={game.room.round}/>}
      {offline && <p className="notice tv-reconnecting" role="status">{t("Kobler til spillet på nytt …","Reconnecting to the game …")}</p>}
      <RoundBrand state={game}/><div className="tv-status"><strong><b>{code}</b></strong><span><Users size={20}/>{game.stats.players} {t("spillere","players")}</span><span className="tv-question-language">{t("Spørsmål","Questions")}: {questionLanguageName(game.room.questionLanguage)}</span>{game.room.round>0 && <span className="tv-round-marker">{t("RUNDE","ROUND")} {game.room.round} / {game.room.maxRounds}</span>}{['write','vote'].includes(game.room.phase) && <TvTimer seconds={seconds} phase={game.room.phase} writeSeconds={game.room.writeSeconds}/>}</div>
      <div className={'tv-content '+(['results','finished'].includes(game.room.phase) ? 'tv-results-layout' : '')}><section className="tv-main">
        {game.room.phase==='lobby' && <><div className="lobby-theme"><ThemeBadge id={game.room.theme}/></div><div className="tv-join-ticket"><strong>{code}</strong><p>{location.host}<span>{t("Skriv romkoden på mobilen","Enter the room code on your phone")}</span></p></div><div className="tv-player-list">{game.players.map(p=><div key={p.id}><Avatar id={p.avatarId} slot={p.slot} size={100}/><strong>{p.nickname}</strong>{p.isBot&&<BotLabel/>}{p.isVip&&<small className="vip-label">{t("SPILLLEDER","VIP")}</small>}</div>)}</div>{game.room.flowMode?<button className="button primary tv-start" disabled={starting||!game.canStart} onClick={()=>void startGame()}>{starting?t('Starter …','Starting …'):t('Start spillet','Start game')}</button>:<p className="intro">{game.stats.players<4 ? '' : t('Verten starter spillet på mobilen.','The host starts the game on their phone.')}</p>}</>}
        {['mini','mini_results'].includes(game.room.phase)&&<SharedMini key={code+':mini'} state={game} tv startedAt={presentation.startedAt}/>}
        {['setup','shortlist'].includes(game.room.phase)&&<SpecialStage state={game} seconds={seconds} tv/>}
        {game.room.phase==='write' && (game.room.partyMode?<PartyTvWriting state={game}/>:<>{game.room.flowMode&&<MatchupBadge state={game}/>}<h1>{t("Skriv et svar","Write an answer")}</h1><p className="intro">{game.stats.answers}/{game.stats.writers??game.stats.players} {t("har svart","answered")}</p><div className={game.room.flowMode?"tv-current-question":"tv-writing-prompts"}>{game.matchups?.map(m=><div className="prompt-card" key={m.id}><span className="eyebrow">{t("OPPGJØR","MATCHUP")} {m.index} · {m.size} {t("SPILLERE","PLAYERS")}</span><h2>{m.prompt}</h2></div>)}</div></>)}
        {game.room.phase==='vote' && <><MatchupBadge state={game}/><h1>{t("Stem på mobilen","Vote on your phone")}</h1><div className="prompt-card"><span className="eyebrow">{t("SPØRSMÅL","QUESTION")}</span><h2>{game.room.prompt}</h2></div><div className="tv-answers" data-count={game.answers.length} data-long={game.answers.some(a=>a.text.length>100) || undefined}>{game.answers.map((a,i)=><div className="answer-option" key={a.id}><span className="answer-letter">{String.fromCharCode(65+i)}</span><span><AnswerText answer={a}/></span></div>)}</div><p className="quiet-note">{game.stats.votes} / {game.stats.eligibleVoters ?? game.stats.players} {t("har stemt","have voted")}</p></>}
        {['results','finished'].includes(game.room.phase) && <><TvResults game={game} startedAt={presentation.startedAt} locked={presentation.locked} seconds={presentation.seconds}/></>}
      </section>{game.room.phase!=='lobby' && <aside className="tv-leaderboard"><Scoreboard state={game} startedAt={presentation.startedAt}/><p className="quiet-note">{t(`Én stemme gir ${game.room.votePoints??100} poeng.`,`Each vote earns ${game.room.votePoints??100} points.`)}</p></aside>}</div>
    </>}
  </main>;
}
