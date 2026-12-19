import {useId,useState,useRef,useLayoutEffect} from 'react';
import {COIN_REWARD_MS,coinCount,coinArrival,coinNoise} from './mortcoin-timing';
import './mortcoins.css';


export function Mortcoin({className=''}:{className?:string}){
 const id=useId().replace(/:/g,'');
 return <svg className={'mortcoin '+className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
 <defs><linearGradient id={id+'rim'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff5ac"/><stop offset=".4" stopColor="#ffc83d"/><stop offset="1" stopColor="#a85a08"/></linearGradient><radialGradient id={id+'face'} cx=".32" cy=".25" r=".85"><stop stopColor="#fff19a"/><stop offset=".55" stopColor="#f7b522"/><stop offset="1" stopColor="#c5750b"/></radialGradient></defs>
 <circle cx="32" cy="34" r="28" fill="#82430b" stroke="#54290a" strokeWidth="2"/>
 <circle cx="32" cy="30" r="28" fill={'url(#'+id+'rim)'} stroke="#fff0a2" strokeWidth="1.5"/>
 <circle cx="32" cy="30" r="22" fill={'url(#'+id+'face)'} stroke="#ad6a0e" strokeWidth="2"/>
 <circle cx="32" cy="30" r="24.5" fill="none" stroke="#fff3a7" strokeWidth="1" strokeDasharray="2 3"/>
 <path d="M17 42V19h7l8 12 8-12h7v23h-7V30l-8 11-8-11v12z" fill="#98500b" transform="translate(0 2)"/>
 <path d="M17 42V19h7l8 12 8-12h7v23h-7V30l-8 11-8-11v12z" fill="#ffea81" stroke="#ffeeb1" strokeWidth=".7" strokeLinejoin="round"/>
 <path d="M11 20Q17 7 32 6" fill="none" stroke="#fffce0" strokeWidth="2.5" strokeLinecap="round"/>
 </svg>;
}

// One shared canvas per presentation surface, independent of React rerenders.
type Flight={anchor:HTMLSpanElement;start:number;count:number;final:boolean;compact:boolean;duration?:number;explode?:boolean};
type Layer={host:HTMLElement;canvas:HTMLCanvasElement;flights:Set<Flight>;raf:number};
const layers=new Map<HTMLElement,Layer>();
// A modal dialog is in the browser top layer. A body canvas can never appear
// above it, regardless of z-index. Keep one renderer per presentation surface.
function launchFlight(f:Flight){
 const host=f.anchor.closest('dialog')??document.body;
 let layer=layers.get(host);
 if(!layer){
  const canvas=document.createElement('canvas');canvas.className='mortcoin-flight-layer';canvas.setAttribute('aria-hidden','true');
  host.appendChild(canvas);
  layer={host,canvas,flights:new Set(),raf:0};layers.set(host,layer);
 }
 layer.flights.add(f);
 const current=layer;if(!current.raf)current.raf=requestAnimationFrame(()=>draw(current));
 return ()=>{current.flights.delete(f);if(!current.flights.size)stop(current);};
}
function coin(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,angle:number){
 const c=Math.cos(angle),s=Math.sin(angle),w=Math.max(.015,Math.abs(c)),depth=r*.26,offset=(c>=0?1:-1)*s*depth/2;
 ctx.save();ctx.translate(x,y);
 // Physical extrusion, fixed centre and smoothly changing visible face.
 for(let i=0;i<=5;i++){
  ctx.beginPath();ctx.ellipse(-Math.abs(s)*depth/2+i*Math.abs(s)*depth/5,0,r*w,r,0,0,Math.PI*2);
  ctx.fillStyle=i%2?'#c4810d':'#9b5408';ctx.fill();
 }
 ctx.translate(offset,0);ctx.scale(w,1);
 const g=ctx.createLinearGradient(-r,-r,r,r);g.addColorStop(0,'#fff9c5');g.addColorStop(.25,'#ffe16b');g.addColorStop(.48,'#fff4b0');g.addColorStop(.7,'#e8a01b');g.addColorStop(1,'#a95b08');
 ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#ffef9b';ctx.lineWidth=r*.055;ctx.stroke();
 const f=ctx.createRadialGradient(-r*.32,-r*.38,0,0,0,r*.85);f.addColorStop(0,'#fff2a4');f.addColorStop(.65,'#f5bd35');f.addColorStop(1,'#c17a0e');
 ctx.beginPath();ctx.arc(0,0,r*.78,0,Math.PI*2);ctx.fillStyle=f;ctx.fill();ctx.strokeStyle='#a76b0e';ctx.lineWidth=r*.055;ctx.stroke();
 ctx.beginPath();
 if(c>=0){const pts=[[-.52,.46],[-.52,-.46],[-.28,-.46],[0,-.04],[.28,-.46],[.52,-.46],[.52,.46],[.28,.46],[.28,-.05],[0,.34],[-.28,-.05],[-.28,.46]];pts.forEach(([a,b],i)=>i?ctx.lineTo(a*r,b*r):ctx.moveTo(a*r,b*r));}
 else{for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,q=r*(i%2?.25:.55);i?ctx.lineTo(Math.cos(a)*q,Math.sin(a)*q):ctx.moveTo(Math.cos(a)*q,Math.sin(a)*q);}}
 ctx.closePath();ctx.fillStyle='#ffe98d';ctx.strokeStyle='#a96508';ctx.lineWidth=r*.055;ctx.stroke();ctx.fill();
 ctx.beginPath();ctx.arc(0,0,r*.91,3.75,5.05);ctx.strokeStyle='#fffde0';ctx.lineWidth=r*.07;ctx.lineCap='round';ctx.stroke();ctx.restore();
}
function stop(layer:Layer){if(layer.raf)cancelAnimationFrame(layer.raf);layer.raf=0;layer.canvas.remove();if(layers.get(layer.host)===layer)layers.delete(layer.host);}
function draw(layer:Layer){
 layer.raf=0;const {canvas,flights}=layer;if(!flights.size||!canvas.isConnected){stop(layer);return;}
 const d=Math.min(devicePixelRatio||1,2),rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);}
 const ctx=canvas.getContext('2d');if(!ctx){stop(layer);return;}ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
 const now=Date.now();
 for(const f of flights){
  const elapsed=now-f.start,rewardMs=f.duration??COIN_REWARD_MS;if(elapsed>(f.explode?1000:rewardMs+500)||!f.anchor.isConnected){flights.delete(f);continue;}
  const box=(f.explode?f.anchor.parentElement?.querySelector('.counting-number')??f.anchor.parentElement:f.anchor.parentElement)?.getBoundingClientRect();if(!box||!box.width||document.hidden)continue;
  const x=box.left+box.width/2-rect.left,y=box.top+box.height/2-rect.top,lite=f.compact||w<701;
  if(f.explode){
   for(let i=0;i<f.count;i++){
    const t=(elapsed-(i%5)*12)/900;if(t<0||t>1)continue;
    const a=i*2.39996,dist=(lite?75:165)+(i%7)*(lite?13:32),travel=1-Math.pow(1-t,2);
    ctx.globalAlpha=Math.min(1,(1-t)*4);
    coin(ctx,x+Math.cos(a)*dist*travel,y+Math.sin(a)*dist*travel+100*t*t,(lite?7:12)+(i%3)*3,i*1.17+t*Math.PI*(2+i%3));
   }
   continue;
  }
  for(let i=0;i<f.count;i++){
   const arrival=coinArrival(i,f.count)*rewardMs,duration=Math.min(650+coinNoise(i,f.count,1)*720,arrival),t=(elapsed-arrival+duration)/duration;
   if(t<0||t>1)continue;
   const a=coinNoise(i,f.count,2)*Math.PI*2,dist=(lite?55:125)+coinNoise(i,f.count,3)*(lite?70:190);
   const dx=Math.max(22,Math.min(w-22,x+Math.cos(a)*dist))-x;
   const dy=Math.max(22,Math.min(h-22,f.final?y-180-(i%5)*25:y-Math.abs(Math.sin(a)*dist)-40))-y;
   const arc=Math.sin(Math.PI*t);ctx.globalAlpha=Math.min(1,t*8,(1-t)*8);
   coin(ctx,x+dx*arc,y+dy*arc,((lite?12:21)+(i%3)*3)*(.25+.85*arc),coinNoise(i,f.count,4)*6.28+t*Math.PI*(1.3+coinNoise(i,f.count,5)*4));
  }
 }
 ctx.globalAlpha=1;if(flights.size)layer.raf=requestAnimationFrame(()=>draw(layer));else stop(layer);
}
export function CoinBurst({points,startedAt,final=false,compact=false,steps,duration=COIN_REWARD_MS}:{points:number;startedAt?:number;final?:boolean;compact?:boolean;steps?:number;duration?:number}){
 const anchor=useRef<HTMLSpanElement>(null);
 const [epoch]=useState(()=>Date.now());const start=startedAt||epoch;
 useLayoutEffect(()=>{
  if(!anchor.current||points<=0||Date.now()-start>duration+500||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  return launchFlight({anchor:anchor.current,start,count:steps??coinCount(points),final,compact,duration});
 },[points,start,final,compact,steps,duration]);
 return <span ref={anchor} className="mortcoin-anchor" aria-hidden="true"/>;
}

/** A separate outward burst, tied to the reveal deadline rather than the score count-up. */
export function CoinExplosion({points,endsAt,compact=false,steps}:{points:number;endsAt?:number;compact?:boolean;steps?:number}){
 const anchor=useRef<HTMLSpanElement>(null);
 useLayoutEffect(()=>{
  if(!endsAt||points<=0||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const start=endsAt-1000;let removeFlight:(()=>void)|undefined;let number:Element|null|undefined;
  const launch=()=>{
   if(!anchor.current||Date.now()>=endsAt||document.hidden)return;
   number=anchor.current.parentElement?.querySelector('.counting-number');number?.classList.add('coin-number-explode');
   removeFlight=launchFlight({anchor:anchor.current,start,count:steps??Math.min(compact||innerWidth<701?28:72,Math.max(8,Math.round(Math.sqrt(points)*1.5))),final:false,compact,explode:true});
  };
  const timer=setTimeout(launch,Math.max(0,start-Date.now()));
  const restore=setTimeout(()=>number?.classList.remove('coin-number-explode'),Math.max(0,endsAt-Date.now())+50);
  return()=>{clearTimeout(timer);clearTimeout(restore);number?.classList.remove('coin-number-explode');removeFlight?.();};
 },[points,endsAt,compact,steps]);
 return <span ref={anchor} className="mortcoin-anchor" aria-hidden="true"/>;
}

// A pre-rendered rotation atlas keeps large intro showers inexpensive.
// Canvas is local to the interstitial: no body overflow or scroll changes.
export function CoinRain({count=80,duration=5000}:{count?:number;duration?:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useLayoutEffect(()=>{
  const canvas=ref.current;if(!canvas||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const size=80,frames=32,sprites=Array.from({length:frames},(_,i)=>{
   const sprite=document.createElement('canvas');sprite.width=sprite.height=size;
   const c=sprite.getContext('2d');if(c)coin(c,size/2,size/2,31,i/frames*Math.PI*2);return sprite;
  });
  const start=performance.now();let raf=0;
  const particles=Array.from({length:Math.min(count,innerWidth<701?36:150)},(_,i)=>({
   x:((i*67+17)%997)/997,delay:(i*137%1800),speed:0.48+(i%7)*.075,
   drift:((i%11)-5)*.018,angle:i*.73,spin:2.8+(i%6)*.4,scale:.45+(i%5)*.15
  }));
  const draw=(now:number)=>{
   const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height,d=Math.min(devicePixelRatio||1,2);
   if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);}
   ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
   const elapsed=now-start;if(elapsed>=duration)return;
   if(!document.hidden)for(const p of particles){
    const age=(elapsed-p.delay)/1000;if(age<0)continue;
    const t=(age*p.speed)%1.25;
    const x=w*(p.x+p.drift*t)+Math.sin(age*1.7+p.angle)*18,y=h*(t-.15);
    const r=(w<701?19:30)*p.scale,index=Math.floor((p.angle+age*p.spin)/(Math.PI*2)*frames)%frames;
    ctx.globalAlpha=Math.min(.86,(duration-elapsed)/550,age*4);
    ctx.drawImage(sprites[index],x-r,y-r,r*2,r*2);
   }
   ctx.globalAlpha=1;raf=requestAnimationFrame(draw);
  };
  raf=requestAnimationFrame(draw);return()=>cancelAnimationFrame(raf);
 },[count,duration]);
 return <canvas ref={ref} className="mortcoin-rain" aria-hidden="true"/>;
}
