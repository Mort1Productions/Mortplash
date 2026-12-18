import {useEffect,useRef,useState,type FormEvent} from 'react';
import {gameApi} from './game-api';
import {newBankRecord,validateBankRecord,type BankRecord,type BankLanguage} from './question-bank-model';
import {useLocale} from './locale';
import {QuestionBankExchange} from './question-bank-exchange';
import {QuestionBankPublish} from './question-bank-publish';
const size=25;
type Filter={mode:string;pool:string;status:string;difficulty:string;search:string};
const initial:Filter={mode:'',pool:'',status:'',difficulty:'',search:''};
export function QuestionBank(){
 const {t}=useLocale();
 const [filters,setFilters]=useState<Filter>(initial),[applied,setApplied]=useState<Filter>(initial),[rows,setRows]=useState<BankRecord[]>([]),[total,setTotal]=useState(0),[next,setNext]=useState(false),[cursors,setCursors]=useState<string[]>(['']);
 const [record,setRecord]=useState<BankRecord|null>(null),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const alive=useRef(true),pending=useRef(false);
 async function load(f:Filter,stack:string[]){
  if(pending.current)return;pending.current=true;setBusy(true);setError('');setMessage('');
  try{const data=await gameApi<{rows:BankRecord[];total:number}>('question_bank_list',{...f,after:stack[stack.length-1]??''});if(alive.current){setRows(data.rows.slice(0,size));setNext(data.rows.length>size);setTotal(data.total);setCursors(stack);setApplied({...f});}}
  catch(e){if(alive.current)setError(e instanceof Error?e.message:'Question Bank unavailable.');}
  finally{pending.current=false;if(alive.current)setBusy(false);}
 }
 useEffect(()=>{alive.current=true;void load(initial,['']);return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty]);
 function select(r:BankRecord|null){if(dirty&&!confirm(t('Forkaste endringer?','Discard unsaved edits?')))return;setRecord(r);setDirty(false);setError('');setMessage('');}
 function edit(p:Partial<BankRecord>){setRecord(r=>r?{...r,...p,...(!Object.prototype.hasOwnProperty.call(p,'status')&&r.status==='reviewed'?{status:'draft' as const}:{})}:null);setDirty(true);}
 function language(lang:'en'|'nb',p:Partial<BankLanguage>){setRecord(r=>r?{...r,status:r.status==='reviewed'?'draft':r.status,content:{...r.content,[lang]:{...r.content[lang],...p}}}:null);setDirty(true);}
 async function save(e:FormEvent){
  e.preventDefault();if(!record||pending.current)return;const problem=validateBankRecord(record);if(problem){setError(problem);return;}
  pending.current=true;setBusy(true);setError('');setMessage('');
  try{const saved=await gameApi<BankRecord>('question_bank_save',{record});if(alive.current){setRecord(saved);setDirty(false);setRows(list=>list.map(r=>r.id===saved.id?saved:r));setMessage(t('Lagret i kladdebanken.','Saved to editorial bank.'));}
  try{const data=await gameApi<{rows:BankRecord[];total:number}>('question_bank_list',{...applied,after:''});if(alive.current){setRows(data.rows.slice(0,size));setNext(data.rows.length>size);setTotal(data.total);setCursors(['']);}}catch{if(alive.current)setError(t('Lagret, men listen kunne ikke oppdateres.','Saved, but the list could not be refreshed.'));}}
  catch(e){if(alive.current)setError(e instanceof Error?e.message:'Save failed.');}
  finally{pending.current=false;if(alive.current)setBusy(false);}
 }
 const filter=(name:keyof Filter,value:string)=>setFilters(f=>({...f,[name]:value}));
 const opts=(values:string[])=>values.map(v=><option key={v} value={v}>{v||'All'}</option>);
 return <section className="admin-group question-bank">
  <div className="admin-group-head"><h3>Question Bank</h3><button type="button" className="room-manage" disabled={busy} onClick={()=>select(newBankRecord())}>+ {t('Ny','New')}</button></div>
  <small>{t('Kladdebank · ikke aktivt i spillet','Editorial bank · not active in gameplay')}</small>
  <QuestionBankExchange disabled={busy||dirty} onBusyChange={value=>{pending.current=value;setBusy(value);}} onImported={()=>{setRecord(null);setDirty(false);void load(applied,['']);}}/>
  <form className="question-bank-filters" onSubmit={e=>{e.preventDefault();void load(filters,['']);}}>
   <label>{t('Søk','Search')}<input value={filters.search} maxLength={200} onChange={e=>filter('search',e.target.value)} placeholder="ID / question / category"/></label>
   <label>Mode<select value={filters.mode} onChange={e=>filter('mode',e.target.value)}>{opts(['','quiz','classic'])}</select></label>
   <label>Pool<select value={filters.pool} onChange={e=>filter('pool',e.target.value)}>{opts(['','general','theme','truth','finale'])}</select></label>
   <label>Status<select value={filters.status} onChange={e=>filter('status',e.target.value)}>{opts(['','draft','reviewed','disabled'])}</select></label>
   <label>Difficulty<select value={filters.difficulty} onChange={e=>filter('difficulty',e.target.value)}>{opts(['','easy','medium','hard','unrated'])}</select></label>
   <button className="room-manage" disabled={busy} type="submit">{t('Søk','Search')}</button>
  </form>
  {error&&<p role="alert" className="admin-error">{error}</p>}{message&&<p role="status">{message}</p>}
  {record&&record.revision>0&&!dirty&&<QuestionBankPublish key={record.id+':'+record.revision} record={record} disabled={busy} onBusyChange={value=>{pending.current=value;setBusy(value);}}/>}
  {record&&<form className="question-bank-edit" onSubmit={save}>
   <div className="admin-group-head"><strong>{record.revision===0?'New draft':record.id}</strong><button className="room-manage" type="button" disabled={busy} onClick={()=>select(null)}>{t('Lukk','Close')}</button></div>
   <fieldset disabled={busy}><label>ID<input value={record.id} readOnly={record.revision>0} maxLength={96} onChange={e=>edit({id:e.target.value})} required/></label>
   <label>Mode<select value={record.mode} onChange={e=>{const mode=e.target.value as BankRecord['mode'];if(mode!==record.mode){edit({mode,pool:'general',content:{...record.content,en:{...record.content.en,answer:'',alternatives:[]},nb:{...record.content.nb,answer:'',alternatives:[]}},status:'draft'});}}}>{opts(['quiz','classic'])}</select></label>
   <label>Pool<select value={record.pool} onChange={e=>edit({pool:e.target.value as BankRecord['pool'],status:'draft'})}>{opts(record.mode==='quiz'?['general','theme','truth']:['general','theme','finale'])}</select></label>
   <label>Category<input required maxLength={100} value={record.category} onChange={e=>edit({category:e.target.value})}/></label>
   <label>Difficulty<select value={record.difficulty} onChange={e=>edit({difficulty:e.target.value as BankRecord['difficulty']})}>{opts(['unrated','easy','medium','hard'])}</select></label>
   <label>Visibility<select value={record.visibility} onChange={e=>edit({visibility:e.target.value as BankRecord['visibility']})}>{opts(['public','private'])}</select></label>
   <label>Status<select value={record.status} onChange={e=>edit({status:e.target.value as BankRecord['status']})}>{opts(['draft','reviewed','disabled'])}</select></label></fieldset>
   {(['en','nb'] as const).map(lang=><fieldset key={lang} disabled={busy}><legend>{lang==='en'?'English':'Norsk'}</legend>
    <label>Question<textarea rows={3} maxLength={700} required={lang==='en'} value={record.content[lang].question} onChange={e=>language(lang,{question:e.target.value})}/></label>
    {record.mode==='quiz'&&<><label>Correct answer<input maxLength={300} value={record.content[lang].answer} onChange={e=>language(lang,{answer:e.target.value})}/></label>
    <label>{record.pool==='truth'?'Other option':'Alternatives (one per line)'}<textarea rows={3} value={record.content[lang].alternatives.join('\n')} onChange={e=>language(lang,{alternatives:e.target.value===''?[]:e.target.value.split('\n')})}/></label>
    <label>Explanation<textarea rows={2} maxLength={2000} value={record.content[lang].explanation} onChange={e=>language(lang,{explanation:e.target.value})}/></label></>}
   </fieldset>)}
   <label>Source / reference<textarea rows={2} maxLength={2000} value={record.content.source} onChange={e=>edit({content:{...record.content,source:e.target.value}})}/></label>
   <button type="submit" className="room-manage" disabled={busy}>{t('Lagre','Save')}</button>
  </form>}
  <small>{total} records · page {cursors.length}</small>
  {rows.map(r=><button type="button" disabled={busy} key={r.id} className="word-row question-bank-row" onClick={()=>select(r)}><span><strong>{r.content.en.question}</strong><small>{r.id} · {r.mode} · {r.category} · {r.difficulty}</small></span><b>{r.status}</b></button>)}
  {!rows.length&&!busy&&<small>No records in this view.</small>}
  <nav className="word-tabs"><button type="button" disabled={busy||cursors.length===1} onClick={()=>void load(applied,cursors.slice(0,-1))}>Previous</button><button type="button" disabled={busy||!next||!rows.length} onClick={()=>void load(applied,[...cursors,rows[rows.length-1].id])}>Next</button></nav>
 </section>;
}
