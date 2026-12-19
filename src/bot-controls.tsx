import { Bot, Minus, Plus, Crown } from 'lucide-react';
import { useLocale } from './locale';
export function BotCountPicker({value,max=11,onChange,disabled=false,fill,compact=false}:{value:number;max?:number;onChange:(count:number)=>void;disabled?:boolean;fill?:()=>void;compact?:boolean}) {
  const {t}=useLocale();
  return <fieldset className={compact?"bot-picker compact-bot-picker":"bot-picker"} disabled={disabled}><legend><Bot size={16}/>{t('Mortbots','Mortbots')}</legend><div className="bot-stepper"><button type="button" aria-label={t('Færre Mortbots','Fewer Mortbots')} disabled={disabled||value<=0} onClick={()=>onChange(value-1)}><Minus size={18}/></button><output aria-live="polite">{value}</output><button type="button" aria-label={t('Flere Mortbots','More Mortbots')} disabled={disabled||value>=max} onClick={()=>onChange(value+1)}><Plus size={18}/></button></div>{fill && <button type="button" className="bot-fill" disabled={disabled} onClick={fill}>{t('Fyll opp til fire spillere','Fill to four players')}</button>}</fieldset>;
}
export function BotLabel(){return <small className="bot-label"><Bot size={11}/>MORTBOT</small>;}

export function PremiumLabel(){return <small className="bot-label premium-label"><Crown size={11}/>PREMIUM</small>;}
