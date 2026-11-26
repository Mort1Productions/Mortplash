import {useState} from 'react';
import type {State,Answer} from './game-types';
import {useLocale} from './locale';
import {MiniBreak} from './party-minigames';
import {Check,Send} from 'lucide-react';
export function AnswerText({answer}:{answer:Answer}){
 return answer.lines&&answer.lines.length>1?<ol className="triple-answer">{answer.lines.map((line,i)=><li key={i} style={{animationDelay:`${i*.35}s`}}>{line}</li>)}</ol>:<>{answer.text}</>;
}
export function PartyWriting({state,busy,seconds,submit}:{state:State;busy:boolean;seconds:number;submit:(id:string,lines:string[])=>void}){
 const {t}=useLocale(),tasks=state.me?.tasks??[];
 const [drafts,setDrafts]=useState<Record<string,string[]>>(()=>{try{return JSON.parse(localStorage.getItem(`mortplash-drafts:${state.room.code}:${state.room.round}`)||'{}');}catch{return {};}});
 const next=tasks.find(task=>!task.submitted),done=tasks.filter(task=>task.submitted).length;
 function edit(id:string,index:number,value:string){setDrafts(current=>{const values=[...(current[id]??Array(next?.answerCount??1).fill(''))];values[index]=value;const updated={...current,[id]:values};try{localStorage.setItem(`mortplash-drafts:${state.room.code}:${state.room.round}`,JSON.stringify(updated));}catch{}return updated;});}
 if(!state.me)return <div className="waiting-box">{t('Venter på svar','Waiting for answers')}</div>;
 if(!next)return <><div className="party-complete"><Check size={22}/><strong>{t('Alle svarene dine er sendt!','All your answers are in!')}</strong></div>{state.room.remixMode&&<p className="waiting-box">{t(`Venter på svar: ${state.stats.answers}/${state.stats.writers??state.stats.players}`,`Waiting for answers: ${state.stats.answers}/${state.stats.writers??state.stats.players}`)}</p>}{!state.room.remixMode&&<MiniBreak key={`${state.room.code}:${state.room.round}`} state={state}/>}</>;
 const values=drafts[next.id]??Array(next.answerCount).fill(''),max=next.answerCount===3?60:180;
 return <section className="party-writing"><div className="task-progress">{tasks.map((task,i)=><span key={task.id} className={task.submitted?'task-done':task.id===next.id?'task-active':''}>{task.submitted?<Check size={15}/>:i+1}<b>{task.submitted?t('Sendt','Sent'):t('Oppgave','Task')+' '+(i+1)}</b></span>)}</div>
 <div className="prompt-card"><span className="eyebrow">{state.room.finalRound?t('FINALE · TRE SVAR','FINALE · THREE ANSWERS'):t(`OPPGAVE ${done+1} AV ${tasks.length}`,`TASK ${done+1} OF ${tasks.length}`)}</span><h2>{next.prompt}</h2></div>
 {next.secret&&<div className="secret-word-card"><small>{t('DITT HEMMELIGE ORD','YOUR SECRET WORD')}</small><strong>{next.secret}</strong></div>}
 <form className="answer-form" key={next.id} onSubmit={e=>{e.preventDefault();submit(next.id,values);}}>{values.map((value,i)=><div className="party-answer-field" key={i}><label htmlFor={'party-answer-'+i}>{next.answerCount===3?t(`Svar ${i+1}`,`Answer ${i+1}`):t('Svaret ditt','Your answer')}</label><textarea id={'party-answer-'+i} value={value} onChange={e=>edit(next.id,i,e.target.value)} maxLength={max} required rows={next.answerCount===3?2:3} placeholder={t('Skriv her …','Write here …')}/><span className="character-count">{value.length}/{max}</span></div>)}<button className="button primary" disabled={busy||seconds===0||values.some(v=>!v.trim())}>{busy?<span className="spinner"/>:<>{next.answerCount===3?t('Send alle tre','Send all three'):t('Send svar','Send answer')}<Send size={18}/></>}</button></form>
 </section>;
}
export function PartyTvWriting({state}:{state:State}){
 const {t}=useLocale();return <div className="party-tv-writing"><div className="party-secret-cards" aria-hidden="true"><i>?</i><i>?</i><i>?</i></div><h1>{t('Sjekk mobilen!','Check your phone!')}</h1><strong>{state.stats.answers} / {state.stats.writers} <small>{t('svar sendt','answers submitted')}</small></strong></div>;
}
