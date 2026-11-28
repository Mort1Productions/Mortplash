import { useId } from "react";
import { useLocale, type UiLanguage } from "./locale";
import {AvatarPortrait} from "./avatar-portrait";
import { Check } from "lucide-react";

export const avatarOptions = [
  { id: 0, key: "original", name: "The Original" },
  { id: 1, key: "cool", name: "Too Cool" },
  { id: 2, key: "royal", name: "The King" },
  { id: 3, key: "pirate", name: "The Pirate" },
  { id: 4, key: "wizard", name: "The Wizard" },
  { id: 5, key: "disco", name: "The DJ" },
  { id: 6, key: "punk", name: "The Punk" },
  { id: 7, key: "cowboy", name: "The Cowboy" },
  { id: 8, key: "cosmic", name: "The Alien" },
  { id: 9, key: "hero", name: "The Hero" },
] as const;
export const isAvatarId = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < avatarOptions.length;
// Existing rooms may still contain builder IDs. Show the same classic portrait
// on every device without rewriting the room or its players.
export function getAvatar(id?: number | null, slot = 0) {
  const n=typeof id==='number'&&Number.isSafeInteger(id)&&id>=0?id:slot;
  return avatarOptions[((n%avatarOptions.length)+avatarOptions.length)%avatarOptions.length];
}
const avatarNamesNb=["Originalen","Solbriller","Kongen","Piraten","Trollmannen","DJ-en","Pønkeren","Cowboyen","Romvesenet","Helten"];
export function avatarName(id: number | undefined,slot: number,language: UiLanguage){const a=getAvatar(id,slot);return language==="nb"?avatarNamesNb[a.id]:a.name;}
export function Avatar({ id, slot = 0, size = 64 }: { id?: number | null; slot?: number; size?: number }) {
  const avatar = getAvatar(id, slot);
  const hue=['#ffb94f','#73dcf4','#f6d462','#fc967d','#c7a1ff','#6fe6cf','#ff89c3','#e7b471','#aff087','#82aaff'][avatar.id];
  return <span className="mascot player-avatar" data-avatar-id={avatar.id} aria-hidden="true" style={{width:size,height:size}}><svg className="avatar-sparkles" viewBox="0 0 100 100" fill={hue} style={{color:hue}}>{[[13,25],[86,29],[12,68],[88,71],[49,8],[50,89]].map(([px,py],i)=><g key={i} className="avatar-spark" style={{animationDelay:`${i*.5+avatar.id*.13}s`}} transform={`translate(${px} ${py})`}><path d="M0-4L1-1L4 0L1 1L0 4L-1 1L-4 0L-1-1Z"/></g>)}</svg><AvatarPortrait id={avatar.id}/></span>;

}
export function AvatarPicker({ value, onChange, disabled = false }: { value: number | null; onChange: (id: number) => void; disabled?: boolean }) {
  const group = useId(); const {language,t}=useLocale();
  return <fieldset className="avatar-fieldset" disabled={disabled}><legend>{t("Velg figur","Choose avatar")}</legend>{value!==null&&<div className="avatar-selected-preview"><Avatar id={value} size={88}/><span>{avatarName(value,0,language)}</span></div>}<div className="avatar-grid">{avatarOptions.map(avatar => <label key={avatar.id} className={"avatar-choice" + (value === avatar.id ? " avatar-choice-selected" : "")}><input type="radio" name={group} value={avatar.id} aria-label={avatarName(avatar.id,0,language)} checked={value === avatar.id} onChange={() => onChange(avatar.id)} /><Avatar id={avatar.id} size={68} />{value === avatar.id && <span className="avatar-choice-check" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>}</label>)}</div></fieldset>;
}
