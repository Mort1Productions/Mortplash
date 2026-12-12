import { useCallback, useEffect, useRef, useState } from 'react';
import { Music2, Music4, Volume2, VolumeX } from 'lucide-react';
import { useLocale } from './locale';
import type { State } from './game-types';
import {setLobbyMusic,retryLobbyMusic,lobbyMusicPlaying,setLobbyDuck} from './lobby-music';
import {setStartMusic,retryStartMusic,startMusicPlaying} from './start-music';
import {claimBackgroundMusic,releaseBackgroundMusic} from './background-music-owner';
import { GameMusic } from './game-music';
import {playShowCue,showEvent} from './show-audio';
import {playScoreReward} from './score-reward';
import {Announcer} from './announcer';
import {COUNT_UP_MS} from './round-presentation';

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };
export function useGameSound(state: State | null,{tv=false,preGame=false,silent=false,startedAt=0}:{tv?:boolean;preGame?:boolean;silent?:boolean;startedAt?:number}={}) {
  const [enabled, setEnabled] = useState(() => { try { return !silent&&localStorage.getItem('mortplash-sound') !== 'off'; } catch { return !silent; } });
  const [armed, setArmed] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const musicKey=tv?'mortplash-music-tv':'mortplash-music-phone';
  const [musicChoice,setMusicChoice]=useState<string|null>(()=>{try{return localStorage.getItem(musicKey);}catch{return null;}});
  const musicEnabled=musicChoice!=='off';
  const backgroundPlaying=lobbyMusicPlaying()||startMusicPlaying();
  const [visible,setVisible]=useState(!document.hidden),[musicFailed,setMusicFailed]=useState(false),[retry,setRetry]=useState(0);
  const context = useRef<AudioContext | null>(null);
  const music=useRef<GameMusic|null>(null),suspendTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),mounted=useRef(true);
  const announcer=useRef<Announcer|null>(null);
  const showPlayed=useRef(new Set<string>()), previous=useRef<{code:string;phase:string;round:number;players:number;answers:number;votes:number}|null>(null);
  const played = useRef(new Set<string>()),musicOwner=useRef(Symbol('game-audio'));
  const arm = useCallback(async () => {
    if(silent)return;
    try {
      const Constructor = window.AudioContext || (window as AudioWindow).webkitAudioContext;
      if (!Constructor) { setUnavailable(true); return; }
      clearTimeout(suspendTimer.current);
      if(!context.current){context.current=new Constructor();context.current.onstatechange=()=>{if(mounted.current)setArmed(context.current?.state==='running');};music.current=new GameMusic(context.current,()=>{if(mounted.current)setMusicFailed(true);});}
      await context.current.resume();if(tv&&!announcer.current)announcer.current=new Announcer(context.current,active=>{setLobbyDuck(active);music.current?.setDuck(active);}); if(mounted.current)setArmed(context.current.state === 'running');
    } catch { if(mounted.current)setUnavailable(true); }
  }, []);
  useEffect(() => {
    if (!enabled || armed || unavailable) return;
    const unlock = (event: Event) => { if ((event.target as Element)?.closest?.('[data-sound-toggle],[data-music-toggle]')) return; retryLobbyMusic();retryStartMusic();void arm(); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, [enabled, armed, unavailable, arm]);
  async function toggle() {
    const value = !enabled || (!armed&&!backgroundPlaying);
    if (value) await arm();
    setEnabled(value);
    try { localStorage.setItem('mortplash-sound', value ? 'on' : 'off'); } catch {}
    if (!value) {music.current?.setMode(null);suspendTimer.current=setTimeout(()=>{void context.current?.suspend().catch(()=>{});},500);}
  }
  async function toggleMusic(){
    const value=musicFailed||!musicEnabled||!enabled||(!armed&&!backgroundPlaying);
    setMusicChoice(value?'on':'off');setMusicFailed(false);setRetry(n=>n+1);
    try{localStorage.setItem(musicKey,value?'on':'off');}catch{}
    if(value){await arm();setEnabled(true);try{localStorage.setItem('mortplash-sound','on');}catch{}}
  }
  useEffect(()=>{const update=()=>setVisible(!document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
  const musicMode=preGame||state?.room.phase==='lobby'?'lobby':['write','setup'].includes(state?.room.phase??'')?'writing':['results','mini','mini_results'].includes(state?.room.phase??'')?'results':null;
  const sharedLobby=musicMode==='lobby'||musicMode==='writing';
  useEffect(()=>{if(silent)return;setLobbyMusic(enabled&&visible&&musicEnabled&&sharedLobby,musicMode==='writing'?.075:.12);},[enabled,visible,musicEnabled,musicMode,sharedLobby,retry,armed]);
  const startKey=state?.room.phase==='theme_roll'?state.room.code+':'+state.room.deadline:null;
  useEffect(()=>{if(silent)return;setStartMusic(enabled&&visible&&musicEnabled?startKey:null,state?.room.deadline??0,state?.serverTime);},[startKey,enabled,visible,musicEnabled,retry,armed]);
  useEffect(()=>{if(silent)return;const owner=musicOwner.current;claimBackgroundMusic(owner);return()=>{queueMicrotask(()=>{if(!mounted.current)releaseBackgroundMusic(owner);});};},[]);
  useEffect(()=>{music.current?.setMode(enabled&&armed&&visible&&musicEnabled&&!sharedLobby?musicMode:null);},[musicMode,state?.room.phase,state?.room.code,enabled,armed,visible,musicEnabled,retry]);
  useEffect(() => {
    if (silent || !state || !enabled || !armed || context.current?.state !== 'running' || document.hidden) return;
    const phase = state.room.phase;
    if (!['write', 'vote', 'results', 'finished','mini_results'].includes(phase)) return;
    const key = `${state.room.code}:${state.room.round}:${phase}:${state.matchup?.id ?? ''}:${state.room.resultKind??''}:${state.room.questionNumber??''}`;
    if (played.current.has(key)) return;
    played.current.add(key);
    const audio = context.current;
    const victory = phase==='finished';
    if(victory){
      if(state.room.aborted)return;
      const fanKey='mortplash-fanfare:'+state.room.code;
      let heard=false;try{heard=sessionStorage.getItem(fanKey)==='played';}catch{}
      if(musicEnabled&&!heard){music.current?.playFanfare();try{sessionStorage.setItem(fanKey,'played');}catch{}}
      return;
    }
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
    if(!tv||silent||!state||!enabled||!armed||!visible||context.current?.state!=='running')return;
    const audio=context.current,r=state.room,event=showEvent(state),seen=showPlayed.current;
    if(event&&!seen.has(event.key)){seen.add(event.key);if(r.phase!=='finished'||!musicEnabled)playShowCue(audio,event.cue);if(event.clip)announcer.current?.play(event.clip);}
    const before=previous.current,after={code:r.code,phase:r.phase,round:r.round,players:state.stats.players,answers:state.stats.answers,votes:state.stats.votes};
    previous.current=after;
    if(before&&before.code===after.code&&before.phase===after.phase&&before.round===after.round){
      if(r.phase==='lobby'&&after.players>before.players)playShowCue(audio,'join');
      if(r.phase==='write'&&after.answers>before.answers||r.phase==='vote'&&after.votes>before.votes)playShowCue(audio,'progress');
    }
    if(!r.deadline||!['write','vote','mini','setup','shortlist'].includes(r.phase))return;
    const offset=state.serverTime-Date.now(),timerKey=r.code+':'+r.round+':'+r.phase+':'+r.deadline;
    const tick=()=>{if(document.hidden||audio.state!=='running')return;const seconds=Math.ceil((r.deadline!-Date.now()-offset)/1000);if(seconds<0||seconds>5)return;const k=timerKey+':'+seconds;if(seen.has(k))return;seen.add(k);playShowCue(audio,seconds===0?'timeout':'tick');};
    tick();const timer=setInterval(tick,150);return()=>clearInterval(timer);
  },[tv,silent,state,enabled,armed,visible,musicEnabled]);
  useEffect(()=>{if(!enabled||!visible||silent||!state||state.room.aborted)announcer.current?.stop();},[enabled,visible,silent,state?.room.code,state?.room.aborted]);
  const rewardKey=(state?.room.phase==='results'||state?.room.phase==='mini_results')&&!state.room.aborted&&((state.roundWinners??[]).some(p=>p.score>0)||state.players.some(p=>(p.resultGain??0)>0)||state.answers.some(a=>(a.votes??0)>0)||(state.mini?.scores??[]).some(p=>p.points>0))?`${state.room.code}:${state.room.round}:${state.room.phase}:${state.room.resultKind}:${state.room.questionNumber??''}`:'';
  useEffect(()=>{
    if(!tv||silent||!enabled||!armed||!visible||!rewardKey||!startedAt||!context.current)return;
    const gain=Math.max(0,...(state?.roundWinners??[]).map(p=>p.score),...(state?.players??[]).map(p=>p.resultGain??0),...(state?.answers??[]).map(a=>(a.votes??0)*100),...(state?.mini?.scores??[]).map(p=>p.points));
    return playScoreReward(context.current,startedAt,COUNT_UP_MS,gain);
  },[tv,silent,enabled,armed,visible,rewardKey,startedAt]);
  useEffect(()=>{
    const play=(event:Event)=>{
      const audio=context.current;if(silent||!enabled||!armed||!audio||audio.state!=='running'||document.hidden)return;
      const kind=(event as CustomEvent<{kind:string}>).detail.kind;
      const low=kind==='panser',oscillator=audio.createOscillator(),gain=audio.createGain(),start=audio.currentTime;
      oscillator.type=low?'triangle':'sine';oscillator.frequency.setValueAtTime(low?145:kind==='spinTick'?180:kind==='spinReveal'?1046:kind==='cat'?420:660,start);oscillator.frequency.exponentialRampToValueAtTime(low?45:kind==='cat'?250:900,start+.16);
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(kind==='spinTick'?.012:.035,start+.012);gain.gain.exponentialRampToValueAtTime(.001,start+.2);
      oscillator.connect(gain);gain.connect(audio.destination);oscillator.start(start);oscillator.stop(start+.22);oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    };
    window.addEventListener('mortplash-mini',play);return()=>window.removeEventListener('mortplash-mini',play);
  },[enabled,armed]);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;announcer.current?.dispose();announcer.current=null;clearTimeout(suspendTimer.current);music.current?.dispose();music.current=null;if(context.current)context.current.onstatechange=null;void context.current?.close().catch(()=>{});context.current=null;};},[]);
  return { enabled, armed:armed||backgroundPlaying, unavailable, toggle, musicEnabled, musicFailed, toggleMusic };
}
export function SoundControl({ sound }: { sound: ReturnType<typeof useGameSound> }) {
  const {t}=useLocale();
  return <><button type="button" data-sound-toggle className="sound-control" onClick={sound.toggle} disabled={sound.unavailable} aria-pressed={sound.enabled && sound.armed} aria-label={sound.enabled && sound.armed ? t('Slå av lyd','Mute game sounds') : t('Slå på lyd','Enable game sounds')}>{sound.enabled && sound.armed ? <Volume2 size={17}/> : <VolumeX size={17}/>}<span>{sound.unavailable ? t('Lyd er utilgjengelig','Sound unavailable') : sound.enabled && sound.armed ? t('Lyd på','Sound on') : t('Slå på lyd','Enable sound')}</span></button><button type="button" data-music-toggle className="sound-control music-control" disabled={sound.unavailable} onClick={sound.toggleMusic} aria-pressed={sound.musicEnabled&&sound.enabled&&sound.armed&&!sound.musicFailed} aria-label={sound.musicFailed?t('Prøv musikken igjen','Retry music'):sound.musicEnabled&&sound.enabled&&sound.armed?t('Slå av musikk','Mute music'):t('Slå på musikk','Enable music')} title={t('Musikk på denne enheten','Music on this device')}>{sound.musicEnabled&&!sound.musicFailed?<Music2 size={16}/>:<Music4 size={16}/>}<span>{sound.musicFailed?t('Prøv musikk igjen','Retry music'):sound.musicEnabled?t('Musikk','Music'):t('Musikk av','Music off')}</span></button></>;
}
