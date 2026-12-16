import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
// Requires modern isolated fixture with quiz tables, rotation and all 7.6.0 migrations.
// Never execute against the live database.
const {db,call,host}=await createLocalDb({studio:true,current:true});
try{
 const admin=await host('Mort1'),other=await host('QuizOnly');
 const lang=(question,answer,alternatives)=>({question,answer,alternatives,explanation:'Synthetic fixture explanation'});
 const record={id:'QB-publish-fixture',mode:'quiz',pool:'truth',category:'Science',difficulty:'hard',visibility:'public',status:'reviewed',revision:0,content:{en:lang('Synthetic truth fixture A','False',['True']),nb:lang('Syntetisk fakta A','Usant',['Sant']),source:'Synthetic test source'}};
 const save=async r=>{const res=await call({action:'question_bank_save',record:r},admin);assert.equal(res.status,200,JSON.stringify(res));return res.data;};
 const publish=async(r,session=admin)=>call({action:'question_bank_publish',id:r.id,revision:r.revision,gambleEligible:true,gambleCategoryEn:'Science',gambleCategoryNb:'Naturfag'},session);
 const identity=(await db.query("select mortplash_private.quiz_rotation_key_760('qb760:fixture:1','Original')=mortplash_private.quiz_rotation_key_760('qb760:fixture:2','Edited') as stable, mortplash_private.quiz_rotation_key_760('truth-1','Old wording')=mortplash_private.rotation_key('Old wording') as legacy")).rows[0];
 assert.equal(identity.stable,true);assert.equal(identity.legacy,true);
 const first=await save(record);
 assert.equal((await publish(first,other)).status,403);
 assert.equal((await publish({...first,revision:0})).status,409);
 assert.equal((await publish(first)).status,200);
 let rows=(await db.query("select id,visibility,en,correct from mortplash_private.quiz_questions where id like 'qb760:QB-publish-fixture:%' order by id")).rows;
 assert.equal(rows.length,1);assert.equal(rows[0].correct,1);assert.deepEqual(rows[0].en.options,['True','False']);
 // Put the immutable published revision into an in-progress game schedule.
 const created=await call({action:'create',gameMode:'quiz',botCount:4},admin);
 assert.equal(created.status,200,JSON.stringify(created));
 const code=created.data.code,oldId=rows[0].id;
 await db.query("insert into mortplash_private.quiz_schedule(room_code,ordinal,question_id,option_order) values($1,15,$2,array[0,1])",[code,oldId]);
 await db.query("update mortplash_private.rooms set phase='write',round=3,active_matchup=15 where code=$1",[code]);
 const edited=await save({...first,status:'draft',content:{...first.content,en:lang('Synthetic truth fixture B','True',['False']),nb:lang('Syntetisk fakta B','Sant',['Usant'])}});
 assert.equal((await publish(edited)).status,400);
 const reviewed=await save({...edited,status:'reviewed'});assert.equal((await publish(reviewed)).status,200);
 rows=(await db.query("select id,visibility,en,correct from mortplash_private.quiz_questions where id like 'qb760:QB-publish-fixture:%' order by id")).rows;
 assert.equal(rows.length,2);assert.equal(rows[0].visibility,'private');assert.equal(rows[0].en.question,'Synthetic truth fixture A');assert.equal(rows[0].correct,1);
 assert.equal(rows[1].visibility,'public');assert.equal(rows[1].correct,0);
 const active=(await db.query("select q.id,q.correct,q.en from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions q on q.id=s.question_id where s.room_code=$1 and s.ordinal=15",[code])).rows[0];
 assert.equal(active.id,oldId);assert.equal(active.correct,1);assert.equal(active.en.question,'Synthetic truth fixture A');
 await db.query("update mortplash_private.rooms set phase='finished' where code=$1",[code]);
 const disabled=await save({...reviewed,status:'disabled'});
 assert.equal((await call({action:'question_bank_withdraw',id:disabled.id,revision:disabled.revision},admin)).status,200);
 assert.equal((await db.query("select count(*)::int n from mortplash_private.quiz_questions where id like 'qb760:QB-publish-fixture:%' and visibility='public'")).rows[0].n,0);
 assert.equal((await db.query("select count(*)::int n from mortplash_private.quiz_gamble_catalog_760 where question_id like 'qb760:QB-publish-fixture:%' and enabled")).rows[0].n,0);
 console.log('PASS: reviewed-only publication, authorization, stale revision, immutable prior version, canonical truth order and withdrawal.');
}finally{await db.close();}
