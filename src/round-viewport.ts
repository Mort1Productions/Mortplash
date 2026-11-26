import {useLayoutEffect} from 'react';
// Fit the complete controller, including focused inputs, to the visual viewport.
// Dialogs retain their own scrolling; lobby and menus retain normal page scrolling.
export function useRoundViewport(active:boolean){
 useLayoutEffect(()=>{
  if(!active)return;
  const root=document.documentElement,shell=document.querySelector<HTMLElement>('.mort-app .mobile-shell');
  if(!shell)return;
  root.setAttribute('data-round-viewport','');

  const fit=()=>{
   const v=window.visualViewport,height=v?.height??innerHeight,width=v?.width??innerWidth;
   const scale=Math.min(1,(height-12)/Math.max(1,shell.scrollHeight),(width-12)/Math.max(1,shell.scrollWidth));
   shell.style.setProperty('--controller-scale',String(scale));
   shell.style.setProperty('--controller-top',`${(v?.offsetTop??0)+6}px`);
  };
  const resize=new ResizeObserver(fit);resize.observe(shell);
  const content=new MutationObserver(fit);content.observe(shell,{childList:true,subtree:true,characterData:true});
  window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);window.visualViewport?.addEventListener('scroll',fit);fit();
  return()=>{resize.disconnect();content.disconnect();window.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('scroll',fit);root.removeAttribute('data-round-viewport');shell.style.removeProperty('--controller-scale');shell.style.removeProperty('--controller-top');};
 },[active]);
}
