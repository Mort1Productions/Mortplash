import type {Figure} from './avatar-model';
type Part='head'|'eyes'|'nose'|'mouth'|'hair';
const asset=(part:Part,index:number)=>`/avatars/parts-v2/${part}-${index}.webp`;
// All parts share one SVG coordinate space and one sway transform.
export function FigureArt({figure:f,part,animated=true}:{figure:Figure;part?:'eyes'|'nose'|'mouth'|'hair';animated?:boolean}){
 const image=(kind:Part,index:number,x:number,y:number,width:number,height:number)=> <image key={kind} data-figure-layer={kind} href={asset(kind,index)} x={x} y={y} width={width} height={height} preserveAspectRatio="xMidYMid meet"/>;
 if(part)return <svg className="figure-art" viewBox="0 0 256 256" aria-hidden="true">{image(part,f[part],14,14,228,228)}</svg>;
 // Long wigs sit around the face; short hair occupies the scalp only.
 const hairBoxes:[[number,number,number,number],...Array<[number,number,number,number]>]=[[31,9,194,102],[21,9,214,227],[24,14,208,210],[37,13,182,106],[34,1,188,119],[39,1,178,111],[37,22,182,107],[29,5,198,116]];
 const [hx,hy,hw,hh]=hairBoxes[f.hair];
 return <svg className={'figure-art illustrated-figure'+(animated?' figure-animated':'')} viewBox="0 0 256 256" aria-hidden="true"><g className="figure-rig">
 {image('head',f.skin,39,28,178,215)}
 {image('hair',f.hair,hx,hy,hw,hh)}
 {image('eyes',f.eyes,60,103,136,66)}
 {image('nose',f.nose,103,139,50,42)}
 {image('mouth',f.mouth,f.mouth===5?65:74,f.mouth===6?164:171,f.mouth===5?126:108,f.mouth===6?68:46)}
 </g></svg>;
}
