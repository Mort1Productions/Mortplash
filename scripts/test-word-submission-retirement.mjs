import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';

// Isolated fixture only. Never runs on production.
const {db,call,host}=await createLocalDb({studio:true});
const migration=await readFile(new URL('../backend/word-submission-retirement-760.sql',import.meta.url),'utf8');
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
const denied=r=>{assert.equal(r.status,403,JSON.stringify(r));assert.equal(r.data?.error??r.error,'Word submissions are closed.');};
try{
 const admin=await host('Mort1');
 ok(await call({action:'word_admin'},admin));
 const before=(await db.query('select * from mortplash_private.remix_words order by id')).rows;
 await db.exec(migration); await db.exec(migration);
 for(const action of ['public_word_suggest','suggest_word']){
  const payload={action,code:'ZZZZ',content:'RETIRED SUBMISSION FIXTURE',nickname:'Fixture',category:'noun',language:'en',host:'Mort1'};
  for(const session of [{},admin,{token:'invalid'}]) denied(await call(payload,session));
 }
 const gateway=(await db.query("select value from mortplash_private.settings where key='web_gateway_key'")).rows[0].value;
 for(const fn of ['studio_api','remix_api']){
  for(const action of ['public_word_suggest','suggest_word']){
   const row=(await db.query('select mortplash_private.'+fn+'($1::jsonb,$2) as result',[JSON.stringify({action,code:'ZZZZ',host:'Mort1'}),gateway])).rows[0];
   denied(row.result);
  }
 }
 assert.deepEqual((await db.query('select * from mortplash_private.remix_words order by id')).rows,before);
 ok(await call({action:'word_import',content:'Private editor fixture',category:'noun',language:'en'},admin));
 const bank=ok(await call({action:'word_admin'},admin));
 assert.ok(bank.words.some(w=>w.content==='Private editor fixture'&&w.status==='accepted'));
 console.log('PASS: retired public and legacy word submissions, idempotent migration, preserved words, admin import retained.');
}finally{await db.close();}
