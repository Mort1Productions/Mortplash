import type {CSSProperties} from 'react';
import {HostLights} from './host-lights';
import type {State} from './game-types';
export function StudioBackdrop({state,lights=false}:{state:State|null;lights?:boolean}){
 const phase=state?.room.phase??'lobby',scene=phase==='lobby'?'lounge':['results','finished','mini','mini_results'].includes(phase)?'stage':'quiz';
 const hues:Record<string,number>={t0:275,t1:42,t2:205,t3:280,t10:28,t11:352,t12:45,t13:160,t16:20,t17:150};
 return <div className="studio-backdrop" data-scene={scene} aria-hidden="true"><img src={'/backgrounds/'+scene+'.webp'} alt="" decoding="async"/><i/>{state?.room.theme&&state.room.theme!=='none'&&<div className="show-theme-wash" style={{'--theme-hue':hues[state.room.theme]??230} as CSSProperties}/>} {lights&&<HostLights phase={phase}/>}</div>;
}
