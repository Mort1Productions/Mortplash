import {useId} from 'react';
import {EnglishThemeArt,hasEnglishThemeArt} from './english-theme-art';
import themes from './theme-metadata.json';
import bounds from './logo-bounds.json';
import {useLocale} from './locale';
const english=['Harry Potter','The Lord of the Rings','Star Wars','Dungeons & Dragons','Gaming','Pokémon','Superheroes','Science Fiction','Fantasy','Horror Movies','Halloween','Christmas','Easter','School','The Office','Norwegian Everyday Life','Viking Age','Conspiracies','Internet & Memes','Mortplash Universe','Denmark'];
export function themeName(id?:string){const index=themes.findIndex(t=>t.id===id);return english[index]??'';}
export function ThemeBadge({id}:{id?:string}){const clip='theme-'+useId().replace(/:/g,'');const theme=themes.find(t=>t.id===id);if(!theme)return null;if(hasEnglishThemeArt(theme.id))return <EnglishThemeArt id={theme.id} name={themeName(id)}/>;const crop=bounds.themes[theme.id as keyof typeof bounds.themes];return <svg className="theme-logo" data-theme-art="en" data-theme={theme.id} viewBox={crop.box.join(' ')} role="img" aria-label={themeName(id)} preserveAspectRatio="xMidYMid meet"><defs><clipPath id={clip}><rect x={crop.box[0]} y={crop.box[1]} width={crop.box[2]} height={crop.box[3]}/></clipPath></defs><image clipPath={`url(#${clip})`} href={'/themes/atlas'+theme.atlas+'.webp'} width={crop.width} height={crop.height}/></svg>;}

export function ThemePicker({value,onChange,disabled,name='game-theme',preview=true}:{value:string;onChange:(v:string)=>void;disabled?:boolean;name?:string;preview?:boolean}){const {t}=useLocale();return <div className="theme-picker"><label htmlFor={name}>{t('Tema','Theme')}</label><select id={name} value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}><option value="none">{t('Vanlig Mortplash','Classic Mortplash')}</option>{themes.map(t=><option key={t.id} value={t.id}>{themeName(t.id)}</option>)}</select>{preview&&<ThemeBadge id={value}/>}</div>;}
