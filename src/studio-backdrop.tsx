import {useEffect,useState,type CSSProperties} from 'react';
import {HostLights} from './host-lights';
import {Mortcoin} from './mortcoins';
import {MessageCircle,Sparkles,HelpCircle,BookOpen,Calculator,GraduationCap,Languages} from 'lucide-react';
import type {State} from './game-types';
export function StudioBackdrop({state,lights=false,menuMode='mixed'}:{state:State|null;lights?:boolean;menuMode?:'classic'|'quiz'|'mixed'}){
 const [motionPaused,setMotionPaused]=useState(()=>typeof document!=='undefined'&&document.hidden);
 useEffect(()=>{const update=()=>setMotionPaused(document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
 const phase=state?.room.phase??'lobby',scene=phase==='lobby'?'lounge':phase==='finished'?'stage':'quiz';
 const lobbyMode=state?(state.room.gameMode==='quiz'?'quiz':'classic'):menuMode;
 const hues:Record<string,number>={t0:275,t1:42,t2:205,t3:280,t10:28,t11:352,t12:45,t13:160,t16:20,t17:150};
 return <div className="studio-backdrop" data-scene={scene} data-lobby-mode={phase==='lobby'?lobbyMode:undefined} data-motion-paused={motionPaused||undefined} aria-hidden="true"><img src={'/backgrounds/'+scene+'.webp'} alt="" decoding="async"/><i/>{state?.room.theme&&state.room.theme!=='none'&&<div className="show-theme-wash" style={{'--theme-hue':hues[state.room.theme]??230} as CSSProperties}/>} {phase==='lobby'&&<><div className="lobby-wash" data-mode="quiz"/><div className="lobby-wash" data-mode="learn"/>{(['classic','quiz','learn','mixed'] as const).map(mode=><LobbyDecor key={mode} mode={mode}/>)}</>} {lights&&<HostLights phase={phase}/>}</div>;
}

function LobbyDecor({mode}:{mode:'quiz'|'classic'|'mixed'|'learn'}){
 return <div className="lobby-decor" data-mode={mode} aria-hidden="true">{Array.from({length:8},(_,i)=><span key={i} style={{'--decor-x':(i%2===0?7+(i%3)*6:88-(i%3)*6)+'%','--decor-y':(15+Math.floor(i/2)*22)+'%','--decor-delay':-(i*1.7)+'s','--decor-size':(40+i%3*17)+'px'} as CSSProperties}>{mode==='learn'?[<Calculator/>,<BookOpen/>,<Languages/>,<GraduationCap/>][i%4]:(mode==='quiz'||(mode==='mixed'&&i%2===0))?(i%3===1?<HelpCircle/>:<Mortcoin/>):(i%3===1?<Sparkles/>:<MessageCircle/>)}</span>)}</div>;
}
