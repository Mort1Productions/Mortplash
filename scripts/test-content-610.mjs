import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
const adds=JSON.parse(await readFile('src/content-additions-610.json','utf8'));
assert.equal(adds.length,22);
for(const a of adds)for(const lang of ['nb','en']){assert.equal(a[lang].length,30);assert.equal(new Set(a[lang]).size,30);assert.ok(a[lang].every(x=>x.length<=180&&x.endsWith(':')));}
const {db,host}=await createLocalDb({studio:true});
try{
 const h=await host('ContentQA');
 await db.query("select mortplash_private.seed_word_catalog('ContentQA')");
 const before=(await db.query('select id,prompts from mortplash_private.themes order by id')).rows;
 assert.equal(before.length,21);assert.ok(before.every(t=>t.prompts.nb.length===50&&t.prompts.en.length===50));
 const wordsBefore=(await db.query("select count(*) n from mortplash_private.remix_words where owner='ContentQA'")).rows[0].n;
 await db.exec(await readFile('backend/content-610.sql','utf8'));
 assert.deepEqual((await db.query('select id,prompts from mortplash_private.themes order by id')).rows,before,'Migration preserves existing content and does not duplicate additions');
 assert.equal((await db.query("select count(*) n from mortplash_private.remix_words where owner='ContentQA'")).rows[0].n,wordsBefore);
 for(const t of before){
  const seen=new Set();
  for(let pos=1;pos<=50;pos++){
   const row=(await db.query("select mortplash_private.themed_prompt($1,'nb',1,$2,'QA01') nb,mortplash_private.themed_prompt($1,'en',1,$2,'QA01') en",[t.id,pos])).rows[0];
   const index=t.prompts.nb.indexOf(row.nb);assert.ok(index>=0);assert.equal(row.en,t.prompts.en[index],'Translations stay paired');seen.add(row.nb);
  }
  assert.equal(seen.size,50,'Entire expanded bank is reachable without repeats');
 }
 const classic=adds.find(a=>a.id==='none');
 for(const lang of ['nb','en'])for(const q of classic[lang])assert.equal((await db.query("select count(*)::int n from mortplash_private.remix_words where owner='ContentQA' and category='question' and language=$1 and content=$2 and source='chatgpt'",[lang,q])).rows[0].n,1);
 console.log('PASS: 660 new paired prompts; 21 ×50 theme banks; idempotent migration; all questions reachable; language pairing; 60 classic-language entries seeded once per host');
}finally{await db.close();}
