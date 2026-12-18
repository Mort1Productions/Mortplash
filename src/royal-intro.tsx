import {playMedia} from './browser-compat';
import {getShowAudioContext,unlockShowAudio} from './show-audio-context';
import {CoinRain} from './mortcoins';
import {handoffIntroMusic,setLobbyMusic,preloadShowMusic,retryLobbyMusic} from './lobby-music';
import {AnimatedLogo} from './animated-logo';
import {useEffect,useRef,useState} from 'react';
import {useLocale} from './locale';
export const INTRO_DURATION_MS=18000;
const OPEN_AT=3500,REVEAL_AT=7500,FADE_AT=15500;
const INTRO_SESSION='mortplash-main-intro-seen';
const VOICE_RETRY_END=FADE_AT-1500;
let introSeen=false;
function hasSeenIntro(){try{return introSeen||sessionStorage.getItem(INTRO_SESSION)==='1';}catch{return introSeen;}}
function markIntroSeen(){introSeen=true;try{sessionStorage.setItem(INTRO_SESSION,'1');}catch{}}
export function IntroGate({children,player=false,oncePerSession=false,continueLobby=!player}:{children:React.ReactNode;player?:boolean;oncePerSession?:boolean;continueLobby?:boolean}){
 const {t}=useLocale();const [motionPaused,setMotionPaused]=useState(()=>typeof document!=='undefined'&&document.hidden);
 useEffect(()=>{const update=()=>setMotionPaused(document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
 const [show,setShow]=useState(()=>!oncePerSession||!hasSeenIntro()),[stage,setStage]=useState('studio'),[muted,setMuted]=useState(()=>{try{return localStorage.getItem('mortplash-sound')==='off';}catch{return false;}}),[blocked,setBlocked]=useState(false);
 const audio=useRef<HTMLAudioElement|null>(null),effects=useRef<HTMLAudioElement[]>([]),audioReady=useRef(false),handedOff=useRef(false),retryIntroAudio=useRef<(()=>void)|null>(null),stopIntroVoice=useRef<(()=>void)|null>(null);
 const finish=()=>{stopIntroVoice.current?.();if(!handedOff.current&&audio.current){handedOff.current=true;handoffIntroMusic(audio.current,1.8,continueLobby);}effects.current.forEach(f=>f.pause());if(oncePerSession)markIntroSeen();setShow(false);};
 useEffect(()=>{
  if(!show)return;
  handedOff.current=false;const start=performance.now(),track=new Audio('/music/mortplash-intro.mp3');audio.current=track;track.volume=.35;track.loop=false;track.autoplay=true;track.muted=muted;track.preload='auto';let disposed=false;audioReady.current=false;const fired=new Set<number>(),pending=new Set<number>();let voiceBuffer:AudioBuffer|null=null,voiceSource:AudioBufferSourceNode|null=null,voiceGain:GainNode|null=null,loadingVoice=false,voiceLoads=0,lastVoiceAttempt=-Infinity,lastCurtainAttempt=-Infinity;const controller=new AbortController();const fx=[new Audio('/intro/sfx/curtain.mp3'),new Audio('/intro/sfx/mortplash-announcer.mp3')];effects.current=fx;fx.forEach(f=>{f.preload='auto';f.volume=.6;f.muted=muted;});
  // Decode the small spoken logo into the shared, gesture-unlocked audio context.
  // Unlike HTML media elements, its gain and start timing work on mobile Safari.
  const prepareVoice=(ctx:AudioContext)=>{
   if(voiceBuffer||loadingVoice||disposed||voiceLoads>=2)return;loadingVoice=true;voiceLoads++;
   void fetch('/intro/sfx/mortplash-announcer.mp3',{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('Intro voice unavailable');return r.arrayBuffer();}).then(b=>ctx.decodeAudioData(b)).then(b=>{if(!disposed){voiceBuffer=b;playDue();}}).catch(()=>{}).finally(()=>{loadingVoice=false;});
  };
  const stopVoice=()=>{if(voiceSource){try{voiceSource.stop();}catch{}voiceSource=null;}voiceGain?.disconnect();voiceGain=null;};
  stopIntroVoice.current=stopVoice;
  const playDue=()=>{
   if(disposed||handedOff.current||document.hidden||track.muted)return;
   const ms=performance.now()-start;
   if(ms>=OPEN_AT&&ms<REVEAL_AT&&!fired.has(0)&&!pending.has(0)&&audioReady.current&&ms-lastCurtainAttempt>=900){
    lastCurtainAttempt=ms;pending.add(0);void playMedia(fx[0]).then(()=>{if(!disposed)fired.add(0);}).catch(()=>{}).finally(()=>pending.delete(0));
   }
   if(ms<REVEAL_AT||ms>=VOICE_RETRY_END||fired.has(1)||pending.has(1))return;
   const ctx=getShowAudioContext();
   if(ctx?.state==='running'&&voiceBuffer){
    try{const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=voiceBuffer;gain.gain.value=.8;source.connect(gain);gain.connect(ctx.destination);voiceSource=source;voiceGain=gain;source.onended=()=>{source.disconnect();gain.disconnect();if(voiceSource===source){voiceSource=null;voiceGain=null;}};source.start();fired.add(1);setBlocked(false);return;}catch{stopVoice();}
   }
   if(ctx&&!voiceBuffer)prepareVoice(ctx);
   if(ctx?.state==='running'&&loadingVoice)return;
   // A desktop/browser that permits media autoplay can still use the original clip.
   if(!audioReady.current||ms-lastVoiceAttempt<750)return;
   lastVoiceAttempt=ms;pending.add(1);void playMedia(fx[1]).then(()=>{if(!disposed){fired.add(1);setBlocked(false);}}).catch(()=>{}).finally(()=>pending.delete(1));
  };
  const attempt=()=>{
   if(disposed||handedOff.current||document.hidden||track.muted)return;
   if(!track.paused&&!track.ended){audioReady.current=true;playDue();return;}
   void playMedia(track).then(()=>{if(disposed&&!handedOff.current)track.pause();else if(!disposed){audioReady.current=true;setBlocked(false);playDue();}}).catch(()=>{if(!disposed)setBlocked(true);});
   playDue();
  };
  const unlock=(e:Event)=>{if((e.target as Element)?.closest?.('.royal-skip,.royal-sound'))return;if(!player&&!track.muted){const ctx=unlockShowAudio();if(ctx){prepareVoice(ctx);void ctx.resume().then(playDue).catch(()=>{});}if(continueLobby){preloadShowMusic();retryLobbyMusic(true);}}attempt();};
  retryIntroAudio.current=()=>{const ctx=unlockShowAudio();if(ctx){prepareVoice(ctx);void ctx.resume().then(playDue).catch(()=>{});}attempt();};
  const visibility=()=>{if(document.hidden){track.pause();fx.forEach(f=>f.pause());stopVoice();if(handedOff.current)setLobbyMusic(false);}else if(handedOff.current&&continueLobby){let enabled=!track.muted;try{enabled=enabled&&localStorage.getItem('mortplash-music-tv')!=='off';}catch{}setLobbyMusic(enabled);}else attempt();};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')finish();else unlock(e);};
  document.addEventListener('pointerdown',unlock);document.addEventListener('touchend',unlock);document.addEventListener('keydown',key);document.addEventListener('visibilitychange',visibility);attempt();
  const id=setInterval(()=>{const ms=performance.now()-start;playDue();if(ms>=FADE_AT&&!handedOff.current){handedOff.current=true;handoffIntroMusic(track,2.2,continueLobby);}setStage(ms<OPEN_AT?'studio':ms<REVEAL_AT?'opening':'reveal');if(ms>=INTRO_DURATION_MS)finish();},100);
  return()=>{disposed=true;controller.abort();retryIntroAudio.current=null;stopIntroVoice.current=null;stopVoice();fx.forEach(f=>{f.pause();f.removeAttribute('src');f.load();});effects.current=[];clearInterval(id);if(!handedOff.current)track.pause();if(audio.current===track)audio.current=null;document.removeEventListener('pointerdown',unlock);document.removeEventListener('touchend',unlock);document.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',visibility);};
 },[show]);
 function toggleSound(){if(!player){unlockShowAudio();if(continueLobby){preloadShowMusic();retryLobbyMusic();}}const value=blocked?false:!muted;setMuted(value);try{localStorage.setItem('mortplash-sound',value?'off':'on');}catch{}if(audio.current){audio.current.muted=value;if(value){setBlocked(false);setLobbyMusic(false);audio.current.pause();effects.current.forEach(f=>f.pause());stopIntroVoice.current?.();}effects.current.forEach(f=>f.muted=value);if(handedOff.current&&continueLobby){let enabled=!value;try{enabled=enabled&&localStorage.getItem('mortplash-music-tv')!=='off';}catch{}setLobbyMusic(enabled);setBlocked(false);}else if(!value)retryIntroAudio.current?.();}}
 if(!show)return <>{children}</>;
 return <section className="royal-intro royal-playing" data-stage={stage} data-motion-paused={motionPaused||undefined} role="dialog" aria-modal="true" aria-label={t('Mortplash-intro','Mortplash intro')}>
 <img className="royal-stage" src="/intro/royal-stage.webp" alt=""/>
 <div className="royal-beams" aria-hidden="true">{Array.from({length:6},(_,i)=><i key={i} style={{'--i':i} as React.CSSProperties}/>)}</div>
 <div className="royal-curtain royal-left"/><div className="royal-curtain royal-right"/>
 <div className="royal-studio"><StudioLogo/><p>{t('PRESENTERER','PRESENTS')}</p></div>
 <div className="royal-reveal"><AnimatedLogo/></div>{stage==='reveal'&&<CoinRain count={player?32:110} duration={6200}/>}
 <div className="royal-particles" aria-hidden="true">{Array.from({length:60},(_,i)=><i key={i} style={{'--x':(i*37)%100+'%','--delay':(i%20)*.11+'s','--drift':(i%2?1:-1)*(40+i%8*25)+'px','--c':['#ffdb79','#fff0c7','#d39aff','#55ddcf'][i%4]} as React.CSSProperties}/>)}</div>
 <button className="royal-sound" onClick={toggleSound} aria-pressed={!muted}>{muted||blocked?t('Slå på lyd','Enable sound'):t('Lyd på','Sound on')}</button>
 {blocked&&!muted&&<span className="royal-audio-hint">{t('Berør skjermen for lyd','Touch the screen for sound')}</span>}
 <button className="royal-skip" onClick={finish}>{t('Hopp over','Skip intro')} ›</button>
 </section>;
}

function StudioLogo(){
 const [fallback,setFallback]=useState(false);
 return <div className="studio-logo-motion">{fallback?<svg viewBox="22 32 1419 704" role="img" aria-label="Mort1 Productions"><image href="/intro/productions.webp" width="1500" height="750"/></svg>:<img className="studio-logo-approved" src="/intro/mort1-productions-d20.webp" alt="Mort1 Productions" onError={()=>setFallback(true)}/>}<span className="studio-logo-spark" aria-hidden="true"/></div>;
}
