import { useCallback, useEffect, useRef, useState } from 'react';
import { Music2, Music4, Volume2, VolumeX } from 'lucide-react';
import { useLocale } from './locale';
import type { State } from './game-types';
import {setShowMusic,retryLobbyMusic,setLobbyDuck,preloadShowMusic,musicDiagnostics,duckMusicForReward,completeFanfare,fadeOutShowMusic} from './lobby-music';
import {claimBackgroundMusic,releaseBackgroundMusic} from './background-music-owner';
import {playShowCue,playMiniCue,stopShowCue,showEvent,showMusicMode} from './show-audio';
import {playScoreReward} from './score-reward';
import {Announcer} from './announcer';
import {getShowAudioContext,unlockShowAudio} from './show-audio-context';
import {playCoinExplosion} from './score-reward';
import {COUNT_UP_MS} from './round-presentation';
import {rewardStart,splitRewardPresentation} from './mortcoin-timing';


export function useGameSound(state: State | null,{tv=false,compact=false,rewardVisible=true,preGame=false,silent=false,startedAt=0,endsAt=0,creditsMode='score',creditsSerial=0}:{tv?:boolean;compact?:boolean;rewardVisible?:boolean;preGame?:boolean;silent?:boolean;startedAt?:number;endsAt?:number;creditsMode?:'score'|'rolling'|'done';creditsSerial?:number}={}) {
  const [enabled, setEnabled] = useState(() => { try { return !silent&&localStorage.getItem('mortplash-sound') !== 'off'; } catch { return !silent; } });
  const [armed, setArmed] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const musicKey='mortplash-music-tv';
  const [musicChoice,setMusicChoice]=useState<string|null>(()=>{try{return localStorage.getItem(musicKey);}catch{return null;}});
  const musicEnabled=musicChoice!=='off';

  const [visible,setVisible]=useState(!document.hidden),[musicFailed,setMusicFailed]=useState(false),[retry,setRetry]=useState(0);
  const context = useRef<AudioContext | null>(null);
  const stateListener=useRef<(()=>void)|null>(null);
  const suspendTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),mounted=useRef(true);
  const announcer=useRef<Announcer|null>(null);
  const showPlayed=useRef(new Set<string>()),voicePending=useRef(''),voiceAttempts=useRef(new Map<string,number>()),currentVoiceEvent=useRef(''),[voiceRetry,setVoiceRetry]=useState(0), previous=useRef<{code:string;phase:string;round:number;players:number;answers:number;votes:number;event:string}|null>(null);
  const exploded=useRef(new Set<number>());
  const played = useRef(new Set<string>()),musicOwner=useRef(Symbol('game-audio'));
  const arm = useCallback(async () => {
    if(silent)return;
    try {
      const audio=unlockShowAudio();
      if(!audio){setUnavailable(true);return;}
      clearTimeout(suspendTimer.current);
      if(context.current!==audio){
        if(context.current&&stateListener.current)context.current.removeEventListener('statechange',stateListener.current);announcer.current?.dispose();announcer.current=null;
        context.current=audio;
        const change=()=>{if(mounted.current)setArmed(audio.state==='running');};
        stateListener.current=change;audio.addEventListener('statechange',change);
      }
      // Construct the voice engine before marking the context armed.
      if(tv&&!announcer.current){announcer.current=new Announcer(audio,setLobbyDuck);announcer.current.preload();}preloadShowMusic();retryLobbyMusic();
      if(audio.state!=='running')await audio.resume();
      if(mounted.current)setArmed(audio.state==='running');
    } catch { if(mounted.current)setArmed(false); }
  }, [silent,tv]);
  useEffect(()=>{if(enabled&&!silent&&getShowAudioContext())void arm();},[enabled,silent,arm]);
  useEffect(()=>{if(silent||!enabled||!visible)return;const id=setInterval(()=>{if(!document.hidden){if(musicEnabled)retryLobbyMusic();if(!armed&&getShowAudioContext())void arm();}},2000);return()=>clearInterval(id);},[silent,enabled,visible,musicEnabled,armed,arm]);
  useEffect(() => {
    if (!enabled || unavailable || silent) return;
    const unlock = (event: Event) => { if ((event.target as Element)?.closest?.('[data-sound-toggle],[data-music-toggle]')) return; retryLobbyMusic(true);if(!armed)void arm(); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('touchend', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('touchend', unlock); window.removeEventListener('keydown', unlock); };
  }, [enabled, armed, unavailable, arm,silent]);
  async function toggle() {
    const value = !enabled || !armed;
    if(value){setEnabled(true);void arm();if(musicEnabled){applyMusic();retryLobbyMusic(true);}}else setEnabled(false);
    try { localStorage.setItem('mortplash-sound', value ? 'on' : 'off'); } catch {}
    if (!value) {stopShowCue(context.current);announcer.current?.stop();setShowMusic(null);suspendTimer.current=setTimeout(()=>{void context.current?.suspend().catch(()=>{});},500);}
  }
  async function toggleMusic(){
    const value=(enabled&&musicFailed&&musicEnabled)||!musicEnabled;
    setMusicChoice(value?'on':'off');setMusicFailed(false);setRetry(n=>n+1);
    try{localStorage.setItem(musicKey,value?'on':'off');}catch{}
    if(value&&enabled){void arm();applyMusic();retryLobbyMusic(true);}
  }
  useEffect(()=>{const update=()=>setVisible(!document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
  const phase=state?.room.phase;
  const musicMode=showMusicMode(state,preGame);
    const startKey=phase==='theme_roll'?state!.room.code+':'+state!.room.deadline:null;
  const musicKeyForRoom=state?.room.code??'';
  useEffect(()=>{if(silent)return;const owner=musicOwner.current;claimBackgroundMusic(owner);return()=>{queueMicrotask(()=>{if(!mounted.current)releaseBackgroundMusic(owner);});};},[silent]);
  function applyMusic(){
    if(silent||!visible||state?.room.aborted)return;
    if(tv&&!state)return;
    preloadShowMusic();
    if(phase==='theme_roll'&&startKey&&state?.room.gameMode!=='quiz'&&!(state?.room.classicThemeRound===2&&state.room.round===2))setShowMusic('start',.35,startKey,state?.room.deadline??0,state?.serverTime,state?.room.classicThemeRound===2?9000:undefined);
    else if(phase==='finished'){
      if(creditsMode==='rolling'){completeFanfare(musicKeyForRoom);setShowMusic('credits',.20,'credits:'+musicKeyForRoom+':'+creditsSerial);}
      else if(creditsMode==='done'){completeFanfare(musicKeyForRoom);fadeOutShowMusic(.35);}
      else setShowMusic('fanfare',.24,musicKeyForRoom);
    }
    else if(musicMode==='results')setShowMusic('results',.105,'results:'+musicKeyForRoom+':'+state?.room.round);
    else if(state&&state.room.round>0&&!['lobby','mini','mini_results'].includes(phase??''))setShowMusic('round',.085,'round:'+state.room.code+':'+state.room.round);
    else if(musicMode)setShowMusic('lobby',musicMode==='writing'?.075:.12);
  }
  useEffect(()=>{
    if(silent)return;
    if(!enabled||!visible||!musicEnabled||state?.room.aborted){setShowMusic(null);return;}
    applyMusic();
  },[silent,tv,enabled,visible,musicEnabled,phase,musicMode,startKey,musicKeyForRoom,state?.room.round,state?.room.aborted,retry,creditsMode,creditsSerial]);
  useEffect(()=>{
    if(silent)return;
    const check=()=>{const d=musicDiagnostics();setMusicFailed(enabled&&musicEnabled&&visible&&d.desired!=='off'&&!!d.error&&d.paused);};
    check();const id=setInterval(check,700);return()=>clearInterval(id);
  },[silent,enabled,musicEnabled,visible]);
  useEffect(() => {
    if (silent || !state || !enabled || !armed || context.current?.state !== 'running' || document.hidden) return;
    const phase = state.room.phase;
    if (!['write', 'vote', 'results', 'finished','mini_results'].includes(phase)) return;
    const key = `${state.room.code}:${state.room.round}:${phase}:${state.matchup?.id ?? ''}:${state.room.resultKind??''}:${state.room.questionNumber??''}`;
    if (played.current.has(key)) return;
    played.current.add(key);
    const audio = context.current;
    const victory = phase==='finished';
    if(victory)return; // The persistent soundtrack handles the one-shot fanfare.
    if(tv)return; // TV uses the richer phase-aware cue engine below.
    const notes = ['results','mini_results'].includes(phase)?[880,1108.7]:phase==='write'?[261.63,392,523.25]:[659.25,783.99];
    const start = audio.currentTime + .02;
    notes.forEach((frequency, i) => {
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      const t = start+i*.09, duration = .16;
      oscillator.type = 'sine'; oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(0,t); gain.gain.linearRampToValueAtTime(.055,t+.015); gain.gain.exponentialRampToValueAtTime(.001,t+duration);
      oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(t); oscillator.stop(t+duration+.02);
      oscillator.onended=()=> { oscillator.disconnect(); gain.disconnect(); };
    });
  }, [state?.room.code, state?.room.round, state?.room.phase, state?.matchup?.id, state?.room.resultKind,state?.room.questionNumber, enabled, armed]);
  useEffect(()=>{
    if(!tv||silent||!state||state.room.aborted||!enabled||!armed||!visible||context.current?.state!=='running')return;
    const audio=context.current,r=state.room,event=creditsMode==='score'?showEvent(state):null,seen=showPlayed.current;
    const eventKey=event?.key??'';
    if(currentVoiceEvent.current!==eventKey){stopShowCue(audio);if(voicePending.current){seen.add(voicePending.current);voicePending.current='';}announcer.current?.stop();currentVoiceEvent.current=eventKey;}
    if(event&&!seen.has(event.key)){
      if(!event.clip){seen.add(event.key);if(r.phase!=='finished'||!musicEnabled)playShowCue(audio,event.cue);}
      else if(announcer.current&&voicePending.current!==event.key&&(voiceAttempts.current.get(event.key)??0)<2){
        const key=event.key;voicePending.current=key;voiceAttempts.current.set(key,(voiceAttempts.current.get(key)??0)+1);
        void announcer.current.play(event.clip).then(ok=>{if(voicePending.current===key)voicePending.current='';if(ok)seen.add(key);else if(mounted.current&&currentVoiceEvent.current===key){if((voiceAttempts.current.get(key)??0)>=2){seen.add(key);if(context.current===audio&&audio.state==='running'&&!document.hidden)playShowCue(audio,event.cue);}else setVoiceRetry(n=>n+1);}});
      }
    }
    const before=previous.current,after={code:r.code,phase:r.phase,round:r.round,players:state.stats.players,answers:state.stats.answers,votes:state.stats.votes,event:eventKey};
    previous.current=after;
    if(before&&before.code===after.code&&before.phase===after.phase&&before.round===after.round&&before.event===after.event){
      if(r.phase==='lobby'&&after.players>before.players)playShowCue(audio,'join');
      if(!announcer.current?.active&&(!r.deadline||r.deadline-state.serverTime>5000)&&(r.phase==='write'&&after.answers>before.answers||r.phase==='vote'&&after.votes>before.votes))playShowCue(audio,'progress');
    }
    if(!r.deadline||!['write','vote','mini','setup','shortlist'].includes(r.phase))return;
    const offset=state.serverTime-Date.now(),timerKey=r.code+':'+r.round+':'+r.phase+':'+r.deadline;
    const tick=()=>{if(document.hidden||audio.state!=='running')return;
      const time=Date.now()+offset,openAt=r.opensAt;
      if(openAt&&['write','vote','setup'].includes(r.phase)){
        const key=timerKey+':unlock';
        if(time>=openAt&&!seen.has(key)){seen.add(key);if(time-openAt<250&&!announcer.current?.active)playShowCue(audio,'ready');}
        if(time<openAt)return;
      }
      if(announcer.current?.active)return;const seconds=Math.ceil((r.deadline!-Date.now()-offset)/1000);if(seconds<0||seconds>5)return;const k=timerKey+':'+seconds;if(seen.has(k))return;seen.add(k);playShowCue(audio,seconds===0?'timeout':'tick');};
    tick();const timer=setInterval(tick,150);return()=>clearInterval(timer);
  },[tv,silent,state,enabled,armed,visible,musicEnabled,voiceRetry,creditsMode]);
  useEffect(()=>{if(!enabled||!visible||!armed||silent||!state||state.room.aborted){stopShowCue(context.current);previous.current=null;if(voicePending.current){voiceAttempts.current.delete(voicePending.current);voicePending.current='';}announcer.current?.stop();}},[enabled,visible,armed,silent,state?.room.code,state?.room.aborted]);
  // A result snapshot may arrive before its gains; use actual gain and a stable
  // presentation identity. Retry while the screen is visible and audio can run.
  const inReward=!!state&&!state.room.aborted&&['results','mini_results'].includes(state.room.phase);
  const gain=inReward?Math.max(0,...(state?.players??[]).map(p=>p.resultGain??0),...(state?.room.gameMode==='quiz'?[]:(state?.answers??[]).map(a=>(a.votes??0)*100)),...(state?.room.gameMode==='quiz'?[]:(state?.roundWinners??[]).map(p=>p.score)),...(state?.mini?.scores??[]).map(p=>p.points)):0;
  const lossOnly=inReward&&state?.room.gameMode==='quiz'&&gain===0&&state.players.some(p=>(p.resultGain??0)<0);
  const rewardKey=inReward?[state!.room.code,state!.room.round,state!.room.phase,state!.room.resultKind,state!.room.questionNumber,state!.matchup?.id,state!.mini?.start,endsAt].join(':'):'';
  const splitReward=splitRewardPresentation(state?.room.phase,state?.room.gameMode,state?.room.flowMode,compact);
  const rewardAt=rewardStart(startedAt,endsAt,splitReward);
  const playedReward=useRef(new Set<string>()),rewardStop=useRef<(()=>void)|null>(null);
  useEffect(()=>()=>{rewardStop.current?.();rewardStop.current=null;},[rewardKey]);
  useEffect(()=>{
    if(!enabled||silent||!visible||!armed){rewardStop.current?.();rewardStop.current=null;}
  },[enabled,silent,visible,armed]);
  useEffect(()=>{
    if(!tv||silent||!enabled||!visible||!rewardKey||!rewardAt||!endsAt||(gain<=0&&!lossOnly)||(splitReward&&!rewardVisible))return;
    const tick=()=>{
      const audio=context.current,now=Date.now();
      if(!audio||audio.state!=='running'||document.hidden||now<rewardAt||now>=endsAt)return;
      if(lossOnly){
        if(now>=rewardAt+COUNT_UP_MS&&now<Math.min(endsAt,rewardAt+COUNT_UP_MS+500)&&!playedReward.current.has(rewardKey)){
          try{playShowCue(audio,'timeout');playedReward.current.add(rewardKey);duckMusicForReward(500);}catch{/* retry while the visual settlement is current */}
        }
        return;
      }
      if(!playedReward.current.has(rewardKey)&&now<endsAt-1000){
        // Keep remaining notes in sync; if the normal window passed, let a
        // brief catch-up sting acknowledge the reward rather than omit it.
        const late=now>=rewardAt+COUNT_UP_MS-120;
        const duration=late?Math.min(650,endsAt-1000-now):COUNT_UP_MS;
        if(duration>=100){
          try{
            rewardStop.current?.();
            rewardStop.current=playScoreReward(audio,late?now:rewardAt,duration,gain,announcer.current?.active?.7:1,compact);
            playedReward.current.add(rewardKey);
            if(playedReward.current.size>256){const first=playedReward.current.values().next().value;if(first!==undefined)playedReward.current.delete(first);}
            duckMusicForReward(Math.min(endsAt-now,late?duration+200:Math.max(0,rewardAt+duration-now)+500));
          }catch{/* A transient AudioContext error is retried on the next tick. */}
        }
      }
      if(now>=endsAt-1000&&!exploded.current.has(endsAt)){
        try{playCoinExplosion(audio,announcer.current?.active?.7:1,compact);exploded.current.add(endsAt);duckMusicForReward(950);}catch{/* retry before deadline */}
      }
    };
    tick();const timer=setInterval(tick,75);return()=>clearInterval(timer);
  },[tv,silent,enabled,armed,visible,rewardKey,rewardAt,endsAt,splitReward,rewardVisible,gain,lossOnly]);
  useEffect(()=>{
    const play=(event:Event)=>{
      const audio=context.current;if(silent||!enabled||!armed||!audio||audio.state!=='running'||document.hidden||announcer.current?.active)return;
      const kind=(event as CustomEvent<{kind:string}>).detail.kind;
      playMiniCue(audio,kind);
    };
    window.addEventListener('mortplash-mini',play);return()=>window.removeEventListener('mortplash-mini',play);
  },[enabled,armed,silent]);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stopShowCue(context.current);announcer.current?.dispose();announcer.current=null;clearTimeout(suspendTimer.current);if(context.current&&stateListener.current)context.current.removeEventListener('statechange',stateListener.current);stateListener.current=null;context.current=null;};},[]);
  return { enabled, armed, unavailable, toggle, musicEnabled, musicFailed, toggleMusic };
}
function AudioDiagnostics(){
 const [info,setInfo]=useState(musicDiagnostics);
 useEffect(()=>{const id=setInterval(()=>setInfo(musicDiagnostics()),500);return()=>clearInterval(id);},[]);
 return <details style={{maxWidth:280,fontSize:11,overflowWrap:'anywhere',textAlign:'left'}}><summary>Audio diagnostics</summary><pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify({...info,context:getShowAudioContext()?.state??'not unlocked'},null,2)}</pre><button type="button" onClick={()=>{unlockShowAudio();retryLobbyMusic(true);}}>Retry audio</button></details>;
}
export function SoundControl({ sound }: { sound: ReturnType<typeof useGameSound> }) {
  const ready=sound.enabled&&!sound.armed&&!sound.unavailable;
  const active=sound.enabled&&sound.armed;
  const soundState=sound.unavailable?'unavailable':active?'on':ready?'ready':'muted';
  const soundLabel=sound.unavailable?'Sound unavailable':active?'Sound on':ready?'Sound ready':'Sound off';
  const musicLabel=!sound.musicEnabled?'Music off':!sound.enabled?'Music on (muted)':ready?'Music ready':sound.musicFailed?'Retry music':'Music on';
  return <>
    <button type="button" data-sound-toggle data-audio-state={soundState} className="sound-control" onClick={sound.toggle} disabled={sound.unavailable} aria-pressed={sound.enabled} aria-label={active?'Mute game sounds':'Enable game sounds'} title={ready?'Sound is enabled. Audio starts on your first interaction; press to unlock now.':soundLabel}>{sound.enabled?<Volume2 size={17}/>:<VolumeX size={17}/>}<span>{soundLabel}</span></button>
    <button type="button" data-music-toggle className="sound-control music-control" data-audio-state={ready&&sound.musicEnabled?'ready':!sound.musicEnabled||!sound.enabled?'muted':undefined} disabled={sound.unavailable} onClick={sound.toggleMusic} aria-pressed={sound.musicEnabled} aria-label={sound.musicFailed&&sound.enabled&&sound.musicEnabled?'Retry music':sound.musicEnabled?'Mute music':'Enable music'} title="Music on this device">{sound.musicEnabled?<Music2 size={16}/>:<Music4 size={16}/>}<span>{musicLabel}</span></button>
    {new URLSearchParams(location.search).get('audioDebug')==='1'&&<AudioDiagnostics/>}
  </>;
}
