import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb();
try{
 const sql=await readFile(new URL('../backend/question-bank-editor-760.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 const admin=await host('Mort1'),other=await host('QuizOnly');
 const blank={question:'',answer:'',alternatives:[],explanation:''};
 const record={id:'QB-fixture',mode:'quiz',pool:'general',category:'Science',difficulty:'medium',visibility:'public',status:'draft',revision:0,content:{en:{question:'Fixture question?',answer:'A',alternatives:['B','C','D'],explanation:''},nb:blank,source:''}};
 const list={action:'question_bank_list'},save={action:'question_bank_save',record};
 for(const session of [{},other,{hostToken:'forged'}]){
  assert.equal((await call({...list,host:'Mort1'},session)).status,403);
  assert.equal((await call({...save,host:'Mort1'},session)).status,403);
 }
 const created=await call(save,admin);assert.equal(created.status,200,JSON.stringify(created));assert.equal(created.data.revision,1);
 assert.equal((await call(save,admin)).status,409);
 const listed=await call({...list,search:'Fixture',mode:'quiz'},admin);assert.equal(listed.status,200);assert.equal(listed.data.total,1);
 assert.equal((await call({...list,status:'disabled'},admin)).data.total,0);
 assert.equal((await call({action:save.action,record:{...created.data,status:'reviewed'}},admin)).status,400);
 assert.equal((await call({action:save.action,record:{...created.data,content:{...record.content,en:{...record.content.en,alternatives:['A','C','D']}}}},admin)).status,400);
 const disabled=await call({action:save.action,record:{...created.data,status:'disabled'}},admin);assert.equal(disabled.status,200);assert.equal(disabled.data.revision,2);
 assert.equal((await call({action:save.action,record:created.data},admin)).status,409);
 for(const role of ['anon','authenticated']){
  const grants=await db.query("select has_table_privilege($1,'mortplash_private.question_bank_760','SELECT') as allowed, has_function_privilege($1,'mortplash_private.question_bank_760_api(jsonb,text)','EXECUTE') as fn",[role]);assert.equal(grants.rows[0].allowed,false);assert.equal(grants.rows[0].fn,false);
 }
 console.log('PASS: private bank auth, draft validation, filters, idempotent migration and optimistic revisions.');
}finally{await db.close();}
