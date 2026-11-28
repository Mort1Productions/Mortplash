import {useState,useId} from 'react';
import {useLocale,type UiLanguage} from './locale';
import {Shuffle} from 'lucide-react';
import {FigureArt} from './avatar-art';
import {decodeFigure,encodeFigure,isAvatarId,randomFigure,SKINS,PART_NAMES,type Figure} from './avatar-model';
export {isAvatarId} from './avatar-model';
export function avatarName(_id:number|undefined,_slot:number,language:UiLanguage){return language==='nb'?'Egen figur':'Custom character';}
export function Avatar({id,slot=0,size=64}:{id?:number|null;slot?:number;size?:number}){
 const f=decodeFigure(id,slot),hue=['#ffbf59','#72dce0','#f89bbf','#bca6ff','#86d39d','#ff9c78'][f.skin];
 return <span className="mascot player-avatar custom-figure" data-avatar-id={id??slot%10} aria-hidden="true" style={{width:size,height:size}}><svg className="avatar-sparkles" viewBox="0 0 100 100" fill={hue}>{[[12,25],[89,35],[14,72],[86,77]].map(([x,y],i)=><path key={i} className="avatar-spark" style={{animationDelay:`${i*.6}s`}} transform={`translate(${x} ${y})`} d="M0-4L1-1L4 0L1 1L0 4L-1 1L-4 0L-1-1Z"/>)}</svg><FigureArt figure={f}/></span>;
}
export function AvatarPicker({value,onChange,disabled=false}:{value:number|null;onChange:(id:number)=>void;disabled?:boolean}){
 const uid=useId();const {language,t}=useLocale();const [part,setPart]=useState<keyof typeof PART_NAMES>('eyes');const f=decodeFigure(value),index=language==='nb'?0:1;
 const tabs=[['eyes','Øyne','Eyes'],['nose','Nese','Nose'],['mouth','Munn','Mouth'],['hair','Hår','Hair']] as const;
 const change=(key:keyof Figure,v:number)=>onChange(encodeFigure({...f,[key]:v}));
 return <fieldset className="avatar-fieldset figure-builder" disabled={disabled}><legend>{t('Lag din figur','Create your character')}</legend><div className="figure-preview"><Avatar id={value} size={180}/><button type="button" className="figure-random" onClick={()=>onChange(randomFigure())}><Shuffle size={17}/>{t('Tilfeldig','Random')}</button></div><div className="figure-skins" role="group" aria-label={t('Hudtone','Skin tone')}>{SKINS.map((skin,i)=><button type="button" key={skin} aria-label={t('Hudtone','Skin tone')+' '+(i+1)} aria-pressed={f.skin===i} onClick={()=>change('skin',i)} style={{background:skin}}/>)}</div><div className="figure-tabs" role="tablist" aria-label={t('Ansiktsdeler','Face parts')}>{tabs.map(([key,nb,en])=><button type="button" key={key} id={uid+'-tab-'+key} aria-controls={uid+'-parts'} tabIndex={part===key?0:-1} onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?3:(tabs.findIndex(x=>x[0]===part)+(e.key==='ArrowRight'?1:3))%4;setPart(tabs[n][0]);document.getElementById(uid+'-tab-'+tabs[n][0])?.focus();}}} role="tab" aria-selected={part===key} onClick={()=>setPart(key)}>{t(nb,en)}</button>)}</div><div className="figure-parts" role="tabpanel" id={uid+'-parts'} aria-labelledby={uid+'-tab-'+part}>{PART_NAMES[part].map((names,i)=><button type="button" className="figure-part" key={part+i} aria-label={names[index]} aria-pressed={value!==null&&f[part]===i} onClick={()=>change(part,i)}><FigureArt figure={{...f,[part]:i}} part={part} animated={false}/></button>)}</div></fieldset>;
}
