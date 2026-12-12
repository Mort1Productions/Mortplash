import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {gameApi} from './game-api';
import {useLocale} from './locale';
import type {State} from './game-types';
import {CatPicture} from './cat-picture';
type Mini='panser'|'cat'|'hand'|'milk'|'shorts';
const names:Record<Mini,[string,string]>={panser:['PANZERBATALJONEN','PANZER BATTALION'],cat:['Sofakatten','Sofa cat'],hand:['Mortens venstre hånd',"Morten’s left hand"],milk:['Rød melk','Red milk'],shorts:['Short shorts','Short shorts']};
export function MiniScene({kind,hit,progress,target=80,variant=0}:{kind:Mini;hit:number;progress:number;target?:number;variant?:number}){
 const {t}=useLocale();
 if(kind==='cat')return <CatPicture/>;
 return <svg viewBox="0 0 380 230" aria-hidden="true">
 <defs><linearGradient id={'mini-'+kind} x2="0" y2="1"><stop stopColor="#34456c"/><stop offset="1" stopColor="#17223b"/></linearGradient></defs>
 <rect width="380" height="230" rx="24" fill={`url(#mini-${kind})`}/><ellipse cx="190" cy="211" rx="151" ry="10" fill="#0a1425" opacity=".6"/>
 {kind==='panser'&&<><path d="M69 143l25-72q9-18 29-18h134q20 0 29 18l25 72" fill="#f1f0e7" stroke="#121a2a" strokeWidth="5"/><path d="M106 75h168l15 48H92z" fill="#23324d" stroke="#8392a7" strokeWidth="3"/><g className={hit?'car-bounce':''} key={hit}><path d={hit?'M64 142Q110 128 148 164Q190 185 232 164Q272 129 316 142l9 55H55z':'M64 142Q190 123 316 142l9 55H55z'} fill="#fffdf3" stroke="#18253b" strokeWidth="5"/><path d="M73 159l42 10l-5 15l-39-9zm234 0l-42 10l5 15l39-9z" fill="#c5edff"/><path d="M131 177h118l-11 25h-96z" fill="#162139"/><rect x="157" y="193" width="66" height="14" rx="3" fill="#f8f7e8"/><text x="190" y="203" textAnchor="middle" fontSize="9" fill="#253350">SPLOSH</text></g><circle cx={90+target*2} cy="151" r="15" fill="#f4b43955" stroke="#ffdd8b" strokeWidth="2" strokeDasharray="4 3"/><g className={hit?'jeans-drop':''} key={'jeans'+hit} transform={hit?'translate(0 65)':'translate(0 -7)'}><path d="M142 7l-15 42q-11 26 8 40q20 16 55-2q35 18 55 2q19-14 8-40L238 7z" fill="#5184bd" stroke="#182c51" strokeWidth="5"/><path d="M190 11v66m-43-43l-6 23l27 7l8-24m57-6l6 23l-27 7l-8-24" fill="none" stroke="#acd0e8" strokeWidth="3"/><path d="M143 12h94" stroke="#c6a871" strokeWidth="7"/></g>{hit>0&&<text className="mini-impact" x="190" y="117" textAnchor="middle">{t('BULK!','DENT!')}</text>}</>}
 {kind==='hand'&&<><g key={'hand'+hit} transform={`translate(${progress*.8-35} 0)`} className={hit?'hand-clap':''}><path d="M34 208l26-54l-6-44q-1-13 10-11l16 29l-6-69q0-13 10-12l13 66l-2-87q1-13 11-10l8 93l7-82q3-11 13-6l-5 94l15-58q5-12 14-4l-10 82q-2 20-24 46l-14 27z" fill="#edb58d" stroke="#583e48" strokeWidth="4"/><path d="M20 213l27-54l76 36l-8 18" fill="#79ac8e" stroke="#26384b" strokeWidth="4"/></g><g transform="translate(380 0) scale(-1 1)"><path d="M34 208l26-54l-6-44q-1-13 10-11l16 29l-6-69q0-13 10-12l13 66l-2-87q1-13 11-10l8 93l7-82q3-11 13-6l-5 94l15-58q5-12 14-4l-10 82q-2 20-24 46l-14 27z" fill="#d89c78" stroke="#583e48" strokeWidth="4"/><path d="M20 213l27-54l76 36l-8 18" fill="#d78b71" stroke="#26384b" strokeWidth="4"/></g>{hit>0&&<text className="mini-impact" x="190" y="80" textAnchor="middle">{t('KLASK!','SLAP!')}</text>}</>}
 {kind==='milk'&&<><path d="M66 63l25-23h58l22 23v126H66z" fill="#e8d7ba" stroke="#473449" strokeWidth="4"/><path d="M66 81h105v87H66z" fill="#b9454f"/><path d="M91 40v23h80" fill="none" stroke="#b59d86" strokeWidth="3"/><text x="119" y="119" fill="#fff4dd" textAnchor="middle" fontSize="17" fontWeight="bold">RED</text><text x="119" y="141" fill="#fff4dd" textAnchor="middle" fontSize="17" fontWeight="bold">MILK</text><clipPath id="milk-glass"><path d={`M${219+(variant%3)*6} 67h${96-(variant%3)*12}l-11 127h-${74-(variant%3)*12}z`}/></clipPath><path d={`M${219+(variant%3)*6} 67h${96-(variant%3)*12}l-11 127h-${74-(variant%3)*12}z`} fill="#a1cbd5" fillOpacity=".15" stroke="#c7e1df" strokeWidth="4"/><rect x="218" y={194-Math.min(100,progress)*1.2} width="100" height="130" fill="#f5e9cd" clipPath="url(#milk-glass)"/><path d={`M217 ${194-target*1.2}h100`} stroke="#8bd6a6" strokeWidth="3" strokeDasharray="5 5"/><text x="267" y="38" textAnchor="middle" fill="#d5dfd7" fontSize="15">{progress>100?t('Oisann!','Oops!'):t('Fyll til streken','Fill to the line')}</text></>}
 {kind==='shorts'&&<><path d="M112 30h156l-9 169h-57l-12-86l-12 86h-57z" fill="#5481ba" stroke="#203553" strokeWidth="5"/><path d="M190 33v69m-69-53l7 25h31l8-29m92 4l-7 25h-31l-8-29" fill="none" stroke="#a2c0dc" strokeWidth="3"/><path d={`M117 ${70+target}h144`} stroke="#f2d994" strokeWidth="4" strokeDasharray="7 5"/>{hit>0&&<path key={'shorts'+hit} d="M116 126h146l-3 73h-57l-12-65l-12 65h-57z" fill="#263553" className="shorts-fall"/>}<g transform={`translate(${60+progress*2.6} ${70+target})`}><circle cx="-10" cy="-15" r="10" fill="none" stroke="#efb17d" strokeWidth="5"/><circle cx="-10" cy="15" r="10" fill="none" stroke="#efb17d" strokeWidth="5"/><path d="M-3-9L32 18M-3 9L32-18" stroke="#eceded" strokeWidth="5"/></g></>}
 </svg>;
}
export function MiniBreak({state}:{state:State}){
 const {t}=useLocale(),kind=state.me?.minigame??'cat';
 const [points,setPoints]=useState(state.me?.catPoints??0),[position,setPosition]=useState(0),[hit,setHit]=useState(0),[feedback,setFeedback]=useState(''),[pending,setPending]=useState(false),[pouring,setPouring]=useState(false);
 const origin=useRef(performance.now()),held=useRef<number|null>(null),last=useRef(0),mounted=useRef(true),requesting=useRef(false);
 const reduced=useRef(matchMedia('(prefers-reduced-motion: reduce)').matches);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>setPoints(p=>Math.max(p,state.me?.catPoints??0)),[state.me?.catPoints]);
 useEffect(()=>{let frame=0;const tick=()=>{if(!document.hidden){const now=performance.now();setPosition(kind==='milk'?(held.current===null?0:Math.min(115,(now-held.current)/18)):reduced.current?50:50+48*Math.sin((now-origin.current)/620));}frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[kind]);
 async function reward(){
  if(requesting.current||points>=20||Date.now()-last.current<400)return;
  requesting.current=true;last.current=Date.now();setPending(true);
  try{const result=await gameApi<{points:number}>('bonus',{expectedRound:state.room.round,minigame:kind},state.room.code);if(mounted.current){setPoints(p=>Math.max(p,result.points));setFeedback(t('Nydelig! +1','Lovely! +1'));}}
  catch{if(mounted.current)setFeedback(t('Prøv igjen om litt','Try again shortly'));}
  finally{requesting.current=false;if(mounted.current)setPending(false);}
 }
 function attempt(){
  if(pending)return;
  window.dispatchEvent(new CustomEvent('mortplash-mini',{detail:{kind}}));
  if(kind==='milk'){if(held.current===null){held.current=performance.now();setPouring(true);}else stopPour();return;}
  if(kind==='cat'){setHit(h=>h+1);void reward();return;}
  const good=Math.abs(position-50)<25;setHit(h=>h+1);if(good)void reward();else setFeedback(t('Nesten! Prøv igjen','Almost! Try again'));
 }
 function stopPour(){if(held.current===null)return;window.dispatchEvent(new CustomEvent('mortplash-mini',{detail:{kind:'milk'}}));const amount=(performance.now()-held.current)/18;held.current=null;setPouring(false);setHit(h=>h+1);if(amount>=68&&amount<=94)void reward();else setFeedback(amount>94?t('Det rant over!','Overflow!'):t('Litt mer melk!','A little more milk!'));}
 const instructions=kind==='cat'?t('Trykk for å klappe katten.','Tap to pet the cat.'):kind==='milk'?t('Hold knappen inne. Slipp når melken når streken.','Hold the button. Release when the milk reaches the line.'):t('Trykk når markøren er i det grønne feltet.','Tap when the marker enters the green zone.');
 const label=kind==='panser'?t('Slipp rumpa!','Drop it!'):kind==='hand'?t('High five!','High five!'):kind==='shorts'?t('Klipp!','Snip!'):kind==='milk'?t('Hell melk','Pour milk'):t('Kos med katten','Pet the cat');
 return <section className={'mini-break mini-'+kind} data-minigame={kind} aria-label={t(...names[kind])}><header><div><span className="eyebrow">{t('VENTEPAUSE','WHILE YOU WAIT')}</span><h2>{t(...names[kind])}</h2></div><strong aria-label={t(`${points} bonuspoeng av 20`,`${points} bonus points of 20`)}>+{points}<small>/20</small></strong></header>
 <div className={'mini-scene '+(hit?'mini-reacted':'')} style={{'--mini-tick':hit} as CSSProperties}><MiniScene kind={kind} hit={hit} progress={position}/>{kind==='cat'&&hit>0&&<span key={hit} className="cat-heart">♥</span>}</div>
 {!['cat','milk'].includes(kind)&&<div className="mini-meter" aria-hidden="true"><i/><b style={{left:position+'%'}}/></div>}
 <p className="mini-instructions">{points>=20?t('Full bonus! Spill videre bare for moro skyld.','Full bonus! Keep playing for fun.'):instructions}</p>
 <button type="button" className={'button primary mini-action '+(pouring?'mini-holding':'')} disabled={pending} onClick={kind==='milk'?e=>{if(e.detail===0)attempt();}:attempt} onPointerDown={kind==='milk'?e=>{e.currentTarget.setPointerCapture(e.pointerId);if(!pending&&held.current===null){held.current=performance.now();setPouring(true);}}:undefined} onPointerUp={kind==='milk'?stopPour:undefined} onPointerCancel={kind==='milk'?()=>{held.current=null;setPouring(false);}:undefined}>{pouring?t('Slipp ved streken!','Release at the line!'):label}</button>
 <p className="mini-feedback" role="status" aria-live="polite">{feedback}</p></section>;
}
