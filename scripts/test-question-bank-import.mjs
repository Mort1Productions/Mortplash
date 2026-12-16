import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb();
try{
 await db.exec(await readFile(new URL('../backend/question-bank-editor-760.sql',import.meta.url),'utf8'));
 const admin=await host('Mort1'),other=await host('QuizOnly');
 const blank={question:'',answer:'',alternatives:[],explanation:''};
 const make=id=>({id,mode:'quiz',pool:'general',category:'Fixture',difficulty:'medium',visibility:'public',status:'draft',revision:0,content:{en:{question:'Fixture?',answer:'A',alternatives:['B','C','D'],explanation:''},nb:blank,source:''}});
 const list=()=>call({action:'question_bank_list'},admin);
 const preview=records=>call({action:'question_bank_import_preview',records},admin);
 const apply=records=>call({action:'question_bank_import_apply',records},admin);
 const a=make('test-a'),b=make('test-b');
 assert.equal((await call({action:'question_bank_import_preview',records:[a],host:'Mort1'},other)).status,403);
 assert.equal((await preview([a,b])).status,200);assert.equal((await list()).data.total,0);
 assert.equal((await apply([a,{...b,content:{...b.content,en:{...b.content.en,alternatives:['A','B','C']}}}])).status,400);
 assert.equal((await list()).data.total,0);
 assert.equal((await apply([a,a])).status,400);
 assert.equal((await apply([a,b])).status,200);assert.equal((await list()).data.total,2);
 const saved=(await list()).data.rows;
 const unchanged=await preview(saved);assert.equal(unchanged.status,200);assert.ok(unchanged.data.outcomes.every(x=>x.change==='unchanged'));
 assert.equal((await apply([a])).status,400);
 const reviewed={...saved[0],status:'reviewed',category:'Edited'};
 assert.equal((await preview([reviewed])).status,200);assert.equal((await list()).data.rows[0].category,'Fixture');
 assert.equal((await apply([reviewed])).status,200);assert.equal((await list()).data.rows[0].status,'draft');
 console.log('PASS: import auth, dry-run rollback, batch atomicity, stale revisions, unchanged rows and review reset.');
}finally{await db.close();}
