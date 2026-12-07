import assert from 'node:assert/strict';
import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb({studio:true});
const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};
try{
 const h=await host('PermanentWords'),code=ok(await call({action:'create',botCount:4},h)).code;
 ok(await call({action:'word_import',category:'noun',language:'nb',content:'evighetskatt'},h));
 ok(await call({action:'start',code},h));ok(await call({action:'finish',code},h));
 assert.equal(ok(await call({action:'session'},h)).rooms.some(r=>r.code===code),false);
 assert.equal(ok(await call({action:'state',code},h)).room.phase,'finished');
 await db.exec('select mortplash_private.cleanup_finished_rooms()');
 assert.equal((await db.query('select count(*)::int n from mortplash_private.rooms where code=$1',[code])).rows[0].n,1);
 await db.query('update mortplash_private.rooms set last_activity_at=last_activity_at-1800001 where code=$1',[code]);
 await db.exec('select mortplash_private.cleanup_finished_rooms()');
 assert.equal((await db.query('select count(*)::int n from mortplash_private.rooms where code=$1',[code])).rows[0].n,0);
 const next=ok(await call({action:'create',botCount:4},h)).code;ok(await call({action:'start',code:next},h));
 await db.query('select mortplash_private.remix_begin($1,1)',[next]);
 const bank=(await db.query('select remix_data from mortplash_private.rooms where code=$1',[next])).rows[0].remix_data;
 assert.ok(JSON.stringify(bank).includes('evighetskatt'));
 assert.ok(ok(await call({action:'word_admin'},h)).words.some(w=>w.content==='evighetskatt')); 
 console.log('PASS: finals hidden immediately, final screen survives cleanup grace, old finals automatically deleted, persistent approved bank reused in new games.');
}finally{await db.close();}
