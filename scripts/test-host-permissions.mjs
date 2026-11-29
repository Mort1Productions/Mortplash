import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb({studio:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try{
 const admin=await host('Admin'),guest=await host('RestrictedHost');
 await db.query('update mortplash_private.web_hosts set can_manage_words=false where username=$1',['RestrictedHost']);
 assert.equal(ok(await call({action:'session'},guest)).capabilities.wordBank,false);
 assert.equal(ok(await call({action:'session'},admin)).capabilities.wordBank,true);
 const room=ok(await call({action:'create',rounds:3,botCount:4},guest));
 assert.ok(room.code);
 for(const action of ['word_admin','word_import','word_moderate','word_delete','remix_config','suggest_word','public_word_suggest']){
  for(const code of ['',room.code])assert.equal((await call({action,code,host:'Admin',can_manage_words:true},guest)).status,403,action);
 }
 ok(await call({action:'word_admin'},admin));
 ok(await call({action:'public_word_suggest',nickname:'Player',content:'safe-public-suggestion',category:'noun',language:'nb'}));
 ok(await call({action:'screen_link',code:room.code},guest));
 ok(await call({action:'start',code:room.code},guest));
 ok(await call({action:'finish',code:room.code},guest));
 ok(await call({action:'delete_room',code:room.code},guest));
 await db.exec(await readFile('backend/host-permissions-update.sql','utf8'));
 assert.equal((await call({action:'word_admin'},guest)).status,403);
 const privileges=(await db.query("select has_table_privilege('anon','mortplash_private.web_hosts','select') as host_read,has_function_privilege('authenticated','mortplash_private.studio_api(jsonb,text)','execute') as api_call")).rows[0];
 assert.deepEqual(privileges,{host_read:false,api_call:false});
 console.log('PASS: restricted host room lifecycle; all seven word endpoints denied, identity spoofing rejected, existing admins and public suggestions preserved, private grants and repeat application.');
}finally{await db.close();}
