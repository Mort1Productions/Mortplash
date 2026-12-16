import {useState,useRef} from 'react';
import {gameApi} from './game-api';
import type {BankRecord} from './question-bank-model';

export function QuestionBankPublish({record,disabled,onBusyChange}:{record:BankRecord;disabled:boolean;onBusyChange:(busy:boolean)=>void}){
 const [eligible,setEligible]=useState(false),[en,setEn]=useState(''),[nb,setNb]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState('');
 const active=useRef(false);
 const canGamble=record.mode==='quiz'&&record.pool==='truth'&&['medium','hard'].includes(record.difficulty)&&record.visibility==='public';
 const canPublish=record.status==='reviewed'&&(record.mode==='classic'||record.visibility==='public');
 const withdraw=record.status==='disabled';
 async function submit(){
  if(active.current||disabled||(!canPublish&&!withdraw))return;
  if(eligible&&(!en.trim()||!nb.trim())){setError('Provide both broad category labels.');return;}
  if(!confirm(withdraw?'Withdraw this record from future games? Active games retain their scheduled content.':'Publish this reviewed revision to future games? This replaces its previous published revision.'))return;
  active.current=true;onBusyChange(true);setMessage('');setError('');
  try{
   const result=await gameApi<{active:boolean;revision?:number}>(withdraw?'question_bank_withdraw':'question_bank_publish',{id:record.id,revision:record.revision,gambleEligible:!withdraw&&canGamble&&eligible,gambleCategoryEn:en.trim(),gambleCategoryNb:nb.trim()});
   setMessage(result.active?'Published revision '+result.revision+' to future games.':'Withdrawn from future games.');
  }catch(e){setError(e instanceof Error?e.message:'Publication failed.');}
  finally{active.current=false;onBusyChange(false);}
 }
 return <section className="question-bank-preview">
  <strong>Gameplay publication</strong>
  <small>Saved drafts never enter the game automatically. Publish reviewed revisions explicitly; save as disabled and withdraw to retire a published record.</small>
  {canPublish&&canGamble&&<><label><input type="checkbox" checked={eligible} disabled={disabled} onChange={e=>setEligible(e.target.checked)}/> Eligible for Final Gamble</label>{eligible&&<><label>Broad category (EN)<input maxLength={80} value={en} disabled={disabled} onChange={e=>setEn(e.target.value)}/></label><label>Broad category (NB)<input maxLength={80} value={nb} disabled={disabled} onChange={e=>setNb(e.target.value)}/></label><small>Use a broad category that does not reveal the question or answer.</small></>}</>}
  {(canPublish||withdraw)&&<button type="button" className="room-manage" disabled={disabled||eligible&&(!en.trim()||!nb.trim())} onClick={()=>void submit()}>{withdraw?'Withdraw from future games':'Publish reviewed revision'}</button>}
  {!canPublish&&!withdraw&&<small>Save a reviewed public Quiz record or reviewed Classic prompt to publish.</small>}
  {message&&<p role="status">{message}</p>}{error&&<p role="alert" className="admin-error">{error}</p>}
 </section>;
}
