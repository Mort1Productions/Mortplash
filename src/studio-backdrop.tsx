import {HostLights} from './host-lights';
import type {State} from './game-types';
export function StudioBackdrop({state,lights=false}:{state:State|null;lights?:boolean}){
 const phase=state?.room.phase??'lobby',scene=phase==='lobby'?'lounge':['results','finished','mini','mini_results'].includes(phase)?'stage':'quiz';
 return <div className="studio-backdrop" data-scene={scene} aria-hidden="true"><img src={'/backgrounds/'+scene+'.webp'} alt="" decoding="async"/><i/>{lights&&<HostLights phase={phase}/>}</div>;
}
