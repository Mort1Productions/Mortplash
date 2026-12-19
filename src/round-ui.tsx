import {playerColour} from './player-colours';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import { Trophy, Users } from 'lucide-react';
import { Avatar } from './avatars';
import { useLocale } from './locale';
import { BotLabel, PremiumLabel } from './bot-controls';
import type { Answer, State } from './game-types';
import { AnswerText } from './party-ui';
import {RoundTitle} from './round-title';
import { CountUp } from './round-presentation';
import {COIN_REWARD_MS,rewardStart,coinCount,isRewardScene} from './mortcoin-timing';
import {Mortcoin,CoinBurst,CoinExplosion,CoinRain} from './mortcoins';

export function RoundIntro({ round }: { round: number }) {
  const {t}=useLocale();return <div className="round-intro" key={round} aria-hidden="true"><strong>{t("RUNDE","ROUND")} {round}</strong></div>;
}

export function MatchupBadge({ state }: { state: State }) {
  const {t}=useLocale();const m=state.matchup;
  if (!m) return null;
  if(state.room.remixMode)return <div className="matchup-badge"><b>{t('Spørsmål','Question')} {m.index} / {m.count}</b></div>;
  return <div className="matchup-badge"><span><Users size={15}/>{m.size===3 ? t('TREERKAMP','THREE-WAY') : t('DUELL','HEAD-TO-HEAD')}</span><b>{state.room.flowMode?t('Spørsmål','Question'):t('Oppgjør','Matchup')} {m.index} / {m.count}</b></div>;
}

export function getWinners(state: State) {
  if (state.room.phase==='finished') {
    const max=Math.max(0,...state.players.map(p=>p.score));
    return max>0 ? state.players.filter(p=>p.score===max) : [];
  }
  if (state.roundWinners) return state.roundWinners;
  const max=Math.max(0,...state.answers.map(a=>(a.votes ?? 0)*100));
  return max>0 ? state.answers.filter(a=>(a.votes ?? 0)*100===max).flatMap(a=>{
    const player=state.players.find(p=>p.nickname===a.nickname);
    return player ? [{...player,score:max}] : [];
  }) : [];
}

export function WinnerCelebration({ state, startedAt, endsAt, revealOnly=false }: { state: State; startedAt?: number; endsAt?:number; revealOnly?:boolean }) {
  const {t}=useLocale();const winners=getWinners(state), final=state.room.phase==='finished',question=state.room.resultKind==='question';
  if (!winners.length) return <div className="no-winner"><Trophy size={28}/><h2>{final ? t('Spillet er ferdig','Game finished') : t('Ingen stemmer denne runden','No votes this round')}</h2></div>;
  return <section className="winner-celebration" key={`${state.room.code}-${state.room.round}-${final}-${state.room.resultKind}-${state.room.questionNumber}`} aria-label={final ? t('Spillets vinnere','Game winners') : t('Rundevinnere','Round winners')}>
    {final&&<CoinRain count={140} duration={8000}/>}<div className="confetti" aria-hidden="true">{Array.from({length:40},(_,i)=><i key={i} style={{'--x':`${(i*37)%100}%`,'--delay':`${(i%8)*.09}s`,'--turn':`${i*47}deg`,'--drift':`${(i%2 ? 1 : -1)*(30+i%5*15)}px`,'--piece-color':['#ff823d','#fff0c7','#a9e0ab','#ffce55','#ddadff'][i%5]} as React.CSSProperties}/>)}</div>
    {state.room.remixMode&&<RoundTitle kind={final?'champion':winners.length>1?'tie':'winner'} nb={false}/>}
    {!state.room.remixMode&&<div className="winner-stamp"><Trophy size={19}/>{final ? winners.length>1 ? t('DELTE VINNERE','JOINT CHAMPIONS') : t('SPILLETS VINNER','GAME WINNER') : question ? t(`VINNER AV SPØRSMÅL ${state.room.questionNumber}`,`QUESTION ${state.room.questionNumber} WINNER`) : winners.length>1 ? t('DELTE RUNDEVINNERE','JOINT ROUND WINNERS') : t(`VINNER AV RUNDE ${state.room.round}`,`ROUND ${state.room.round} WINNER`)}</div>}
    {final && <div className="winner-avatars">{winners.map(p=><div key={p.id} data-player-colour={p.slot} style={playerColour(p.slot)}><span className="winner-crown" aria-hidden="true">★</span><Avatar premium={p.isPremium} id={p.avatarId} slot={p.slot} size={116}/>{winners.length>1&&<strong>{p.nickname}</strong>}{p.isBot&&<BotLabel/>}{p.isPremium&&<PremiumLabel/>}</div>)}</div>}
    <h2>{winners.length===1 ? t(`${winners[0].nickname} vinner!`,`${winners[0].nickname} wins!`) : t('Delt seier!','A shared victory!')}</h2>
    {question&&<p className="result-question">{state.room.prompt}</p>}{!final && <div className="winning-answers" data-count={winners.length}>{winners.map(p=>{
      const answer=state.answers.filter(a=>a.playerId===p.id || a.partnerId===p.id || (!a.playerId && a.nickname===p.nickname)).sort((a,b)=>(b.votes??0)-(a.votes??0))[0];
      const matchup=state.matchups?.find(m=>m.id===answer?.matchupId);
      return <figure className="winning-answer" key={p.id} data-player-colour={p.slot} style={playerColour(p.slot)}><figcaption><Avatar premium={p.isPremium} id={p.avatarId} slot={p.slot} size={45} rewardAt={!revealOnly&&p.score>0?startedAt:undefined} rewardSteps={coinCount(winners[0].score)}/><strong>{p.nickname}{answer?.partnerName?' + '+answer.partnerName:''}</strong>{p.isBot&&<BotLabel/>}{p.isPremium&&<PremiumLabel/>}</figcaption><blockquote>{answer?<AnswerText answer={answer}/>:state.room.roundKind==='comeback'?t('COMEBACK-BONUS!','COMEBACK BONUS!'):'—'}</blockquote>{answer?.secret&&<p className="revealed-secret">{t('Hemmelige ord: ','Secret word: ')}<b>{answer.secret}</b></p>}{matchup&&!state.room.flowMode && <p className="winning-question">{matchup.prompt}</p>}</figure>;
    })}</div>}
    {!revealOnly&&<><div className="winner-points"><div className="mortcoin-counter"><Mortcoin/>{final ? '' : '+'}<CountUp to={winners[0].score} startedAt={final ? undefined : startedAt}/><CoinBurst key={`${state.room.code}:${state.room.round}:${state.room.resultKind}:${state.room.questionNumber}:${final}`} points={winners[0].score} startedAt={final?undefined:startedAt} final={final}/>{!final&&<CoinExplosion points={winners[0].score} endsAt={endsAt}/>}</div></div>{question&&!final&&<div className="question-coin-awards">{state.players.filter(p=>!winners.some(w=>w.id===p.id)).map(p=>{const earned=p.resultGain??state.answers.filter(a=>a.playerId===p.id||a.partnerId===p.id||(!a.playerId&&a.nickname===p.nickname)).reduce((sum,a)=>sum+(a.votes??0)*100,0);return earned>0?<div key={p.id} className="question-coin-award"><Avatar premium={p.isPremium} id={p.avatarId} slot={p.slot} size={28} rewardAt={startedAt} rewardSteps={coinCount(earned)}/><span>{p.nickname}</span><span className="mortcoin-counter"><Mortcoin/>+<CountUp to={earned} startedAt={startedAt}/><CoinBurst key={`${state.room.round}:${state.room.questionNumber}:${p.id}`} points={earned} startedAt={startedAt} compact/><CoinExplosion points={earned} endsAt={endsAt} compact/></span></div>:null;})}</div>}</>}
  </section>;
}

function ResultAnswer({ answer, winner }: { answer: Answer; winner: boolean }) {
  const {t}=useLocale();return <div className={'result-answer '+(winner ? 'result-winner' : '')}>
    <div className="result-answer-top"><Avatar premium={answer.isPremium} id={answer.avatarId} slot={answer.slot} size={45}/><span className="answer-author"><strong>{answer.nickname}</strong>{answer.isBot&&<BotLabel/>}{answer.isPremium&&<PremiumLabel/>}<small>{winner ? t('★ VINNER AV OPPGJØRET','★ MATCHUP WINNER') : answer.isOwn ? t('DITT SVAR','YOUR ANSWER') : ''}</small></span><strong>{answer.votes ?? 0} {(answer.votes ?? 0)===1 ? t('stemme','vote') : t('stemmer','votes')}</strong></div><div className="result-answer-text"><AnswerText answer={answer}/></div>
  </div>;
}

export function RoundResults({ state }: { state: State }) {
  const {t}=useLocale();const groups=state.matchups?.length ? state.matchups : [{id:'legacy',index:1,size:state.players.length,prompt:state.room.prompt ?? t('Runden','The round'),skipped:state.answers.length<2}];
  return <div className="matchup-results">{groups.map(m=> {
    const answers=state.answers.filter(a=>m.id==='legacy' || a.matchupId===m.id).sort((a,b)=>(b.votes??0)-(a.votes??0));
    const max=Math.max(0,...answers.map(a=>a.votes??0));
    const ties=max>0 && answers.filter(a=>a.votes===max).length>1;
    return <section className="matchup-result-group" data-size={m.size} key={m.id}><div className="matchup-result-title"><span>{t("Oppgjør","Matchup")} {m.index}</span><b>{t(`${m.size} spillere`,`${m.size} challengers`)}{ties ? t(' · Uavgjort',' · Tied') : ''}</b></div><div className="prompt-card"><span className="eyebrow">{t("SPØRSMÅL","QUESTION")}</span><h2>{m.prompt}</h2></div>{m.skipped && <p className="notice">{t("Færre enn to svar. Oppgjøret ble hoppet over.","Fewer than two answers. Matchup skipped.")}</p>}{!m.skipped && !max && <p className="quiet-note">{t("Ingen stemmer i dette oppgjøret.","No votes in this matchup.")}</p>}{answers.map(a=><ResultAnswer key={a.id} answer={a} winner={max>0 && a.votes===max}/>)}</section>;
  })}</div>;
}

export function Scoreboard({ state, startedAt, endsAt, showMode=false }: { state: State; startedAt?: number; endsAt?:number;showMode?:boolean }) {
  const {t}=useLocale();
  const earnedBy=(p:State['players'][number])=>state.room.phase==='results'?(p.resultGain??state.answers.filter(a=>a.playerId===p.id||a.partnerId===p.id||(!a.playerId&&a.nickname===p.nickname)).reduce((sum,a)=>sum+(a.votes??0)*100,0)):0;
  const sharedSteps=showMode&&state.room.gameMode==='quiz'?coinCount(Math.max(0,...state.players.map(earnedBy))):undefined;
  const finalRank=state.room.phase!=='results'||!startedAt;
  const [now,setNow]=useState(()=>Date.now());
  const settled=finalRank||now>=startedAt!+COIN_REWARD_MS;
  useEffect(()=>{setNow(Date.now());if(finalRank)return;const timer=setTimeout(()=>setNow(Date.now()),Math.max(0,startedAt!+COIN_REWARD_MS-Date.now())+16);return()=>clearTimeout(timer);},[startedAt,finalRank]);
  const rankScore=(p:State['players'][number])=>p.score-(settled?0:earnedBy(p));
  const leaders=[...state.players].sort((a,b)=>rankScore(b)-rankScore(a)||a.slot-b.slot);
  const root=useRef<HTMLDivElement>(null),positions=useRef(new Map<string,{x:number;y:number}>());
  const order=leaders.map(p=>p.id).join(':');
  useLayoutEffect(()=>{const el=root.current;if(!el)return;const rows=Array.from(el.querySelectorAll<HTMLElement>('[data-score-player]'));const next=new Map<string,{x:number;y:number}>();for(const row of rows){const key=row.dataset.scorePlayer!;const pos={x:row.offsetLeft,y:row.offsetTop};const old=positions.current.get(key);next.set(key,pos);if(old!==undefined&&(Math.abs(old.x-pos.x)>2||Math.abs(old.y-pos.y)>2)&&typeof row.animate==='function'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)row.animate([{transform:'translate('+(old.x-pos.x)+'px,'+(old.y-pos.y)+'px)'},{transform:'translate(0,0)'}],{duration:500,easing:'cubic-bezier(.22,.7,.2,1)'});}positions.current=next;},[order]);
  const winners=state.room.phase==='results' ? getWinners(state) : [];
  return <div ref={root} className="scoreboard" data-show-mode={showMode||undefined} data-dense={leaders.length>6||undefined} data-player-count={leaders.length}><h2>{state.room.phase==='finished' ? t('Sluttresultat','Final scores') : t('Poengtavle','Leaderboard')}</h2>{leaders.map(p=>{
    const earned=earnedBy(p);
    return <div key={p.id} data-score-player={p.id} data-player-colour={p.slot} style={playerColour(p.slot)} data-round-winner={winners.some(w=>w.id===p.id)||undefined} className={'score-row '+(p.id===state.me?.id ? 'score-mine' : '')}><span className="rank">{leaders.findIndex(other=>rankScore(other)===rankScore(p))+1}</span><Avatar premium={p.isPremium} id={p.avatarId} slot={p.slot} size={51} rewardAt={earned>0?startedAt:undefined} rewardSteps={earned>0?(sharedSteps??coinCount(earned)):0}/><span className="score-label">{showMode?<span className="score-name">{p.nickname}</span>:p.nickname}{p.isBot&&<BotLabel/>}{p.isPremium&&<PremiumLabel/>}{p.id===state.me?.id && <small>{t("Deg","You")}</small>}{rankScore(p)>0 && rankScore(p)===rankScore(leaders[0]) && <Trophy size={16}/>}</span><strong><span className="mortcoin-counter"><Mortcoin/><CountUp from={p.score-earned} to={p.score} steps={earned>0?sharedSteps:undefined} startedAt={state.room.phase==='results' ? startedAt : undefined}/>{earned>0&&<CoinBurst key={`${state.room.code}:${state.room.round}:${state.room.resultKind}:${state.room.questionNumber}:${p.id}`} points={earned} startedAt={startedAt} steps={sharedSteps} compact={!showMode}/>}</span>{earned!==0&&<span className={'score-round-gain '+(earned<0?'score-loss':'')}>{earned>0?'+':''}<CountUp to={earned} startedAt={startedAt} steps={earned>0?sharedSteps:undefined}/>{earned>0&&<CoinExplosion points={earned} endsAt={endsAt} compact={!showMode}/>}</span>}</strong></div>;
  })}</div>;
}

export function Highscores({state}:{state:State}) {
  const {t}=useLocale();
  if(state.room.phase!=='finished'||state.room.kidsMode)return null;
  return <section className="all-time-highscores" aria-label={t('Topp 3 gjennom tidene','All-time top 3')}>
    <h2><Trophy size={20} aria-hidden="true"/>{t('Topp 3 gjennom tidene','All-time top 3')}</h2>
    <p>{t('Beste enkeltspill · menneskelige spillere','Best single game · human players')}</p>
    {state.highscores?.length?state.highscores.slice(0,3).map((p,i)=><div className="highscore-row" key={i}>
      <span className="highscore-rank">{i+1}</span><Avatar id={p.avatarId} size={48}/>
      <span className="highscore-player"><strong>{p.nickname}</strong><small>{p.rounds} {t('runder','rounds')} · {p.players} {t('spillere','players')}</small></span>
      <strong className="highscore-points"><span className="mortcoin-counter"><Mortcoin/>{p.score}</span></strong>
    </div>):<p className="highscore-empty">{t('Den første rekorden venter på en spiller!','The first record is waiting for a player!')}</p>}
  </section>;
}

// Separate personal reward scene; does not send network requests or modify scores.
export function MobileCoinReward({state,startedAt,endsAt}:{state:State;startedAt:number;endsAt:number}){
 const me=state.players.find(p=>p.id===state.me?.id);
 if(!me)return <section className="mobile-coin-reward mobile-coin-leaders"><h2>MORTCOINS AWARDED</h2><Scoreboard state={state} startedAt={startedAt} endsAt={endsAt}/></section>;
 const earned=me.resultGain??(state.room.gameMode==='quiz'?0:state.answers.filter(a=>a.playerId===me.id||a.partnerId===me.id||(!a.playerId&&a.nickname===me.nickname)).reduce((sum,a)=>sum+(a.votes??0)*100,0));
 const rank=1+state.players.filter(p=>p.score>me.score).length;
 return <section className="mobile-coin-reward" role="status"><h2>{earned<0?"MORTCOINS LOST":"MORTCOINS EARNED"}</h2><div className="reward-hero"><Mortcoin/></div><div className={"reward-amount "+(earned<0?"score-loss":"")}><span className="mortcoin-counter">{earned>=0?"+":""}<CountUp to={earned} startedAt={startedAt}/>{earned>0&&<><CoinBurst points={earned} startedAt={startedAt}/><CoinExplosion points={earned} endsAt={endsAt}/></>}</span></div><div className="reward-total"><small>TOTAL SCORE</small><strong><Mortcoin/><CountUp from={me.score-earned} to={me.score} startedAt={startedAt}/></strong><span>Rank {rank} / {state.players.length}</span></div></section>;
}
export function MobileClassicResults({state,seconds,startedAt,endsAt}:{state:State;seconds:number;startedAt:number;endsAt:number}){
 return !isRewardScene(seconds)?<div className="mobile-answer-reveal"><WinnerCelebration state={state} revealOnly/></div>:<MobileCoinReward state={state} startedAt={rewardStart(startedAt,endsAt,true)} endsAt={endsAt}/>;
}

// TV always presents the full group, never a player's personal award.
export function TvCoinReward({state,startedAt,endsAt,compact=false}:{state:State;startedAt:number;endsAt:number;compact?:boolean}){
 return <section className={compact?'mobile-coin-reward mobile-coin-leaders':'tv-coin-reward'} data-quiz-reward="true"><h2>MORTCOINS AWARDED</h2><Scoreboard state={state} startedAt={startedAt} endsAt={endsAt} showMode/></section>;
}
