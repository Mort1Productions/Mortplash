// Synthetic rows for isolated tests only. Never apply to a production DB.
import {readFile} from 'node:fs/promises';
export async function kidsTestMigration(){
 const schema=await readFile('backend/kids-mode-761.sql','utf8');
 if(!schema.includes('-- KIDS_PRIVATE_SEED_SLOT'))return schema;
 const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
 const id=(prefix,pool,i)=>prefix+pool+'-'+String(i).padStart(2,'0');
 const prompts=[];
 for(const [pool,count] of Object.entries({general:32,t4:14,t6:14,t13:14,finale:12})){
  for(let i=1;i<=count;i++){const k=id('kids-classic-',pool,i);prompts.push([k,pool,'Synthetic English '+k,'Syntetisk norsk '+k].map(quote).join(',').replace(/^/,'(')+')');}
 }
 const questions=[];
 for(const [pool,count] of Object.entries({general:16,t4:10,t6:8,t13:10,truth:20,closest:5})){
  for(let i=1;i<=count;i++){
   const k=id('kids-quiz-',pool,i);
   const content=lang=>({question:(lang==='nb'?'Syntetisk norsk ':'Synthetic English ')+k,options:pool==='closest'?['Number']:pool==='truth'?(lang==='nb'?['Sant','Usant']:['True','False']):['A','B','C','D'],explanation:'Synthetic test only',...(pool==='closest'?{target:100+i}:{})});
   questions.push('('+[quote(k),quote('kids-'+pool),quote(JSON.stringify(content('en')))+'::jsonb',quote(JSON.stringify(content('nb')))+'::jsonb',pool==='closest'?0:i%(pool==='truth'?2:4),quote('private')].join(',')+')');
  }
 }
 return schema.replace('-- KIDS_PRIVATE_SEED_SLOT','insert into mortplash_private.kids_classic_prompts(id,pool,en,nb) values '+prompts.join(',')+' on conflict(id) do nothing;\ninsert into mortplash_private.quiz_questions(id,category,en,nb,correct,visibility) values '+questions.join(',')+' on conflict(id) do nothing;');
}
