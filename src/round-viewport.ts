import {useLayoutEffect} from 'react';
// Fit the complete controller, including focused inputs, to the visual viewport.
// The controller follows the visual viewport, including browser chrome and keyboard panning.
// Entry menus and host administration retain their normal scrolling.
export function useRoundViewport(active:boolean){
 useLayoutEffect(()=>{
  if(!active)return;
  const root=document.documentElement,shell=document.querySelector<HTMLElement>('.mort-app .mobile-shell');
  if(!shell)return;
  root.setAttribute('data-round-viewport','');
  const savedScroll=window.scrollY;window.scrollTo(0,0);

  const fit=()=>{
   const v=window.visualViewport,height=v?.height??innerHeight,width=v?.width??innerWidth;
   root.toggleAttribute('data-keyboard-compact',height<450);
   root.style.setProperty('--visual-top',(v?.offsetTop??0)+'px');
   root.style.setProperty('--visual-left',(v?.offsetLeft??0)+'px');
   root.style.setProperty('--visual-width',width+'px');
   root.style.setProperty('--visual-height',height+'px');
   const scale=Math.min(1,(height-12)/Math.max(1,shell.scrollHeight),width/Math.max(1,shell.scrollWidth));
   shell.style.setProperty('--controller-scale',String(scale));
   shell.style.setProperty('--controller-top','6px');
  };
  const resize=new ResizeObserver(fit);resize.observe(shell);
  const content=new MutationObserver(fit);content.observe(shell,{childList:true,subtree:true,characterData:true});
  window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);window.visualViewport?.addEventListener('scroll',fit);fit();
  return()=>{resize.disconnect();content.disconnect();window.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('scroll',fit);root.removeAttribute('data-round-viewport');root.removeAttribute('data-keyboard-compact');for(const key of ['height','width','top','left'])root.style.removeProperty('--visual-'+key);window.scrollTo(0,savedScroll);shell.style.removeProperty('--controller-scale');shell.style.removeProperty('--controller-top');};
 },[active]);
}
