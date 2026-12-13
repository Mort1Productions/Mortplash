import {createPortal} from 'react-dom';
import {useEffect,useState,useId,useRef,type CSSProperties} from 'react';
import atlas from './logo-atlas.json';
import bounds from './logo-bounds.json';
import {Swords,Users,PenLine,Link,PackageSearch,Undo2,MessageCircle,Layers} from 'lucide-react';
import type {State} from './game-types';
export const ROUND_TITLES:Record<string,[string,string,string,string]>={
 duel:['DUELL','DUEL','To svar. Velg det morsomste.','Two answers. Choose the funniest.'],
 all:['ALLE MOT ALLE','ALL AGAINST ALL','Alle svarer. Stem på to favoritter.','Everyone answers. Vote for two favourites.'],
 rewrite:['SKRIV DET OM!','REWRITE IT!','Et gammelt svar får et nytt liv.','Give an old answer a new life.'],
 partners:['HEMMELIGE PARTNERE','SECRET PARTNERS','Skriv starten. En hemmelig partner avslutter vitsen.','Write the setup. A secret partner finishes the joke.'],
 smuggle:['ORDSMUGLING','WORD SMUGGLING','Snik det hemmelige ordet inn i svaret.','Sneak your secret word into your answer.'],
 comeback:['COMEBACK','COMEBACK','Sisteplassen lager spørsmålet og velger finalistene.','Last place writes the question and picks the finalists.'],
 reverse:['SVAR FØRST!','ANSWERS FIRST!','Skriv svaret. Oppdag spørsmålet etterpå.','Write the answer. Discover the question afterwards.'],
 finale:['TRIPPELFINALE','TRIPLE FINALE','Tre svar. Ett siste oppgjør.','Three answers. One final showdown.'],
 panser:['PANZERBATALJONEN','PANZER BATTALION','Slipp rumpa på målet. Lag den perfekte bulken.','Drop onto the target. Make the perfect dent.'],
 cat:['SOFAKATTEN','SOFA CAT','Kos der katten ber om det. Hold purrerekken i gang.','Pet the requested spot. Keep the purr streak going.'],
 hand:['MORTENS VENSTRE HÅND',"MORTEN’S LEFT HAND",'Treff hånda til rett tid.','Meet the hand at exactly the right moment.'],
 milk:['RØD MELK','RED MILK','Hold for å helle. Slipp ved streken.','Hold to pour. Release at the line.'],
 shorts:['SHORT SHORTS','SHORT SHORTS','Klipp på streken. Kortere er ikke alltid bedre.','Cut on the line. Shorter is not always better.'],
 bonus:['BONUSRUNDE','BONUS ROUND','',''],max:['MAKSPOENG!','MAX SCORE!','',''],time:['TIDEN ER UTE!',"TIME’S UP!",'',''],winner:['RUNDEVINNER','ROUND WINNER','',''],tie:['UAVGJORT!',"IT’S A TIE!",'',''],champion:['SPILLETS VINNER','GAME WINNER','','']
};
export function RoundTitle({kind='duel',nb=false,small=false}:{kind?:string;nb?:boolean;small?:boolean}){
 const row=ROUND_TITLES[kind]??ROUND_TITLES.duel;
 const sprite=atlas[(kind+':en') as keyof typeof atlas]??atlas['duel:en'];
 const key=(kind+':en') as keyof typeof bounds.rounds;
 const [x,y,w,h]=bounds.rounds[key]??sprite.box,id='logo-'+useId().replace(/:/g,'');
 return <div className={`round-title artwork-logo title-${kind} ${small?'title-small':''}`} data-title={kind} style={{'--logo-ratio':w/h} as CSSProperties}><svg viewBox={`${x} ${y} ${w} ${h}`} width={w} height={h} role="img" aria-label={row[1]} focusable="false"><defs><clipPath id={id}><rect x={x} y={y} width={w} height={h}/></clipPath></defs><image clipPath={`url(#${id})`} href={'/round-logos/'+sprite.atlas+'.webp'} width={sprite.width} height={sprite.height}/></svg></div>;

}
export function RoundLabel({kind='duel',nb=true}:{kind?:string;nb?:boolean}){const icons:Record<string,typeof Swords>={duel:Swords,all:Users,rewrite:PenLine,partners:Link,smuggle:PackageSearch,comeback:Undo2,reverse:MessageCircle,finale:Layers};const Icon=icons[kind]??Swords;return <span className="round-label"><Icon size={18} aria-hidden="true"/><span>{(ROUND_TITLES[kind]??ROUND_TITLES.duel)[1]}</span></span>;}
export function RoundBrand({state,presentationOnly=false}:{state:State;presentationOnly?:boolean}){
 const kind=state.room.roundKind??(state.room.finalRound?'finale':'duel'),nb=false;
 const key=state.room.code+':'+state.room.round+':'+kind,eligible=state.room.remixMode&&['write','setup'].includes(state.room.phase);
 const seen=useRef({key:'',until:0}),[intro,setIntro]=useState(false);
 useEffect(()=>{if(!eligible){setIntro(false);return;}if(seen.current.key!==key)seen.current={key,until:Date.now()+3500};const remaining=seen.current.until-Date.now();setIntro(remaining>0);if(remaining<=0)return;const id=setTimeout(()=>setIntro(false),remaining);return()=>clearTimeout(id);},[eligible,key]);
 if(!state.room.remixMode||state.room.phase==='lobby')return null;
 return <>{!presentationOnly&&<RoundLabel kind={kind} nb={nb}/>} {intro&&['write','setup'].includes(state.room.phase)&&createPortal(<div className="round-brand-intro" key={kind+state.room.round} role="status"><span className="round-announcement-number">ROUND {state.room.round}</span><RoundTitle kind={kind} nb={nb}/></div>,document.body)}</>;
}
