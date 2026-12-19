import {useEffect,useState,lazy,Suspense} from "react";
import {getDisplayMode,resolveDisplayMode} from "./browser-compat";
import {installTvRemote} from "./tv-remote";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LocaleProvider } from "./locale";
import {IntroGate} from "./royal-intro";
import "./royal-intro.css";
import MainMenu from './main-menu';
import Game from "./mortplash";
import HostPage from "./host-page";
const LearnParent=lazy(()=>import('./learn').then(m=>({default:m.LearnParent})));
const LearnPlayer=lazy(()=>import('./learn').then(m=>({default:m.LearnPlayer})));
import "./styles.css";
import "./avatar-styles.css";
import "./matchup-styles.css";
import "./clean-styles.css";

function App(){
 const readRoute=()=>{
  let path=location.pathname.replace(/\/$/, '')||'/',query=new URLSearchParams(location.search),changed=false;
  if(path==='/'&&query.has('room')){path='/play';changed=true;}
  if(path==='/screen'){path='/host';changed=true;}
  if(path==='/play'&&query.get('view')==='admin'){path='/host';query.delete('view');query.set('controls','1');changed=true;}
  if(changed){const search=query.toString();history.replaceState(null,'',path+(search?'?'+search:'')+location.hash);}
  return path+location.search;
 };
 const [route,setRoute]=useState(readRoute);
 useEffect(()=>{const update=()=>setRoute(readRoute());window.addEventListener('popstate',update);return()=>window.removeEventListener('popstate',update);},[]);
 const path=route.split('?')[0];
 const [display,setDisplay]=useState(getDisplayMode);
 useEffect(()=>{const update=()=>setDisplay(getDisplayMode());window.addEventListener('mortplash-display-mode',update);window.addEventListener('storage',update);return()=>{window.removeEventListener('mortplash-display-mode',update);window.removeEventListener('storage',update);};},[]);
 const smartTv=resolveDisplayMode(display,path,navigator.userAgent),host=path==='/host'||path==='/tv';
 useEffect(()=>{document.documentElement.toggleAttribute('data-smart-tv',smartTv);return()=>document.documentElement.removeAttribute('data-smart-tv');},[smartTv]);
 useEffect(()=>{if(smartTv&&host)return installTvRemote();},[smartTv,host]);
 return path==='/learn'?<Suspense fallback={<main className="mort-app loading-block">Loading Learn…</main>}><LearnParent key={route}/></Suspense>:path==='/learn/play'?<Suspense fallback={<main className="mort-app loading-block">Henter Learn…</main>}><LearnPlayer key={route}/></Suspense>:host?<HostPage key={route}/>:path==='/play'?<Game key={route}/>:smartTv?<MainMenu/>:<IntroGate oncePerSession continueLobby={false}><MainMenu/></IntroGate>;
}

createRoot(document.getElementById("root")!,{onUncaughtError:()=>{const failure=document.getElementById("mortplash-startup-failure");if(failure)failure.hidden=false;}}).render(
  <StrictMode><LocaleProvider><App/></LocaleProvider></StrictMode>
);

import './reveal-styles.css';

import './question-flow-styles.css';

import './party-styles.css';

import './polish-styles.css';

import "./remix-styles.css";

import "./studio-styles.css";

import './animated-logo.css';

import './player-screen.css';

import './show-layout.css';
import './todo-release.css';

import "./shiny-menus.css";

import './mortplash-identity.css';

import './create-game-layout.css';

import './calm-motion.css';

import './button-textures.css';

import './player-colours.css';

import './menu-classic-colours.css';

import './admin-panel.css';

import './smart-tv.css';

import './anticipation.css';

import './fullscreen.css';

import './lobby-room.css';
