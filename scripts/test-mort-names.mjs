import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
let f;try{
 f=await createLocalDb({party:true});const {db,call,host}=f,h=await host('MortNamesQA');
 function ok(r){assert.equal(r.status,200,JSON.stringify(r));return r.data;}
 const code=ok(await call({action:'create',botCount:4},h)).code;
 let state=ok(await call({action:'state',code},h));assert.ok(state.players.every(p=>/mort/i.test(p.nickname)));assert.equal(new Set(state.players.map(p=>p.nickname.toLowerCase())).size,4);
 const joined=ok(await call({action:'join',code,nickname:'Habibi'}));
 const bot=state.players[0];await db.query("update mortplash_private.players set nickname='Jester',nickname_key='jester' where id=$1",[bot.id]);
 await db.exec(await readFile('backend/mort-names-update.sql','utf8'));
 state=ok(await call({action:'state',code},h));assert.ok(state.players.filter(p=>p.isBot).every(p=>/mort/i.test(p.nickname)));assert.ok(state.players.some(p=>p.nickname==='Habibi'&&!p.isBot));assert.ok(state.players.some(p=>p.id===bot.id&&p.isBot));
 ok(await call({action:'bots',code,count:10},h));state=ok(await call({action:'state',code},h));const bots=state.players.filter(p=>p.isBot);assert.equal(bots.length,11);assert.equal(new Set(state.players.map(p=>p.nickname.toLowerCase())).size,12);assert.ok(bots.every(p=>/mort/i.test(p.nickname)&&p.nickname.length<=18));
 const p={token:joined.token};assert.ok(ok(await call({action:'state',code},p)).me);
 await db.exec(await readFile('backend/mort-names-update.sql','utf8'));
 assert.equal((await db.query("select has_function_privilege('anon','mortplash_private.flow_bot_name(text)','execute') p")).rows[0].p,false);
 console.log('PASS Mort names for manual/automatic bots, unique short names at capacity, existing-bot rename with stable IDs, human names/tokens preserved, repeatable SQL and protected grants.');
}catch(e){console.error(e.message,e.where||'');process.exitCode=1;}finally{await f?.db.close();}
