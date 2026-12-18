import {useLayoutEffect} from 'react';
import {watchMediaChange} from './browser-compat';

// Results have no text inputs. Fit the whole reveal to the visible browser area;
// only unusually long answers or large ties need the final uniform fit.
export function useResultViewport(active:boolean){
 useLayoutEffect(()=>{
  if(!active)return;
  const media=matchMedia('(max-width:900px)'),root=document.documentElement;
  let stop:(()=>void)|undefined;
  const update=()=>{
   stop?.();stop=undefined;
   if(!media.matches)return;
   const stage=document.querySelector<HTMLElement>('.tv-content,.mort-app>.mobile-shell>.room-screen');
   if(!stage)return;
   root.setAttribute('data-result-viewport','');window.scrollTo(0,0);
   const fit=()=>{
    const v=window.visualViewport,height=v?.height??innerHeight,width=v?.width??innerWidth;
    for(const [key,value] of Object.entries({top:v?.offsetTop??0,left:v?.offsetLeft??0,width,height}))root.style.setProperty('--result-'+key,value+'px');
    stage.style.setProperty('--result-scale',String(Math.min(1,(height-20)/Math.max(1,stage.scrollHeight), (width-20)/Math.max(1,stage.scrollWidth))));
   };
   const resize=new ResizeObserver(fit);resize.observe(stage);
   const content=new MutationObserver(fit);content.observe(stage,{childList:true,subtree:true,characterData:true});
   window.visualViewport?.addEventListener('resize',fit);window.visualViewport?.addEventListener('scroll',fit);window.addEventListener('resize',fit);fit();
   stop=()=>{resize.disconnect();content.disconnect();window.visualViewport?.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('scroll',fit);window.removeEventListener('resize',fit);root.removeAttribute('data-result-viewport');window.scrollTo(0,0);for(const key of ['top','left','width','height'])root.style.removeProperty('--result-'+key);stage.style.removeProperty('--result-scale');};
  };
  const unwatch=watchMediaChange(media,update);update();return()=>{stop?.();unwatch();};
 },[active]);
}
