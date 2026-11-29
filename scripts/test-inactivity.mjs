import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
const{db,host,call}=await createLocalDb({studio:true});const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try{
 const sql=await readFile('backend/inactivity-update.sql','utf8');await db.exec(sql);await db.exec(sql);
 const h=await host('ActivityHost'),r=ok(await call({action:'create',botCount:4},h));
 await db.query('update mortplash_private.rooms set last_activity_at=$2 where code=$1',[r.code,Date.now()-25*60000]);
 const before=(await db.query('select last_activity_at from mortplash_private.rooms where code=$1',[r.code])).rows[0].last_activity_at;
 ok(await call({action:'state',code:r.code},h));assert.equal((await db.query('select last_activity_at from mortplash_private.rooms where code=$1',[r.code])).rows[0].last_activity_at,before);
 assert.ok((await call({action:'answer',code:r.code},h)).status>=400);
 ok(await call({action:'join',code:r.code,nickname:'Human'}));assert.ok(Number((await db.query('select last_activity_at from mortplash_private.rooms where code=$1',[r.code])).rows[0].last_activity_at)>Number(before));
 await db.query('update mortplash_private.rooms set last_activity_at=$2 where code=$1',[r.code,Date.now()-31*60000]);
 assert.equal((await call({action:'state',code:r.code},h)).status,404);assert.equal((await db.query('select count(*)::int n from mortplash_private.rooms where code=$1',[r.code])).rows[0].n,0);
 console.log('PASS: polling does not prolong rooms; human join refreshes activity; idle room cannot resume after 30 minutes; patch repeats safely.');
}catch(e){console.log(e.message,e.detail??'');process.exitCode=1;}finally{await db.close();}
