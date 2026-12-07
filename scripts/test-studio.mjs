import assert from 'node:assert/strict';
import{readFile}from'node:fs/promises';
import{createLocalDb}from'./local-db.mjs';
let f,checks=0;const ok=(r,status=200)=>{checks++;assert.equal(r.status,status,JSON.stringify(r));return r.data;};
try{f=await createLocalDb({studio:true});const{db,call,host}=f;const h=await host('StudioHost'),other=await host('OtherHost');
 let s=ok(await call({action:'session'},h));assert.equal(s.capabilities.studio,1);assert.equal(s.capabilities.remix,4);assert.equal(s.maxActiveRooms,3);
 const codes=[];for(let i=0;i<3;i++)codes.push(ok(await call({action:'create',rounds:3,botCount:4},h)).code);
 ok(await call({action:'create'},h),409);s=ok(await call({action:'session'},h));assert.equal(s.activeRooms,3);assert.equal(s.rooms.length,3);
 ok(await call({action:'delete_room',code:codes[0]},other),403);ok(await call({action:'delete_room',code:codes[0]}),401);
 ok(await call({action:'start',code:codes[0]},h));ok(await call({action:'delete_room',code:codes[0]},h),409);
 ok(await call({action:'finish',code:codes[0]},h));s=ok(await call({action:'session'},h));assert.equal(s.activeRooms,2);
 const p=ok(await call({action:'join',code:codes[1],nickname:'OldPlayer'}));ok(await call({action:'suggest_word',code:codes[1],content:'romkatt',category:'noun',language:'nb'},{token:p.token}));
 let words=ok(await call({action:'word_admin',code:codes[1]},h));const word=words.words.find(w=>w.content==='romkatt');ok(await call({action:'word_moderate',ids:[word.id],status:'accepted'},h));
 ok(await call({action:'delete_room',code:codes[1]},h));words=ok(await call({action:'word_admin'},h));assert.equal(words.words.find(w=>w.id===word.id).content,'romkatt');
 assert.equal((await db.query('select submitter,room_code from mortplash_private.remix_words where id=$1',[word.id])).rows[0].submitter,null);
 const expired=codes[2];await db.query('update mortplash_private.rooms set created_at=0 where code=$1',[expired]);s=ok(await call({action:'session'},h));assert.ok(s.rooms.find(r=>r.code===expired).expired);assert.equal(s.activeRooms,0);ok(await call({action:'delete_room',code:expired},h));
 // Suggestions without joining and without a host account.
 ok(await call({action:'public_word_suggest',nickname:'Morten',content:'ostesofa',category:'noun',language:'nb'}));ok(await call({action:'public_word_suggest',nickname:'Morten',content:'OSTESOFA',category:'noun',language:'nb'}),409);
 ok(await call({action:'public_word_suggest',nickname:'x',content:'no',category:'noun',language:'nb'}),400);ok(await call({action:'word_admin'}),403);
 words=ok(await call({action:'word_admin'},h));const global=words.words.find(w=>w.content==='ostesofa');assert.equal(global.nickname,'Morten');assert.equal(global.status,'pending');
 ok(await call({action:'word_moderate',ids:[global.id],content:'osteplanet',status:'accepted'},h));words=ok(await call({action:'word_admin'},h));assert.equal(words.words.find(w=>w.id===global.id).content,'osteplanet');assert.equal(words.words.find(w=>w.id===global.id).status,'accepted');assert.ok(!ok(await call({action:'word_admin'},other)).words.some(w=>w.id===global.id));
 for(let i=0;i<120;i++)ok(await call({action:'public_word_suggest',nickname:'Player',content:'suggest '+i,category:'phrase',language:'en'},{clientIp:'throttle-proof'}));ok(await call({action:'public_word_suggest',nickname:'Player',content:'too much',category:'phrase',language:'en'},{clientIp:'throttle-proof'}),429);
 // Poll/answer/vote paths keep routing through v4.
 const room=ok(await call({action:'create',botCount:4},h));ok(await call({action:'start',code:room.code},h));await db.query('select mortplash_private.remix_begin($1,1)',[room.code]);await db.query("update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+80000 where code=$1",[room.code]);const st=ok(await call({action:'state',code:room.code},h));assert.equal(st.room.remixMode,true);assert.equal(st.room.phase,'vote');assert.equal(st.answers.length,2);
 await db.exec(await readFile('backend/studio-update.sql','utf8'));s=ok(await call({action:'session'},h));assert.equal(s.capabilities.studio,1);assert.ok((await db.query("select pg_get_functiondef('public.mortplash_web_api(jsonb,text,text,text)'::regprocedure) d")).rows[0].d.includes('studio-public-word-rate'));
 const grants=(await db.query("select has_function_privilege('anon','mortplash_private.studio_api(jsonb,text)','execute') api,has_table_privilege('authenticated','mortplash_private.remix_words','select') words")).rows[0];assert.equal(grants.api,false);assert.equal(grants.words,false);
 console.log(`PASS: ${checks} studio API checks: three-room cap, owned/finished/lobby/expired deletion guards, preserved word bank, public suggestions, admin-only moderation/ownership, IP rate limit, v4 routing, private grants and idempotent migration.`);
}catch(e){console.error('STUDIO:',e.message,e.where??'');process.exitCode=1;}finally{await f?.db.close();}
