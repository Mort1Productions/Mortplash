import { useId } from "react";
import { useLocale, type UiLanguage } from "./locale";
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
export function getAvatar(id?: number | null, slot = 0) { return avatarOptions[isAvatarId(id) ? id : slot % avatarOptions.length]; }
const avatarNamesNb=["Originalen","Solbriller","Kongen","Piraten","Trollmannen","DJ-en","Pønkeren","Cowboyen","Romvesenet","Helten"];
export function avatarName(id: number | undefined,slot: number,language: UiLanguage){const a=getAvatar(id,slot);return language==="nb"?avatarNamesNb[a.id]:a.name;}
export function Avatar({ id, slot = 0, size = 64 }: { id?: number | null; slot?: number; size?: number }) {
  const avatar = getAvatar(id, slot);
  const cellWidth=1983/5,cellHeight=793/2;
  const x=(avatar.id%5)*cellWidth,y=Math.floor(avatar.id/5)*cellHeight;
  const hue=['#ffb94f','#73dcf4','#f6d462','#fc967d','#c7a1ff','#6fe6cf','#ff89c3','#e7b471','#aff087','#82aaff'][avatar.id];
  return <svg className="mascot player-avatar" data-avatar-id={avatar.id} width={size} height={size} viewBox={`${(avatar.id%5)*cellWidth} ${Math.floor(avatar.id/5)*cellHeight} ${cellWidth} ${cellHeight}`} aria-hidden="true" focusable="false" style={{overflow:'hidden'}}><g className="avatar-sparkles" fill={hue} style={{color:hue}}>{[[.13,.25],[.86,.29],[.12,.68],[.88,.71],[.49,.08],[.5,.89]].map(([px,py],i)=><g key={i} className="avatar-spark" style={{animationDelay:`${i*.5+avatar.id*.13}s`}} transform={`translate(${x+px*cellWidth} ${y+py*cellHeight})`}><path d="M0-15L4-4L15 0L4 4L0 15L-4 4L-15 0L-4-4Z"/><circle cx={i%2?17:-17} cy={i%2?-10:10} r="3" opacity=".5"/></g>)}</g><image href="/avatars/mort1-faces.png" width={1983} height={793}/></svg>;
}
export function AvatarPicker({ value, onChange, disabled = false }: { value: number | null; onChange: (id: number) => void; disabled?: boolean }) {
  const group = useId(); const {language,t}=useLocale();
  return <fieldset className="avatar-fieldset" disabled={disabled}><legend>{t("Velg figur","Choose avatar")}</legend><div className="avatar-grid">{avatarOptions.map(avatar => <label key={avatar.id} className={"avatar-choice" + (value === avatar.id ? " avatar-choice-selected" : "")} title={avatarName(avatar.id,0,language)}><input type="radio" name={group} value={avatar.id} aria-label={avatarName(avatar.id,0,language)} checked={value === avatar.id} onChange={() => onChange(avatar.id)} /><Avatar id={avatar.id} size={68} /><span className="avatar-choice-name">{avatarName(avatar.id,0,language)}</span>{value === avatar.id && <span className="avatar-choice-check" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>}</label>)}</div></fieldset>;
}
