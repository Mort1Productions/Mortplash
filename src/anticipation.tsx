import {useEffect,useState} from 'react';
import type {State} from './game-types';
export const ANTICIPATION_MS=2000;
export function openingTime(state:State|null){
 const room=state?.room;
 return room&&(['write','vote'].includes(room.phase)||(room.gameMode==='quiz'&&room.phase==='setup'))?room.opensAt??0:0;
}
// A server clock, not a timer restarted on receipt or by a React remount.
export function useAnticipation(state:State|null,offset:number){
 const opensAt=openingTime(state);
 const [,setTick]=useState(0);
 const remaining=Math.max(0,opensAt-Date.now()-offset);
 useEffect(()=>{
  if(!opensAt||opensAt<=Date.now()+offset)return;
  const tick=()=>{setTick(x=>x+1);if(Date.now()+offset>=opensAt)clearInterval(interval);};
  const interval=setInterval(tick,50),end=setTimeout(tick,Math.max(0,opensAt-Date.now()-offset)+5);
  return()=>{clearInterval(interval);clearTimeout(end);};
 },[opensAt,offset]);
 return Math.min(ANTICIPATION_MS,remaining);
}
export function GetReady({remaining,compact=false}:{remaining:number;compact?:boolean}){
 const seconds=Math.max(1,Math.ceil(remaining/1000));
 return <div className={'get-ready'+(compact?' get-ready-compact':'')} role="status" aria-label="Get ready!">
  <div className="get-ready-clock" aria-hidden="true"><svg viewBox="0 0 120 120"><circle className="get-ready-track" cx="60" cy="60" r="51"/><circle className="get-ready-ring" cx="60" cy="60" r="51" pathLength="1" strokeDasharray={remaining/ANTICIPATION_MS+' 1'} transform="rotate(-90 60 60)"/></svg><b key={seconds}>{seconds}</b></div>
  <strong>GET READY!</strong>
 </div>;
}
