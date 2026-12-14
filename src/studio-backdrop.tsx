import {useEffect,useState,type CSSProperties} from 'react';
import {HostLights} from './host-lights';
import {Mortcoin} from './mortcoins';
import {MessageCircle,Sparkles,HelpCircle} from 'lucide-react';
import type {State} from './game-types';
export function StudioBackdrop({state,lights=false}:{state:State|null;lights?:boolean}){
 const [motionPaused,setMotionPaused]=useState(()=>typeof document!=='undefined'&&document.hidden);
 useEffect(()=>{const update=()=>setMotionPaused(document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
 const phase=state?.room.phase??'lobby',scene=phase==='lobby'?'lounge':phase==='finished'?'stage':'quiz';
 const hues:Record<string,number>={t0:275,t1:42,t2:205,t3:280,t10:28,t11:352,t12:45,t13:160,t16:20,t17:150};
 return <div className="studio-backdrop" data-scene={scene} data-motion-paused={motionPaused||undefined} aria-hidden="true"><img src={'/backgrounds/'+scene+'.webp'} alt="" decoding="async"/><i/>{state?.room.theme&&state.room.theme!=='none'&&<div className="show-theme-wash" style={{'--theme-hue':hues[state.room.theme]??230} as CSSProperties}/>} {state&&phase==='lobby'&&<LobbyDecor mode={state.room.gameMode==='quiz'?'quiz':'classic'}/>} {lights&&<HostLights phase={phase}/>}</div>;
}

function LobbyDecor({mode}:{mode:'quiz'|'classic'}){
 return <div className="lobby-decor" data-mode={mode} aria-hidden="true">{Array.from({length:8},(_,i)=><span key={i} style={{'--decor-x':(i%2===0?5+(i%3)*8:95-(i%3)*8)+'%','--decor-y':(15+Math.floor(i/2)*22)+'%','--decor-delay':-(i*1.7)+'s','--decor-size':(25+i%3*12)+'px'} as CSSProperties}>{mode==='quiz'?(i%3===1?<HelpCircle/>:<Mortcoin/>):(i%3===1?<Sparkles/>:<MessageCircle/>)}</span>)}</div>;
}
