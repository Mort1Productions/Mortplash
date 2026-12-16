import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {BookOpen,X} from 'lucide-react';
import {useLocale} from './locale';
import {WordBox} from './word-box';
import type {State} from './game-types';

type Props={state?:State|null;host?:boolean;username?:string|null;inline?:boolean};
export function WordHub({state,host=false,username,inline=false}:Props){
 // Capability checks at callers and server authorization remain authoritative.
 // This component never renders a public submission form.
 if(!host||username!=='Mort1')return null;
 return <AdminWordHub state={state} inline={inline}/>;
}
function AdminWordHub({state,inline=false}:Pick<Props,'state'|'inline'>){
 const {t}=useLocale(),[open,setOpen]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(open&&!dialog.current?.open)dialog.current?.showModal();if(!open&&dialog.current?.open)dialog.current.close();},[open]);
 function close(){setOpen(false);trigger.current?.focus();}
 const adminState=state?.isHost?{...state,me:null}:{room:{code:'',phase:'lobby',round:0,maxRounds:3,deadline:null,prompt:null,remixMode:true,questionLanguage:state?.room.questionLanguage??'en'},me:null,players:[],answers:[],isHost:true,serverTime:Date.now(),stats:{players:0,answers:0,votes:0}} as State;
 if(inline)return <WordBox state={adminState} defaultOpen/>;
 return <><button ref={trigger} type="button" className="sound-control word-hub-toggle" onClick={()=>setOpen(true)} aria-label={t('Ordbank','Word bank')} aria-haspopup="dialog"><BookOpen size={17}/><span>{t('Ord','Words')}</span></button>{createPortal(<dialog ref={dialog} className="word-dialog" onCancel={e=>{e.preventDefault();close();}}>
 <header><h2>{t('Ordbank','Word bank')}</h2><button type="button" aria-label={t('Lukk ordbanken','Close word bank')} onClick={close}><X size={22}/></button></header>
 {open&&<WordBox state={adminState} defaultOpen/>}
 </dialog>,document.body)}</>;
}
