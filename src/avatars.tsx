import { useId, useState, useEffect, useRef, type CSSProperties } from "react";
import {avatarRewardArrival} from './mortcoin-timing';
import {playerColour} from './player-colours';
import { useLocale, type UiLanguage } from "./locale";
import {AvatarPortrait} from "./avatar-portrait";
import { Check } from "lucide-react";

import {getAvatar,isAvatarId,pickAvatarOptions} from './avatar-catalog';
export {avatarOptions,getAvatar,isAvatarId} from './avatar-catalog';
export function avatarName(id: number | undefined,slot: number,language: UiLanguage){const a=getAvatar(id,slot);return language==="nb"?a.nb:a.name;}
export function Avatar({ id, slot, size = 64, premium=false,rewardAt,rewardSteps=0,highlighted=false }: { id?: number | null; slot?: number; size?: number;premium?:boolean;rewardAt?:number;rewardSteps?:number;highlighted?:boolean }) {
  const avatar = getAvatar(id, slot??0);
  const root=useRef<HTMLSpanElement>(null),burst=useRef<HTMLSpanElement>(null);
  const pulse=useRef<Animation|null>(null);
  function flash(){
    const el=burst.current;if(!el||document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches||typeof el.animate!=='function')return;
    pulse.current?.cancel();pulse.current=el.animate([{transform:'scale(1)',opacity:.82},{transform:'scale(1.24)',opacity:1,offset:.32},{transform:'scale(1.08)',opacity:1,offset:.55},{transform:'scale(1)',opacity:.82}],{duration:760,easing:'cubic-bezier(.18,.7,.24,1)'});
  }
  useEffect(()=>{if(highlighted)flash();},[highlighted]);
  useEffect(()=>{const stop=()=>{if(document.hidden)pulse.current?.cancel();};document.addEventListener('visibilitychange',stop);return()=>{pulse.current?.cancel();document.removeEventListener('visibilitychange',stop);};},[]);
  const played=useRef<number|null>(null);
  useEffect(()=>{
    const arrival=avatarRewardArrival(rewardSteps);
    if(!rewardAt||arrival===null||played.current===rewardAt||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const at=rewardAt+arrival;
    if(Date.now()>at+150)return;
    let animation:Animation|undefined;
    const jump=()=>{
      if(document.hidden||Date.now()>at+150||!root.current||typeof root.current.animate!=='function')return;
      played.current=rewardAt;
      flash();
      animation=root.current.animate([{transform:'translateY(0) rotate(0)'},{transform:'translateY(-7px) rotate(-3deg)',offset:.42},{transform:'translateY(0) rotate(0)'}],{duration:320,easing:'ease-in-out'});
    };
    const timer=setTimeout(jump,Math.max(0,at-Date.now()));
    const visibility=()=>{if(document.hidden){clearTimeout(timer);animation?.cancel();}};
    document.addEventListener('visibilitychange',visibility);
    return()=>{clearTimeout(timer);animation?.cancel();document.removeEventListener('visibilitychange',visibility);};
  },[rewardAt,rewardSteps]);
  const hue=['#ffb94f','#73dcf4','#f6d462','#fc967d','#c7a1ff','#6fe6cf','#ff89c3','#e7b471','#aff087','#82aaff'][avatar.id%10];
  return <span ref={root} className="mascot player-avatar" data-avatar-id={avatar.id} data-premium={premium||undefined} aria-hidden="true" style={{width:size,height:size,...playerColour(slot),'--avatar-hue':hue,'--avatar-wobble-delay':-(avatar.id%13)*.71+'s','--burst-delay':-(avatar.id%12)*1.3+'s'} as CSSProperties}><span ref={burst} className="avatar-lightburst"/><svg className="avatar-sparkles" viewBox="0 0 100 100" fill={hue} style={{color:hue}}>{[[13,25],[86,29],[12,68],[88,71],[49,8],[50,89]].map(([px,py],i)=><g key={i} className="avatar-spark" style={{animationDelay:`${i*.5+(avatar.id%10)*.13}s`}} transform={`translate(${px} ${py})`}><path d="M0-4L1-1L4 0L1 1L0 4L-1 1L-4 0L-1-1Z"/></g>)}</svg><AvatarPortrait id={avatar.id}/></span>;

}
export function AvatarPicker({ value, onChange, disabled = false }: { value: number | null; onChange: (id: number) => void; disabled?: boolean }) {
  const group = useId(); const {language,t}=useLocale();
  const [choices,setChoices]=useState(()=>pickAvatarOptions(value));
  // Saved selections may arrive after mount; pin them once, then keep the
  // eight choices stable through selection, typing and live room updates.
  useEffect(()=>{if(isAvatarId(value))setChoices(current=>current.some(a=>a.id===value)?current:[...current.slice(0,7),getAvatar(value)]);},[value]);
  return <fieldset className="avatar-fieldset" disabled={disabled}><legend>{t("Velg figur","Choose avatar")}</legend><div className="avatar-grid">{choices.map(avatar => <label key={avatar.id} className={"avatar-choice" + (value === avatar.id ? " avatar-choice-selected" : "")}><input type="radio" name={group} value={avatar.id} aria-label={avatarName(avatar.id,0,language)} checked={value === avatar.id} onChange={() => onChange(avatar.id)} /><Avatar id={avatar.id} size={68} />{value === avatar.id && <span className="avatar-choice-check" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>}</label>)}</div></fieldset>;
}
