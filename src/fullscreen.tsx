import {useEffect,useRef,useState} from 'react';
import {Maximize,Minimize} from 'lucide-react';

type WebkitDocument=Document&{webkitFullscreenElement?:Element|null;webkitFullscreenEnabled?:boolean;webkitExitFullscreen?:()=>void|Promise<void>};
type WebkitElement=HTMLElement&{webkitRequestFullscreen?:()=>void|Promise<void>};
const doc=()=>document as WebkitDocument;
const root=()=>document.documentElement as WebkitElement;
function active(){return !!(doc().fullscreenElement||doc().webkitFullscreenElement);}
function supported(){
 return (document.fullscreenEnabled&&typeof root().requestFullscreen==='function')||
  (doc().webkitFullscreenEnabled&&typeof root().webkitRequestFullscreen==='function');
}
function mobileApple(){return /iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}

/** Uses the browser capability only on an explicit tap; never changes game state. */
export function FullscreenControl({iconOnly=false,className=''}:{iconOnly?:boolean;className?:string}){
 const [full,setFull]=useState(active),[message,setMessage]=useState('');
 const available=supported(),pending=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 useEffect(()=>{
  const changed=()=>{clearTimeout(pending.current);setFull(active());setMessage('');};
  const error=()=>{clearTimeout(pending.current);setMessage('Fullscreen is unavailable right now.');};
  document.addEventListener('fullscreenchange',changed);
  document.addEventListener('webkitfullscreenchange',changed);
  document.addEventListener('fullscreenerror',error);document.addEventListener('webkitfullscreenerror',error);
  return()=>{clearTimeout(pending.current);document.removeEventListener('fullscreenchange',changed);document.removeEventListener('webkitfullscreenchange',changed);document.removeEventListener('fullscreenerror',error);document.removeEventListener('webkitfullscreenerror',error);};
 },[]);
 const label=full?'Exit fullscreen':available?'Fullscreen':'Fullscreen help';
 async function toggle(){
  if(!available&&!full){setMessage(m=>m?'':mobileApple()?'This browser cannot enter fullscreen. In Safari, use Share → Add to Home Screen for an app-like display.':'Fullscreen is unavailable in this browser.');return;}
  setMessage('');clearTimeout(pending.current);
  const before=active();
  pending.current=setTimeout(()=>{if(active()===before)setMessage('Fullscreen is unavailable right now.');else setFull(active());},1500);
  try{
   if(active()){
    if(document.fullscreenElement&&document.exitFullscreen)await document.exitFullscreen();
    else await doc().webkitExitFullscreen?.();
   }else if(document.fullscreenEnabled&&root().requestFullscreen)await root().requestFullscreen();
   else await root().webkitRequestFullscreen?.();
   setFull(active());
  }catch{clearTimeout(pending.current);setMessage('Fullscreen is unavailable right now.');}
 }
 const Icon=full?Minimize:Maximize;
 return <div className={'fullscreen-control '+className}><button type="button" className={iconOnly?'fullscreen-icon':'sound-control'} onClick={()=>void toggle()} aria-label={label} title={label} aria-pressed={available?full:undefined}><Icon size={18}/>{!iconOnly&&<span>{label}</span>}</button>{message&&<span className="fullscreen-help" role="status">{message}</span>}</div>;
}
