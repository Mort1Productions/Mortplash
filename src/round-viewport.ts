import {useLayoutEffect} from 'react';
// One fixed viewport, one scrollable content area. Never scale the text to fit.
export function useRoundViewport(active:boolean,screenKey:string){
 useLayoutEffect(()=>{
  if(!active)return;
  const root=document.documentElement;
  root.setAttribute('data-round-viewport','');
  const fit=()=>{
   const v=window.visualViewport,height=v?.height??innerHeight,width=v?.width??innerWidth;
   root.toggleAttribute('data-keyboard-compact',height<450);
   for(const [key,value] of Object.entries({top:v?.offsetTop??0,left:v?.offsetLeft??0,width,height}))root.style.setProperty('--visual-'+key,value+'px');
  };
  const v=window.visualViewport;
  window.addEventListener('resize',fit);v?.addEventListener('resize',fit);v?.addEventListener('scroll',fit);fit();
  return()=>{window.removeEventListener('resize',fit);v?.removeEventListener('resize',fit);v?.removeEventListener('scroll',fit);root.removeAttribute('data-round-viewport');root.removeAttribute('data-keyboard-compact');for(const key of ['height','width','top','left'])root.style.removeProperty('--visual-'+key);window.scrollTo(0,0);};
 },[active]);
 useScreenScrollReset(active,screenKey,'.mort-app .mobile-shell');
}
// Reset only on a screen identity change, not on a poll or resize.
export function useScreenScrollReset(active:boolean,screenKey:string,selector:string){
 useLayoutEffect(()=>{
  if(!active)return;
  const shell=document.querySelector<HTMLElement>(selector);
  if(!shell)return;
  // Release a previous question's focus before the browser repositions for its keyboard.
  const focused=document.activeElement;
  if(focused instanceof HTMLElement&&shell.contains(focused)&&focused.matches('input,textarea,[contenteditable="true"]'))focused.blur();
  shell.scrollTop=0;shell.scrollLeft=0;window.scrollTo(0,0);
  // iOS can apply an additional focus-related scroll after layout.
  const frame=requestAnimationFrame(()=>{shell.scrollTop=0;shell.scrollLeft=0;window.scrollTo(0,0);});
  return()=>cancelAnimationFrame(frame);
 },[active,screenKey,selector]);
}
