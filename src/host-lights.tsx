import {useEffect,useState} from 'react';
import './host-layout.css';
export function HostLights({phase='lobby'}:{phase?:string}){
 const [paused,setPaused]=useState(document.hidden);
 useEffect(()=>{const update=()=>setPaused(document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
 return <div className="host-lights" data-light-phase={phase} data-paused={paused} aria-hidden="true"><span/><span/></div>;
}
