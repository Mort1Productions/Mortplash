import {useId} from 'react';
export function GeneralMort(){
 const id=useId().replace(/:/g,'');
 return <svg className="quiz-general" viewBox="0 0 580 720" role="img" aria-label="General Mort1" xmlns="http://www.w3.org/2000/svg">
 <defs><clipPath id={id+'head'}><path d="M23 297 Q8 248 37 200 Q12 165 53 113 Q89 62 154 54 Q221 9 302 39 Q365 15 421 52 Q475 80 484 142 Q510 198 519 277 Q531 338 518 389 Q514 460 483 511 Q447 583 378 627 Q318 661 256 644 Q173 626 123 569 Q76 527 62 473 Q20 458 19 403 Q16 364 38 352Z"/></clipPath>
 <linearGradient id={id+'cap'} x1="0" y1="0" x2=".2" y2="1"><stop stopColor="#c0cf79"/><stop offset=".38" stopColor="#819c47"/><stop offset="1" stopColor="#394823"/></linearGradient>
 <linearGradient id={id+'visor'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#606d86"/><stop offset=".36" stopColor="#283043"/><stop offset="1" stopColor="#111323"/></linearGradient>
 <linearGradient id={id+'gold'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff4a7"/><stop offset=".45" stopColor="#ffd34e"/><stop offset="1" stopColor="#b96a18"/></linearGradient></defs>
 <g transform="translate(15 35)"><g clipPath={'url(#'+id+'head)'}><image href="/brand/mortplash-logo-v4.webp" width="1938" height="811"/></g>
 <g stroke="#26192c" strokeWidth="12" strokeLinejoin="round"><path fill={'url(#'+id+'cap)'} d="M24 188 Q4 128 50 100 Q108 67 220 27 Q267 10 315 28 L454 80 Q530 107 533 148 L512 205 Q269 163 24 188Z"/>
 <path fill="#dbe8a1" opacity=".5" stroke="none" d="M38 133 Q66 101 224 45 Q266 29 311 45 Q448 88 504 118 Q365 78 290 63 Q252 56 214 69 Q97 109 38 133Z"/>
 <path fill="#46572b" d="M30 183 Q272 135 520 183 L506 232 Q271 199 43 232Z"/>
 <path fill={'url(#'+id+'gold)'} strokeWidth="5" d="M39 205 Q272 168 513 205 L508 218 Q272 185 43 218Z"/>
 <path fill={'url(#'+id+'visor)'} d="M43 232 Q271 199 506 232 L469 275 Q276 307 86 269Z"/>
 <path fill="#e1e8fd" opacity=".24" stroke="none" d="M69 239 Q268 210 481 240 Q357 238 247 251 Q133 259 69 239Z"/>
 <path fill={'url(#'+id+'gold)'} strokeWidth="5" d="M273 89 L287 119 L321 124 L296 147 L302 181 L273 165 L244 181 L250 147 L225 124 L259 119Z"/>
 <path stroke="#fff5b5" strokeWidth="3" fill="none" d="M273 96 L261 125 L235 128"/></g></g></svg>;
}
