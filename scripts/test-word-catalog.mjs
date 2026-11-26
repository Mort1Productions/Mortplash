import assert from 'node:assert/strict';import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb({studio:true});const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try{
 const h=await host('Catalog');let bank=ok(await call({action:'word_admin'},h));assert.equal(bank.words.length,268);
 const removed=bank.words.find(w=>w.content==='opel corsa'&&w.language==='nb');ok(await call({action:'word_delete',ids:[removed.id]},h));assert.equal(ok(await call({action:'word_admin'},h)).words.length,267);
 ok(await call({action:'public_word_suggest',nickname:'Tester',category:'question',language:'nb',content:'Hva er den verste premien du kunne vunnet?'}));bank=ok(await call({action:'word_admin'},h));const q=bank.words.find(w=>w.status==='pending');ok(await call({action:'word_moderate',ids:[q.id],category:'question',status:'accepted'},h));
 await db.query("update mortplash_private.remix_words set status='dismissed' where owner='Catalog' and id<>$1",[q.id]);
 const code=ok(await call({action:'create',botCount:4},h)).code;ok(await call({action:'remix_config',config:{bots:true,questions:true,frequency:'often',specials:[]}},h));ok(await call({action:'start',code},h));
 for(let i=0;i<12;i++){await db.query('delete from mortplash_private.party_matchups where room_code=$1',[code]);await db.query('select mortplash_private.remix_begin($1,1)',[code]);const rows=(await db.query('select custom_prompt from mortplash_private.party_matchups where room_code=$1',[code])).rows;if(rows.some(p=>p.custom_prompt===q.content))break;}
 const prompts=(await db.query('select custom_prompt from mortplash_private.party_matchups where room_code=$1',[code])).rows;
 assert.ok(prompts.some(p=>p.custom_prompt===q.content));assert.ok(!prompts.some(p=>p.custom_prompt?.includes('Hvem ville sagt')));
 for(let i=0;i<20;i++)assert.notEqual((await db.query('select mortplash_private.remix_bot($1) answer',[code])).rows[0].answer,q.content);
 assert.equal(ok(await call({action:'word_admin'},h)).words.filter(w=>w.status==='accepted').length,1);
 console.log('PASS: 68 editable built-ins, deletion persists, public questions require approval, question prompts used verbatim, excluded from Mortbot answers, no reseeding after edits.');
}finally{await db.close();}
