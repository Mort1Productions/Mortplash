import {useEffect,useRef,useState} from 'react';
import {gameApi} from './game-api';
import {validateBankRecord,type BankRecord} from './question-bank-model';
import {buildWorkbook,readWorkbook} from './question-bank-workbook.mjs';

type Change='add'|'edit'|'disable'|'unchanged';
type Outcome={id:string;change:Change;revision:number|string};
type Preview={records:BankRecord[];outcomes:Outcome[];filename:string};
const limit=32*1024*1024;
function batches(records:BankRecord[]):BankRecord[][]{
 const out:BankRecord[][]=[];let batch:BankRecord[]=[],bytes=0;
 for(const record of records){
  const n=new TextEncoder().encode(JSON.stringify(record)).length;
  if(n>21000)throw Error('Record too large: '+record.id);
  if(batch.length>=20||bytes+n>180000){out.push(batch);batch=[];bytes=0;}
  batch.push(record);bytes+=n;
 }
 if(batch.length)out.push(batch);return out;
}
function download(records:BankRecord[],name:string){
 const bytes=buildWorkbook(records);
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
 const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function QuestionBankExchange({disabled,onBusyChange,onImported}:{disabled:boolean;onBusyChange:(busy:boolean)=>void;onImported:()=>void}){
 const [busy,setBusy]=useState(false),[preview,setPreview]=useState<Preview|null>(null),[error,setError]=useState(''),[progress,setProgress]=useState(''),[showAll,setShowAll]=useState(false),[remaining,setRemaining]=useState<BankRecord[]>([]);
 const active=useRef(false),alive=useRef(true),file=useRef<HTMLInputElement>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(!busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[busy]);
 async function run(fn:()=>Promise<void>,refresh=false){
  if(active.current||disabled)return;active.current=true;setBusy(true);onBusyChange(true);setError('');setProgress('');
  try{await fn();}catch(e){if(alive.current)setError(e instanceof Error?e.message:'Workbook operation failed.');}
  finally{active.current=false;if(alive.current){setBusy(false);onBusyChange(false);if(refresh)onImported();}}
 }
 async function exportAll(){await run(async()=>{
  setPreview(null);let after='',records:BankRecord[]=[];
  for(let i=0;i<101;i++){
   if(!alive.current)return;
   const {rows}=await gameApi<{rows:BankRecord[];total:number}>('question_bank_list',{after,exportPage:true});
   records.push(...rows.slice(0,100));
   if(records.length>10000)throw Error('Export exceeds 10,000 records.');
   setProgress('Exporting '+records.length+' records…');
   if(rows.length<=100){download(records,'Mortplash-Question-Bank.xlsx');setProgress('Exported '+records.length+' records. Keep this file private.');return;}
   const next=rows[99]?.id;if(!next||next<=after)throw Error('Invalid export cursor.');after=next;
  }
  throw Error('Export page limit exceeded.');
 });}
 async function previewFile(input:File){
  await run(async()=>{
   setPreview(null);setRemaining([]);setShowAll(false);
   if(!input.name.toLowerCase().endsWith('.xlsx')||input.size>limit)throw Error('Choose a Mortplash .xlsx workbook under 32 MB.');
   const records=await readWorkbook(new Uint8Array(await input.arrayBuffer()));
   if(!records.length)throw Error('The workbook has no records.');
   for(const record of records){const problem=validateBankRecord(record);if(problem)throw Error(record.id+': '+problem);}
   const outcomes:Outcome[]=[];let checked=0;
   for(const batch of batches(records)){
    if(!alive.current)return;
    const result=await gameApi<{outcomes:Outcome[]}>('question_bank_import_preview',{records:batch});
    if(result.outcomes.length!==batch.length)throw Error('Incomplete preview response.');
    outcomes.push(...result.outcomes);checked+=batch.length;setProgress('Checked '+checked+' / '+records.length+' records…');
   }
   if(alive.current){setPreview({records,outcomes,filename:input.name});setProgress('Preview complete. No changes saved.');}
  });
 }
 async function apply(){
  if(!preview||disabled||busy)return;
  const ids=new Set(preview.outcomes.filter(x=>x.change!=='unchanged').map(x=>x.id));
  const changed=preview.records.filter(x=>ids.has(x.id));if(!changed.length)return;
  if(!confirm('Apply '+changed.length+' changes to the private editorial bank? No records are deleted. Changed reviewed records return to draft.'))return;
  const snapshot=changed.slice();
  await run(async()=>{
   setPreview(null);setRemaining([]);let applied=0;
   try{
    for(const batch of batches(snapshot)){
     if(!alive.current)return;
     const result=await gameApi<{outcomes:Outcome[]}>('question_bank_import_apply',{records:batch});
     if(result.outcomes.length!==batch.length)throw Error('Incomplete import response.');
     applied+=batch.length;setProgress('Confirmed '+applied+' / '+snapshot.length+' changes…');
    }
    setProgress('Import complete: '+applied+' records processed. Nothing activated in gameplay.');
   }catch(e){
    if(alive.current)setRemaining(snapshot.slice(applied));
    throw Error('Import stopped after '+applied+' confirmed records. A failed network response may have committed its batch; re-export and compare revisions before retrying. '+(e instanceof Error?e.message:''));
   }
  },true);
 }
 const counts=preview?Object.fromEntries(['add','edit','disable','unchanged'].map(k=>[k,preview.outcomes.filter(x=>x.change===k).length])):{};
 const changes=preview?.outcomes.filter(x=>x.change!=='unchanged')??[];
 const byId=new Map(preview?.records.map(r=>[r.id,r])??[]);
 return <div className="question-bank-exchange">
  <div className="admin-group-head"><strong>Excel workbook</strong></div>
  <nav className="word-tabs">
   <button type="button" disabled={disabled||busy} onClick={()=>void exportAll()}>Export .xlsx</button>
   <button type="button" disabled={disabled||busy} onClick={()=>file.current?.click()}>Import .xlsx</button>
  </nav>
  <input ref={file} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={e=>{const input=e.target.files?.[0];e.target.value='';if(input)void previewFile(input);}}/>
  <small>Five sheets · private answers included · keep IDs and revisions · omitted rows are never deleted.</small>
  {progress&&<p role="status">{progress}</p>}{error&&<p role="alert" className="admin-error">{error}</p>}
  {remaining.length>0&&<button type="button" className="room-manage" disabled={disabled||busy} onClick={()=>download(remaining,'Mortplash-unconfirmed-changes.xlsx')}>Download unconfirmed rows</button>}
  {preview&&<section className="question-bank-preview">
   <strong>{preview.filename}</strong><div className="word-row"><span>New / Edited / Disabled / Unchanged</span><b>{counts.add} / {counts.edit} / {counts.disable} / {counts.unchanged}</b></div>
   <small>Changed reviewed records return to draft. Changes are saved in batches of up to 20; a rejected batch is rolled back.</small>
   {changes.slice(0,showAll?changes.length:20).map(x=><div key={x.id} className="word-row"><span><strong>{byId.get(x.id)?.content.en.question}</strong><small>{x.id}</small></span><b>{x.change}</b></div>)}
   {changes.length>20&&!showAll&&<button type="button" disabled={disabled||busy} className="room-manage" onClick={()=>setShowAll(true)}>Show all {changes.length} changes</button>}
   <nav className="word-tabs"><button type="button" disabled={disabled||busy} onClick={()=>setPreview(null)}>Cancel</button><button type="button" className="selected" disabled={disabled||busy||!changes.length} onClick={()=>void apply()}>Apply {changes.length} changes</button></nav>
  </section>}
 </div>;
}
