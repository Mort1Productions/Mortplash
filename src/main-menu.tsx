import {FullscreenControl} from './fullscreen';
import {useEffect} from 'react';
import {Gamepad2,Monitor,ArrowRight} from 'lucide-react';
import {AnimatedLogo} from './animated-logo';
import {StudioBackdrop} from './studio-backdrop';
import {useLocale} from './locale';
import {SoundControl,useGameSound} from './game-sound';
import {Version} from './version';
import {navigate} from './navigation';
import './main-menu.css';
export default function MainMenu(){
 useEffect(()=>{const update=()=>document.documentElement.toggleAttribute('data-motion-paused',document.hidden);update();document.addEventListener('visibilitychange',update);return()=>{document.removeEventListener('visibilitychange',update);document.documentElement.removeAttribute('data-motion-paused');};},[]);
 const {t}=useLocale(),sound=useGameSound(null,{preGame:true,silent:true});
 const cards=[{href:'/play',icon:Gamepad2,title:t('Spill Mortplash','Play Mortplash'),text:t('Bli med med romkode.','Join with a room code.'),primary:true},{href:'/host',icon:Monitor,title:t('Start et spill','Host a game'),text:t('Opprett og administrer rom.','Create and manage rooms.')}];
 return <main className="mort-app main-menu"><StudioBackdrop state={null}/><div className="ambient-gradient" aria-hidden="true"/><div className="main-menu-shell"><header><AnimatedLogo/><Version/></header><nav className="main-menu-cards" aria-label={t('Hovedmeny','Main menu')}>{cards.map(({href,icon:Icon,title,text,primary})=><a className={'main-menu-card'+(primary?' menu-play':' menu-host')} key={href} href={href} onClick={e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();navigate(href);}}><Icon size={28}/><div><h1>{title}</h1><p>{text}</p></div><ArrowRight size={23}/></a>)}</nav><div className="main-menu-tools"><a className="mortmas-link" href="/mortmas/" aria-label={t('Se julefilmen Merry Mortmas','Watch the Merry Mortmas special')}><span aria-hidden="true">🎄</span> Merry Mortmas! <span aria-hidden="true">▶</span></a><FullscreenControl/></div></div></main>;
}
