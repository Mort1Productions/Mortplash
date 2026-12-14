import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {MessageSquarePlus,X} from 'lucide-react';
import {gameApi} from './game-api';
import {useLocale,translateError} from './locale';
import {WordBox} from './word-box';
import type {State} from './game-types';
export function WordHub({state,host=false,username,inline=false}:{state?:State|null;host?:boolean;username?:string|null;inline?:boolean}){
 const {t,language}=useLocale(),[open,setOpen]=useState(false),[tab,setTab]=useState(inline&&host?'admin':'suggest'),[nickname,setNickname]=useState(()=>{try{return localStorage.getItem('mortplash-nickname')||'';}catch{return '';}}),[text,setText]=useState(''),[category,setCategory]=useState('noun'),[lang,setLang]=useState<'nb'|'en'>(state?.room.questionLanguage??'nb'),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),isHost=host||!!state?.isHost;
 useEffect(()=>{if(open&&!dialog.current?.open)dialog.current?.showModal();if(!open&&dialog.current?.open)dialog.current.close();},[open]);
 useEffect(()=>{if(state?.me?.nickname)setNickname(state.me.nickname);else if(username&&!nickname)setNickname(username);},[state?.me?.nickname,username]);
 function close(){setOpen(false);trigger.current?.focus();}
 const adminState=state?.isHost?{...state,me:null}:{room:{code:'',phase:'lobby',round:0,maxRounds:3,deadline:null,prompt:null,remixMode:true,questionLanguage:lang},me:null,players:[],answers:[],isHost:true,serverTime:Date.now(),stats:{players:0,answers:0,votes:0}} as State;
 const content=<> {isHost&&<nav className="word-tabs"><button type="button" className={tab==='suggest'?'selected':''} onClick={()=>setTab('suggest')}>{t('Foreslå ord','Suggest words')}</button><button type="button" className={tab==='admin'?'selected':''} onClick={()=>setTab('admin')}>{t('Ordbank & innstillinger','Word bank & settings')}</button></nav>}
 {tab==='suggest'||!isHost?<form className="public-word-form" onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setMessage('');try{await gameApi('public_word_suggest',{nickname:nickname.trim(),content:text,category,language:lang},'');try{localStorage.setItem('mortplash-nickname',nickname.trim());}catch{}setText('');setMessage(t('Sendt til den faste ordbanken! Verten godkjenner for framtidige spill.','Sent to the permanent word bank! The host approves words for future games.'));}catch(err){setMessage(translateError(err instanceof Error?err.message:'Could not connect.',language));}finally{setBusy(false);}}}>
 <p className="word-bank-note">{t('Godkjente forslag lagres for alle framtidige spill hos verten.','Approved suggestions are saved for all future games with the host.')}</p><label htmlFor="suggest-nickname">{t('Navnet ditt','Your name')}</label><input id="suggest-nickname" autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)} minLength={2} maxLength={18} required/>
 <div className="word-filters"><label>{t('Kategori','Category')}<select value={category} onChange={e=>setCategory(e.target.value)}><option value="noun">{t('Substantiv / navn','Noun / name')}</option><option value="verb">{t('Verb (infinitiv)','Verb (infinitive)')}</option><option value="question">{t('Spørsmål (brukes som oppgave)','Question (used as a game prompt)')}</option><option value="phrase">{t('Setning / uttrykk','Sentence / phrase')}</option></select></label><label>{t('Språk','Language')}<select value={lang} onChange={e=>setLang(e.target.value as 'nb'|'en')}><option value="nb">Norwegian</option><option value="en">English</option></select></label></div>
 <label htmlFor="public-word">{t('Forslaget ditt','Your suggestion')}</label><input id="public-word" value={text} onChange={e=>setText(e.target.value)} maxLength={category==='question'?180:80} placeholder={t(category==='question'?'Skriv hele spørsmålet som skal brukes i spillet …':'Et ord, navn eller uttrykk …',category==='question'?'Write the complete game prompt …':'A word, name or phrase …')} required/>
 <button className="button primary" disabled={busy||nickname.trim().length<2||!text.trim()}>{busy?t('Sender …','Sending …'):t('Send forslag','Send suggestion')}</button>{message&&<p role="status" className="word-message">{message}</p>}
 </form>:<WordBox state={adminState} defaultOpen/>}</>;
 if(inline)return content;
 return <><button ref={trigger} type="button" className="sound-control word-hub-toggle" onClick={()=>setOpen(true)} aria-label={t('Ord og forslag','Words and suggestions')} aria-haspopup="dialog"><MessageSquarePlus size={17}/><span>{t('Ord','Words')}</span></button>{createPortal(<dialog ref={dialog} className="word-dialog" onCancel={e=>e.preventDefault()}>
 <header><h2>{t('Ordboksen','Word box')}</h2><button type="button" aria-label={t('Lukk ordboksen','Close word box')} onClick={close}><X size={22}/></button></header>
 {content}
 </dialog>,document.body)}</>;
}
