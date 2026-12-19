import {KIDS_THEMES} from './kids-options';
import {watchMediaChange} from './browser-compat';
import {CoinRain} from './mortcoins';
import {useEffect,useMemo,useState} from 'react';
import {createPortal} from 'react-dom';
import allThemes from './theme-metadata.json';
import {ThemeBadge,themeName} from './theme-picker';
import {useLocale} from './locale';
import type {State} from './game-types';
import './theme-spin.css';
import {themeReelPosition} from './theme-reel';
export function ThemeSpin({state,clockOffset,allowedIds}:{state:State;clockOffset?:number;allowedIds?:readonly string[]}){
 const eligible=state.room.kidsMode?KIDS_THEMES:allowedIds;
 const themes=eligible?allThemes.filter(t=>(eligible as readonly string[]).includes(t.id)):allThemes;
 const {t}=useLocale(),[now,setNow]=useState(Date.now());
 const fallbackOffset=useMemo(()=>state.serverTime-Date.now(),[state.serverTime]);
 const offset=clockOffset??fallbackOffset;
 const left=Math.max(0,(state.room.deadline??0)-now-offset),elapsed=9000-left,landed=left<=3000;
 const selected=Math.max(0,themes.findIndex(x=>x.id===state.room.theme));
 const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
 useEffect(()=>{const m=matchMedia('(prefers-reduced-motion: reduce)'),change=()=>setReduced(m.matches);return watchMediaChange(m,change);},[]);
 const position=themeReelPosition(elapsed,themes.length,selected),whole=Math.floor(position),fraction=position-whole;
 const index=(landed||reduced)?selected:whole%themes.length;
 useEffect(()=>{const timer=setInterval(()=>{if(!document.hidden)setNow(Date.now());},1000/30);return()=>clearInterval(timer);},[]);
 useEffect(()=>{if(!document.hidden)window.dispatchEvent(new CustomEvent('mortplash-mini',{detail:{kind:landed?'spinReveal':'spinTick'}}));},[index,landed]);
 return createPortal(<section className={'theme-spin '+(landed?'spin-landed':'spin-rolling')} role="status" aria-label={t('Tema-trekning','Theme spin')}>
 {landed&&<CoinRain count={72} duration={2700}/>}<div className="spin-stage"><div className="spin-title" style={{backgroundPosition:'center bottom'}} role="img" aria-label={'THEME SPIN'}/>
 <div className="spin-machine"><div className="spin-window"><div className="spin-reel">{[-1,0,1,2].map(row=><div className="spin-cell" key={row} style={{transform:`translateY(${(row-((landed||reduced)?0:fraction))*100}%)`,opacity:Math.max(.25,1-Math.abs(row-((landed||reduced)?0:fraction))*.65)}}><ThemeBadge id={themes[(index+row+themes.length)%themes.length].id}/></div>)}</div></div><img className="spin-cabinet" src="/theme-spin/cabinet.webp" alt=""/><div className="spin-plaque">{landed?themeName(themes[selected].id):t('Hvilket tema blir det?','Which theme will it be?')}</div>{landed&&<div className="spin-confetti" aria-hidden="true">{Array.from({length:28},(_,i)=><i key={i} style={{left:(i*37%100)+'%',animationDelay:(i%6)*.1+'s',background:['#ffd364','#ec468b','#81e8df'][i%3]}}/>)}</div>}</div>
 <p aria-live="polite">{landed?(state.room.classicThemeRound===2||state.room.gameMode==='quiz'?t(`Runde ${state.room.round} · ${Math.ceil(left/1000)}…`,`Round ${state.room.round} · ${Math.ceil(left/1000)}…`):t(`Spillet starter om ${Math.ceil(left/1000)}…`,`Starting in ${Math.ceil(left/1000)}…`)):t('Trekker tema…','Drawing a theme…')}</p></div></section>,document.body);
}
