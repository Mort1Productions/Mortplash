import { Apple, Cat, Dog, Fish, Bird, Car, House, Sun, Moon, Book, Egg, Milk, Droplet, Footprints, Circle, TreeDeciduous, Rabbit, Flower, Star, Snowflake, CloudRain, School, Pencil, Backpack, Armchair, DoorOpen, Shirt, Hand, Eye, Carrot, Bike, Umbrella } from 'lucide-react';
import type {LearnVisual} from './learn-api';
const pictures={cat:Cat,dog:Dog,fish:Fish,bird:Bird,car:Car,house:House,sun:Sun,moon:Moon,apple:Apple,book:Book,egg:Egg,milk:Milk,water:Droplet,shoe:Footprints,ball:Circle,tree:TreeDeciduous,rabbit:Rabbit,flower:Flower,star:Star,snow:Snowflake,rain:CloudRain,school:School,pencil:Pencil,bag:Backpack,chair:Armchair,door:DoorOpen,jacket:Shirt,hand:Hand,eye:Eye,carrot:Carrot,bike:Bike,umbrella:Umbrella};
const colors:Record<string,string>={red:'#e23f4a',blue:'#387cce',yellow:'#f0c12c',green:'#25945c',black:'#222632',white:'#fff',apple:'#e23f4a',sun:'#d29914',star:'#d29914',tree:'#288f56',carrot:'#f28a32',water:'#387cce'};
export function ExerciseVisual({visual:v,word}:{visual:LearnVisual;word:string}){
 if(v.type==='picture'){
  const Icon=pictures[v.picture as keyof typeof pictures];
  if(Icon)return <div className="learn-picture" role="img" aria-label={word} style={{color:colors[v.picture]||'#26705a'}}><Icon strokeWidth={2.1}/></div>;
  if(colors[v.picture])return <div className="learn-picture" role="img" aria-label={word}><span className="learn-swatch" style={{background:colors[v.picture]}}/></div>;
  return null;
 }
 if(v.type==='count')return <div className="learn-count-visual" role="img" aria-label={Array(v.n).fill('eple').join(', ')}>{Array.from({length:v.n},(_,i)=><Apple key={i} fill="#f3a1a2" color="#ab303c" strokeWidth={2}/>)}</div>;
 if(v.type==='add'||v.type==='subtract')return <div className="learn-number-visual" aria-hidden="true">{Array.from({length:v.type==='add'?v.a+v.b:v.a},(_,i)=><i key={i} className={i>=(v.type==='add'?v.a:v.a-v.b)?v.type==='add'?'second':'crossed':''}/>)}</div>;
 if(v.type==='place')return <div className="learn-place-visual" aria-hidden="true"><span>{Array.from({length:v.tens},(_,i)=><i key={i}/>)}</span><span>{Array.from({length:v.ones},(_,i)=><b key={i}/>)}</span></div>;
 if(v.type==='clock'){
  const radians=(n:number)=>n*Math.PI/6;
  const hand=(n:number,len:number)=>[60+len*Math.sin(radians(n)),60-len*Math.cos(radians(n))];
  const [hx,hy]=hand(v.hour+v.minute/60,26),[mx,my]=hand(v.minute/5,37);
  return <svg className="learn-clock" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55" fill="#fff9e9" stroke="#337c60" strokeWidth="4"/>{Array.from({length:12},(_,i)=>i+1).map(n=><text key={n} x={60+43*Math.sin(radians(n))} y={60-43*Math.cos(radians(n))+4} textAnchor="middle" fontSize="12" fontWeight="800" fill="#19392e">{n}</text>)}<path d={`M60 60 L${hx} ${hy}`} stroke="#18372c" strokeWidth="6" strokeLinecap="round"/><path d={`M60 60 L${mx} ${my}`} stroke="#b05d28" strokeWidth="4" strokeLinecap="round"/><circle cx="60" cy="60" r="4" fill="#18372c"/></svg>;
 }
 if(v.type==='shape'){
  const n=({triangle:3,square:4,pentagon:5,hexagon:6} as Record<string,number>)[v.shape];
  return <svg className="learn-shape" viewBox="0 0 120 100" aria-hidden="true">{n?<polygon points={Array.from({length:n},(_,i)=>{const r=(i/n*2-.5+(n===4?.25:0))*Math.PI;return `${60+40*Math.cos(r)},${50+40*Math.sin(r)}`}).join(' ')} stroke="#336a52" strokeWidth="4" strokeLinejoin="round" fill="#a4e0ab"/>:<circle cx="60" cy="50" r="39" stroke="#336a52" strokeWidth="4" fill="#a4e0ab"/>}</svg>;
 }
 return null;
}
