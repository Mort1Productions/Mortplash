import {CoinRain} from './mortcoins';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {AnimatedLogo} from './animated-logo';
import {Avatar} from './avatars';
import {ThemeSpin} from './theme-spin';
import {useLocale} from './locale';
import {GAME_START_MS,THEME_DRAW_MS} from './start-timing';
import type {State} from './game-types';
import './game-start.css';

export function GameStart({state}:{state:State}) {
 const {t}=useLocale();
 const [clock,setClock]=useState(()=>({now:Date.now(),offset:state.serverTime-Date.now()}));
 useEffect(()=>{if(document.hidden||(state.room.deadline??0)-state.serverTime<=THEME_DRAW_MS)return;try{if(localStorage.getItem('mortplash-sound')==='off')return;}catch{}const voice=new Audio('/intro/sfx/mortplash-announcer.mp3');voice.volume=.6;void voice.play().catch(()=>{});return()=>voice.pause();},[]);
 useEffect(()=>{const timer=setInterval(()=>setClock(c=>({...c,now:Date.now()})),50);return()=>clearInterval(timer);},[]);
 const left=Math.max(0,(state.room.deadline??0)-clock.now-clock.offset);
 // The last nine seconds retain the synchronized theme draw. Writing starts
 // only after the server finishes the entire cue, never behind this overlay.
 if(left<=THEME_DRAW_MS)return <ThemeSpin state={state} clockOffset={clock.offset}/>;
 const elapsed=GAME_START_MS-left,fade=left<THEME_DRAW_MS+1200;
 return createPortal(<section className={'game-start-screen'+(fade?' game-start-fading':'')} role="status" aria-label={t('Spillet starter','Game starting')}>
   <div className="game-start-lights" aria-hidden="true"/><CoinRain count={100} duration={5000}/>
   <div className="game-start-content"><AnimatedLogo/><h1>{t('Gjør deg klar!','Get ready!')}</h1>
   <div className="game-start-cast" aria-hidden="true">{state.players.slice(0,12).map(p=><Avatar key={p.id} id={p.avatarId} slot={p.slot} size={72}/>)}</div>
   <p>{t('Finn fram de morsomste svarene.','Bring your funniest answers.')}</p></div>
   <div className="game-start-progress" aria-hidden="true"><i style={{transform:`scaleX(${Math.min(1,Math.max(0,elapsed/(GAME_START_MS-THEME_DRAW_MS)))})`}}/></div>
 </section>,document.body);
}
