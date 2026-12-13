import {useId} from 'react';

const designs:Record<string,{lines:string[];colors:[string,string,string]}>={
 t1:{lines:['THE LORD OF','THE RINGS'],colors:['#37251e','#927140','#ffdd78']},
 t6:{lines:['SUPER','HEROES'],colors:['#172d58','#b62b45','#ffd861']},
 t9:{lines:['HORROR','MOVIES'],colors:['#19172c','#762948','#e7b3cb']},
 t11:{lines:['CHRISTMAS'],colors:['#16382c','#a43b3e','#ffdf83']},
 t12:{lines:['EASTER'],colors:['#3d2863','#c26783','#ffeaa0']},
 t13:{lines:['SCHOOL'],colors:['#1c3b51','#298273','#ffdc74']},
 t14:{lines:['THE OFFICE'],colors:['#283349','#7163a0','#e5d0a0']},
 t15:{lines:['NORWEGIAN','EVERYDAY LIFE'],colors:['#17394b','#39788c','#f8df9e']},
 t16:{lines:['VIKING AGE'],colors:['#342c36','#815c41','#f6cb80']},
 t17:{lines:['CONSPIRACIES'],colors:['#203a36','#467450','#e3e77e']},
 t18:{lines:['INTERNET','& MEMES'],colors:['#35204e','#8752ab','#8ff2df']},
 t19:{lines:['MORTPLASH','UNIVERSE'],colors:['#321d4c','#a25293','#ffd679']},
 t20:{lines:['DENMARK'],colors:['#402337','#c43847','#fff1ce']}
};
export function hasEnglishThemeArt(id:string){return Object.hasOwn(designs,id);}
function Emblem({id}:{id:string}){
 // All original atlases remain untouched. These are English vector editions
 // with thematic illustrated emblems, rather than text-only replacements.
 switch(id){
 case 't1':return <><path d="M8 160 61 76 88 113 125 47 180 160Z" fill="#70654d" stroke="#e5cf9a"/><path d="m106 77 19-30 20 32-19-10Z" fill="#fff1bc"/><ellipse cx="94" cy="111" rx="49" ry="34" transform="rotate(-25 94 111)" fill="none" stroke="#a86513" strokeWidth="19"/><ellipse cx="94" cy="106" rx="49" ry="34" transform="rotate(-25 94 106)" fill="none" stroke="#ffe08a" strokeWidth="13"/><path d="m68 82 15-9m25 59 17-10" stroke="#fff8d1" strokeWidth="4"/></>;
 case 't6':return <><path d="M94 20 164 50 157 113Q146 154 94 177 42 154 31 113L24 50Z" fill="#b22f42" stroke="#ffdc76"/><path d="M103 42 60 105h34l-13 52 53-75H99Z" fill="#ffe17c" stroke="#663726"/><path d="M39 57 94 34l56 23" fill="none" stroke="#fff2b6"/></>;
 case 't9':return <><path d="M42 145V81q0-57 51-57t51 57v64l-23-16-22 23-23-23-23 23Z" fill="#eee2ec" stroke="#8a6699"/><ellipse cx="75" cy="83" rx="12" ry="19" fill="#271931"/><ellipse cx="113" cy="83" rx="12" ry="19" fill="#271931"/><ellipse cx="94" cy="116" rx="11" ry="15" fill="#4c253f"/><path d="m18 38 19 6-9 15m140-25-15 10 13 12" fill="none" stroke="#d798c2"/></>;
 case 't11':return <><path d="M88 22 41 79h25l-39 40h35l-41 38h146l-41-38h35l-39-40h25Z" fill="#3d9763" stroke="#123e38"/><path d="M80 156h28v23H80Z" fill="#976345"/><path d="m94 4 7 17 19 2-14 13 4 19-16-10-16 10 4-19-14-13 19-2Z" fill="#ffe28a" stroke="#a76d28"/>{[[62,88],[123,92],[92,117],[48,142],[139,143]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="7" fill={i%2?'#ffe18a':'#e45152'} stroke="#ffe5ab" strokeWidth="2"/>)}</>;
 case 't12':return <><path d="M94 21c27 0 61 59 61 101a61 49 0 0 1-122 0c0-42 34-101 61-101Z" fill="#ffe6a1" stroke="#b86b88"/><path d="M46 80q48 35 96 0M35 112q59 31 119 0M46 143q48 18 96 0" fill="none" stroke="#c873a7" strokeWidth="12"/>{[59,94,128].map(x=><circle key={x} cx={x} cy="99" r="5" fill="#6eb6af" stroke="none"/>)}</>;
 case 't13':return <><path d="M18 57q43-18 76 5 33-23 76-5v100q-43-12-76 8-33-20-76-8Z" fill="#f5e7bc" stroke="#9f713f"/><path d="M94 63v101M30 83l49 3M30 99l49 3M108 83l47-4M108 99l47-4" stroke="#8c987f" fill="none"/><path d="m43 125 93-93 14 14-93 93-19 6Z" fill="#ffcc56" stroke="#875b35"/><path d="m136 32 7-7q7-5 14 2l5 5q6 6 0 12l-12 2Z" fill="#ea7e8d"/></>;
 case 't14':return <><path d="M62 49V32q0-9 9-9h46q9 0 9 9v17" fill="none" stroke="#e0c188" strokeWidth="11"/><rect x="18" y="45" width="152" height="117" rx="16" fill="#b77c4e" stroke="#59394a"/><path d="M18 60q76 72 152 0v45H18Z" fill="#dba66c" stroke="#764f45"/><rect x="79" y="96" width="30" height="25" rx="5" fill="#ffe39a" stroke="#806027"/></>;
 case 't15':return <><path d="M15 156 61 79 94 126 130 57 176 156Z" fill="#64899a" stroke="#c5d9d9"/><path d="M33 111 61 79l12 17-12-5ZM111 82l19-25 16 28-16-10Z" fill="#edf4e8" stroke="none"/><path d="M63 110 94 81l31 29v53H63Z" fill="#b94342" stroke="#f6d69e"/><path d="M54 112 94 75l40 37" fill="none" stroke="#f6d69e" strokeWidth="8"/><rect x="88" y="133" width="14" height="30" fill="#56384b"/><path d="M20 39h61v38H20Z" fill="#c83e4a" stroke="#e6c8ab"/><path d="M39 39v38M20 57h61" stroke="#fff" strokeWidth="10"/><path d="M39 39v38M20 57h61" stroke="#264778" strokeWidth="5"/></>;
 case 't16':return <><path d="M17 112q23 31 77 31t77-31l-9 25q-18 28-68 28t-68-28Z" fill="#b27a46" stroke="#4b2b29"/><path d="M94 27v109M94 33 40 99h54Z" fill="#edd4a6" stroke="#8a5037"/><path d="M98 38q58 30 56 66H98Z" fill="#ae4441" stroke="#edd4a6"/>{[46,72,98,124,150].map((x,i)=><circle key={i} cx={x} cy="139" r="10" fill={i%2?'#c69c4f':'#8f4344'} stroke="#f5d696" strokeWidth="2"/>)}</>;
 case 't17':return <><path d="M94 23 174 164H14Z" fill="#c3b76d" stroke="#ffea9b"/><path d="M23 144h142M35 123h118M49 101h90M61 80h65M77 55h35" stroke="#777849" strokeWidth="3"/><path d="M46 111q48-49 96 0-48 49-96 0Z" fill="#f8e7b2" stroke="#446b51"/><circle cx="94" cy="111" r="18" fill="#609a83" stroke="#324c43"/><circle cx="94" cy="111" r="7" fill="#252d31" stroke="none"/></>;
 case 't18':return <><rect x="16" y="32" width="156" height="113" rx="22" fill="#92d9d4" stroke="#476b91"/><path d="m47 143-13 31 43-31Z" fill="#92d9d4" stroke="#476b91"/><circle cx="94" cy="89" r="43" fill="#ffe279" stroke="#c1863d"/><path d="M71 76q10-11 20 0m8 0q10-11 20 0M69 96q25 32 50 0Z" fill="#513752" stroke="#513752"/><path d="M79 101h30" stroke="#fff5c7" strokeWidth="6"/></>;
 case 't19':return <><ellipse cx="94" cy="96" rx="86" ry="28" transform="rotate(-27 94 96)" fill="none" stroke="#ffcc76" strokeWidth="11"/><circle cx="94" cy="94" r="61" fill="#a858bd" stroke="#e7b1fa"/><path d="M56 129V60h17l21 31 21-31h17v69h-17V84L94 114 73 84v45Z" fill="#ffe48e" stroke="#693c61"/><path d="M27 121q57 15 132-46" fill="none" stroke="#ffda87" strokeWidth="7"/></>;
 case 't20':return <><path d="M24 18v153" stroke="#f1cf91" strokeWidth="9"/><path d="M29 28q36-12 68 0t70-4v110q-37 16-70 4t-68 0Z" fill="#ce374a" stroke="#8f283c"/><path d="M78 26v109M29 82q36-12 68 0t70-4" stroke="#fff6df" strokeWidth="17" fill="none"/></>;
 default:return null;
 }
}
export function EnglishThemeArt({id,name}:{id:string;name:string}){
 const uid='eng-theme-'+useId().replace(/:/g,''),d=designs[id];
 if(!d)return null;
 const [dark,mid,light]=d.colors,max=Math.max(...d.lines.map(l=>l.length)),font=Math.min(64,440/(max*.63));
 return <svg className="theme-logo" data-theme-art="en" data-theme={id} viewBox="0 0 600 320" role="img" aria-label={name} preserveAspectRatio="xMidYMid meet">
  <defs><clipPath id={uid+'card'}><path d="M23 48 61 26h478l38 22 7 28v169l-7 27-38 22H61l-38-22-7-27V76Z"/></clipPath><linearGradient id={uid+'bg'} x1="0" y1="0" x2="1" y2="1"><stop stopColor={mid}/><stop offset="1" stopColor={dark}/></linearGradient><linearGradient id={uid+'text'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff8d3"/><stop offset=".6" stopColor={light}/><stop offset="1" stopColor="#ce9850"/></linearGradient></defs>
  <path d="M23 36 54 14h492l31 22 17 31v186l-17 31-31 22H54l-31-22-17-31V67Z" fill={dark} stroke="#29152b" strokeWidth="10" strokeLinejoin="round"/>
  <path d="M23 48 61 26h478l38 22 7 28v169l-7 27-38 22H61l-38-22-7-27V76Z" fill={'url(#'+uid+'bg)'} stroke={light} strokeWidth="3" strokeLinejoin="round"/>
  {Array.from({length:16},(_,i)=><path key={i} d={'M300 160 L'+(300+410*Math.cos(i*Math.PI/8-.05))+' '+(160+410*Math.sin(i*Math.PI/8-.05))+' L'+(300+410*Math.cos(i*Math.PI/8+.05))+' '+(160+410*Math.sin(i*Math.PI/8+.05))+'Z'} fill={light} opacity=".06" clipPath={'url(#'+uid+'card)'}/>)}
  <path d="M38 48h524v224H38Z" fill="none" stroke={light} strokeOpacity=".28" strokeWidth="1.5"/>
  <circle cx="116" cy="160" r="91" fill={dark} stroke={light} strokeOpacity=".65" strokeWidth="3"/>
  <g transform="translate(37 81) scale(.84)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round"><Emblem id={id}/></g>
  <g textAnchor="middle" fontFamily="Arial Black, Impact, Arial, sans-serif" fontWeight="950" letterSpacing=".6" fontSize={Math.min(font,55)} paintOrder="stroke" stroke={dark} strokeWidth="7" strokeLinejoin="round" fill={'url(#'+uid+'text)'}>
  {d.lines.map((line,i)=><text key={line} x="388" y={160+(i-(d.lines.length-1)/2)*Math.min(font,55)*1.03+Math.min(font,55)*.34} textLength={Math.min(356,line.length*Math.min(font,55)*.61)} lengthAdjust="spacingAndGlyphs">{line}</text>)}
  </g>
  <path d="M229 236h318M229 84h318" stroke={light} opacity=".55" strokeWidth="2"/>
  <g fill={light}><path d="m388 67 5 9 10 2-10 3-5 9-5-9-10-3 10-2Z"/><path d="m388 230 5 9 10 2-10 3-5 9-5-9-10-3 10-2Z"/></g>
 </svg>;
}
