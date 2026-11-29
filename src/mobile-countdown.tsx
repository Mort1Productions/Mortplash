import {useLocale} from './locale';
export function MobileCountdown({seconds,duration}:{seconds:number;duration:number}){
 const {t}=useLocale(),remaining=Math.max(0,seconds),fraction=Math.max(0,Math.min(1,remaining/Math.max(1,duration)));
 return <span className={'mobile-countdown'+(remaining<=10?' urgent':'')} role="timer" aria-label={t(`${remaining} sekunder igjen`,`${remaining} seconds remaining`)}><svg viewBox="0 0 40 40" aria-hidden="true"><circle className="countdown-track" cx="20" cy="20" r="17"/><circle className="countdown-remaining" cx="20" cy="20" r="17" pathLength="1" strokeDasharray={`${fraction} 1`} transform="rotate(-90 20 20)"/></svg><b aria-hidden="true">{remaining}</b></span>;
}
