import {handoffIntroMusic,setLobbyMusic} from './lobby-music';
import {AnimatedLogo} from './animated-logo';
import {useEffect,useRef,useState} from 'react';
import {useLocale} from './locale';
export const INTRO_DURATION_MS=18000;
const OPEN_AT=3500,REVEAL_AT=7500,FADE_AT=15500;
export function IntroGate({children}:{children:React.ReactNode}){
 const {t}=useLocale();const [show,setShow]=useState(()=>{try{return location.pathname.startsWith('/host')&&!sessionStorage.getItem('mortplash-royal-seen')&&!new URLSearchParams(location.search).has('room')&&!location.pathname.startsWith('/screen')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}}),[stage,setStage]=useState('studio'),[muted,setMuted]=useState(false),[blocked,setBlocked]=useState(false);
 const audio=useRef<HTMLAudioElement|null>(null),effects=useRef<HTMLAudioElement[]>([]),audioReady=useRef(false),handedOff=useRef(false);
 const finish=()=>{if(!handedOff.current&&audio.current){handedOff.current=true;handoffIntroMusic(audio.current,1.8);}effects.current.forEach(f=>f.pause());try{sessionStorage.setItem('mortplash-royal-seen','1');}catch{}setShow(false);};
 useEffect(()=>{
  if(!show)return;
  try{sessionStorage.setItem('mortplash-royal-seen','1');localStorage.setItem('mortplash-sound','on');}catch{}
  handedOff.current=false;const start=performance.now(),track=new Audio('/music/mortplash-intro.mp3');audio.current=track;track.volume=.35;track.loop=false;track.autoplay=true;track.muted=muted;track.preload='auto';let disposed=false;audioReady.current=false;const fired=new Set<string>();const fx=[new Audio('/intro/sfx/curtain.mp3'),new Audio('/intro/sfx/logo.mp3')];effects.current=fx;fx.forEach(f=>{f.preload='auto';f.volume=.6;f.muted=muted;});
  const attempt=()=>{if(disposed||handedOff.current||document.hidden||track.muted)return;void track.play().then(()=>{if(disposed&&!handedOff.current)track.pause();else if(!disposed){audioReady.current=true;setBlocked(false);}}).catch(()=>{if(!disposed)setBlocked(true);});};
  const unlock=(e:Event)=>{if((e.target as Element)?.closest?.('.royal-skip,.royal-sound'))return;attempt();};
  const visibility=()=>{if(document.hidden){track.pause();fx.forEach(f=>f.pause());if(handedOff.current)setLobbyMusic(false);}else if(handedOff.current){let enabled=!track.muted;try{enabled=enabled&&localStorage.getItem('mortplash-music-phone')!=='off';}catch{}setLobbyMusic(enabled);}else attempt();};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')finish();else unlock(e);};
  document.addEventListener('pointerdown',unlock);document.addEventListener('keydown',key);document.addEventListener('visibilitychange',visibility);attempt();
  const id=setInterval(()=>{const ms=performance.now()-start;for(const [i,at] of [OPEN_AT,REVEAL_AT].entries()){if(ms>=at&&!fired.has(String(i))){fired.add(String(i));if(audioReady.current&&!track.muted&&!document.hidden)void fx[i].play().catch(()=>{});}}if(ms>=FADE_AT&&!handedOff.current){handedOff.current=true;handoffIntroMusic(track,2.2);}setStage(ms<OPEN_AT?'studio':ms<REVEAL_AT?'opening':'reveal');if(ms>=INTRO_DURATION_MS)finish();},100);
  return()=>{disposed=true;fx.forEach(f=>{f.pause();f.removeAttribute('src');f.load();});effects.current=[];clearInterval(id);if(!handedOff.current)track.pause();if(audio.current===track)audio.current=null;document.removeEventListener('pointerdown',unlock);document.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',visibility);};
 },[show]);
 function toggleSound(){const value=blocked?false:!muted;setMuted(value);try{localStorage.setItem('mortplash-sound',value?'off':'on');}catch{}if(audio.current){audio.current.muted=value;if(value)setLobbyMusic(false);effects.current.forEach(f=>f.muted=value);if(handedOff.current){let enabled=!value;try{enabled=enabled&&localStorage.getItem('mortplash-music-phone')!=='off';}catch{}setLobbyMusic(enabled);setBlocked(false);}else if(!value)void audio.current.play().then(()=>{audioReady.current=true;setBlocked(false);}).catch(()=>setBlocked(true));}}
 if(!show)return <>{children}</>;
 return <section className="royal-intro royal-playing" data-stage={stage} role="dialog" aria-modal="true" aria-label={t('Mortplash-intro','Mortplash intro')}>
 <img className="royal-stage" src="/intro/royal-stage.webp" alt=""/>
 <div className="royal-beams" aria-hidden="true">{Array.from({length:6},(_,i)=><i key={i} style={{'--i':i} as React.CSSProperties}/>)}</div>
 <div className="royal-curtain royal-left"/><div className="royal-curtain royal-right"/>
 <div className="royal-studio"><img src="/intro/productions.webp" alt="Mort1 Productions"/><p>{t('PRESENTERER','PRESENTS')}</p></div>
 <div className="royal-reveal"><AnimatedLogo/></div>
 <div className="royal-particles" aria-hidden="true">{Array.from({length:60},(_,i)=><i key={i} style={{'--x':(i*37)%100+'%','--delay':(i%20)*.11+'s','--drift':(i%2?1:-1)*(40+i%8*25)+'px','--c':['#ffdb79','#fff0c7','#d39aff','#55ddcf'][i%4]} as React.CSSProperties}/>)}</div>
 <button className="royal-sound" onClick={toggleSound} aria-pressed={!muted}>{muted||blocked?t('Slå på lyd','Enable sound'):t('Lyd på','Sound on')}</button>
 {blocked&&!muted&&<span className="royal-audio-hint">{t('Berør skjermen for lyd','Touch the screen for sound')}</span>}
 <button className="royal-skip" onClick={finish}>{t('Hopp over','Skip intro')} ›</button>
 </section>;
}
