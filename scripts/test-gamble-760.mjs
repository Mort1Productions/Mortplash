import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
const {db}=await createLocalDb({studio:true,current:true});
try{
 const legacy=await readFile(new URL('../backend/test-quiz-modifiers-live.sql',import.meta.url),'utf8');
 const legacyAnchor="if i=15 then";
 assert.equal(legacy.split(legacyAnchor).length,2);
 await db.exec(legacy.replace(legacyAnchor,()=>legacyAnchor+"\n   assert s->'quiz'->>'gambleCategory'='True or False',s::text;\n"));
 console.log('PASS: empty harder catalogue preserves existing fifteen-question Quiz and wager scoring.');
 // Synthetic data only: never include the unpublished real question bank in CI.
 for(let i=0;i<12;i++){
  const id='test-gamble-'+i;
  const en={question:'Synthetic gamble fixture '+i+'?',options:['True','False'],explanation:'Synthetic explanation'};
  const nb={question:'Syntetisk testspørsmål '+i+'?',options:['Sant','Usant'],explanation:'Syntetisk forklaring'};
  await db.query("insert into mortplash_private.quiz_questions(id,category,en,nb,correct,visibility) values($1,'truth',$2::jsonb,$3::jsonb,$4,'public')",[id,JSON.stringify(en),JSON.stringify(nb),i%2]);
  await db.query("insert into mortplash_private.quiz_gamble_catalog_760(question_id,difficulty,category_en,category_nb,enabled) values($1,$2,'Synthetic category','Syntetisk kategori',true)",[id,i<8?'hard':'medium']);
 }
 // Reuse the existing fifteen-question integration test in the isolated database.
 let sql=await readFile(new URL('../backend/test-quiz-modifiers-live.sql',import.meta.url),'utf8');
 const anchor="if i=15 then";
 assert.equal(sql.split(anchor).length,2);
 sql=sql.replace(anchor,()=>anchor+`
   assert s->'quiz'->>'gambleCategory'='Synthetic category',s::text;
   assert coalesce(jsonb_array_length(s->'quiz'->'options'),0)=0;
   assert exists(select 1 from mortplash_private.quiz_schedule sch join mortplash_private.quiz_gamble_catalog_760 g on g.question_id=sch.question_id where sch.room_code=c and sch.ordinal=15 and g.enabled and g.difficulty in ('medium','hard'));
 `);
 await db.exec(sql);
 console.log('PASS: reviewed-difficulty catalogue selection, category-only wager screen, and all six modifiers across fifteen questions.');
}finally{await db.close();}
