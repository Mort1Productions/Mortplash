import {useId} from 'react';
import type {Figure} from './avatar-model';

// Display the approved artwork directly. Every crop references the same cached
// transparent atlas; no generated SVG approximation or separate image downloads.
const ATLAS='/avatars/figure-atlas-v1.png';
type Rect=readonly [number,number,number,number];
type Part='eyes'|'nose'|'mouth'|'hair';
const HEAD:Rect=[38,4,204,242];
const CROPS:Record<Part,readonly Rect[]>={
 eyes:[[35,266,211,119],[262,270,200,117],[472,278,218,104],[692,267,213,121],[911,266,202,119],[1125,267,199,121],[1328,269,222,119],[1549,270,219,100]],
 nose:[[94,446,91,68],[285,422,150,109],[516,404,126,140],[717,432,162,94],[954,439,114,77],[1177,417,101,115],[1379,422,118,113],[1577,441,158,78]],
 mouth:[[29,551,207,111],[274,565,176,77],[486,564,188,87],[716,562,166,68],[961,546,103,120],[1110,548,226,111],[1348,546,196,140],[1572,563,177,91]],
 hair:[[6,692,232,167],[239,678,237,209],[477,697,219,184],[700,689,212,166],[922,676,195,209],[1141,677,185,186],[1332,715,211,140],[1547,682,223,180]],
};
const MOUTHS:readonly Rect[]=[[42,108,76,38],[47,116,66,29],[47,113,66,31],[49,117,62,26],[63,108,34,39],[39,103,82,43],[42,105,76,55],[45,111,70,36]];
const HAIR:readonly Rect[]=[[8,0,144,109],[5,0,150,139],[8,7,144,116],[11,3,138,111],[13,-6,134,143],[15,-5,130,123],[16,24,128,106],[5,-1,150,132]];
const TONES=[[1.04,1.09,1.1,.025],[1,1,1,0],[.94,.83,.74,0],[.84,.66,.49,0],[.62,.48,.39,0],[.42,.33,.3,0]] as const;

function Sprite({crop,box,filter,part}:{crop:Rect;box:Rect;filter?:string;part:string}){
 const clip='crop-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 return <svg x={box[0]} y={box[1]} width={box[2]} height={box[3]} viewBox={crop.join(' ')} preserveAspectRatio="xMidYMid meet" overflow="hidden" data-figure-part={part}>
  <defs><clipPath id={clip}><rect x={crop[0]} y={crop[1]} width={crop[2]} height={crop[3]}/></clipPath></defs>
  <g clipPath={'url(#'+clip+')'}><image href={ATLAS} width="1774" height="887" filter={filter}/></g>
 </svg>;
}
export function FigureArt({figure:f,part,animated=true}:{figure:Figure;part?:Part;animated?:boolean}){
 const uid='figure-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const [r,g,b,offset]=TONES[f.skin],skin='url(#'+uid+'-head)',noseSkin='url(#'+uid+'-nose)';
 // Restrict filters to the selected crop, keeping mobile filter surfaces small.
 const toneFilter=(key:string,crop:Rect)=><filter id={uid+'-'+key} filterUnits="userSpaceOnUse" x={crop[0]} y={crop[1]} width={crop[2]} height={crop[3]} colorInterpolationFilters="sRGB"><feComponentTransfer>
  <feFuncR type="linear" slope={r} intercept={offset}/><feFuncG type="linear" slope={g} intercept={offset}/><feFuncB type="linear" slope={b} intercept={offset}/>
 </feComponentTransfer></filter>;
 const piece=(key:Part,box:Rect)=> <Sprite crop={CROPS[key][f[key]]} box={box} part={key} filter={key==='nose'&&f.nose!==6?noseSkin:undefined}/>;
 return <svg className={'figure-art'+(!part&&animated?' figure-animated':'')} viewBox="0 0 160 180" aria-hidden="true">
  <defs>{toneFilter('head',HEAD)}{toneFilter('nose',CROPS.nose[f.nose])}</defs>
  {part?piece(part,part==='eyes'?[10,40,140,90]:part==='nose'?[35,25,90,125]:part==='mouth'?[10,30,140,120]:[8,12,144,157]):<>
   <Sprite crop={HEAD} box={[12,18,136,161]} filter={skin} part="head"/>
   {piece('eyes',[30,47,100,56])}
   {piece('nose',[58,93,44,37])}
   {piece('mouth',MOUTHS[f.mouth])}
   {piece('hair',HAIR[f.hair])}
  </>}
 </svg>;
}
