const focusable='a[href],button,input,select,textarea,summary,[tabindex]';
const textEntry='input,textarea,select,[contenteditable="true"],[role="combobox"],[role="slider"],[role="listbox"]';
const directions:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
// Spatial navigation is deliberately limited to Smart TV host screens. Text
// inputs and browser-native activation keep their usual keyboard behavior.
export function installTvRemote(){
 const move=(event:KeyboardEvent)=>{
  const dir=directions[event.key];
  if(!dir||event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const focused=document.activeElement;
  if(focused instanceof Element&&focused.closest(textEntry))return;
  const root=document.querySelector('dialog[open]')||document;
  const items=Array.from(root.querySelectorAll<HTMLElement>(focusable)).filter(el=>
   el.tabIndex>=0&&!el.matches(':disabled,[aria-disabled="true"]')&&!el.closest('[hidden],[inert],[aria-hidden="true"]')&&
   el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible');
  if(!items.length)return;
  let next:HTMLElement|undefined;
  if(!focused||!items.includes(focused as HTMLElement)){next=items[0];}
  else{
   const from=focused.getBoundingClientRect(),x=from.left+from.width/2,y=from.top+from.height/2;
   let best=Infinity;
   for(const el of items){
    if(el===focused)continue;
    const to=el.getBoundingClientRect(),dx=to.left+to.width/2-x,dy=to.top+to.height/2-y;
    const forward=dx*dir[0]+dy*dir[1],across=Math.abs(dx*dir[1]-dy*dir[0]);
    if(forward<=1)continue;
    const score=forward+across*3;
    if(score<best){best=score;next=el;}
   }
  }
  if(next){event.preventDefault();next.focus();}
 };
 window.addEventListener('keydown',move);return()=>window.removeEventListener('keydown',move);
}
