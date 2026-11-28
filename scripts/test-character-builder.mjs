import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
import {createLocalDb} from './local-db.mjs';
const source=await readFile(new URL('../src/avatar-model.ts',import.meta.url),'utf8');
const model=await import('data:text/javascript;base64,'+Buffer.from((await transform(source,{loader:'ts',format:'esm'})).code).toString('base64'));
const {decodeFigure,encodeFigure,isAvatarId}=model;
for(let id=10;id<32778;id++)assert.equal(encodeFigure(decodeFigure(id)),id);
for(const bad of [-1,32778,.5,NaN,Infinity,'10',null])assert.equal(isAvatarId(bad),false);
const {db,call,host}=await createLocalDb({studio:true});const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data};
try{
 const h=await host('FigureQA'),code=ok(await call({action:'create',botCount:4},h)).code;
 for(const avatarId of [-1,32778,1.5,'10',null])assert.equal((await call({action:'join',code,nickname:'Invalid','avatarId':avatarId})).status,400);
 const avatarId=encodeFigure({eyes:6,nose:3,mouth:6,hair:1,skin:5});
 const p={token:ok(await call({action:'join',code,nickname:'FigureQA',avatarId})).token};
 let s=ok(await call({action:'state',code},p));assert.equal(s.me.avatarId,avatarId);assert.equal(s.players.find(x=>x.id===s.me.id).avatarId,avatarId);
 ok(await call({action:'avatar',code,avatarId:32777},p));s=ok(await call({action:'state',code},p));assert.equal(s.me.avatarId,32777);
 const outsider={token:ok(await call({action:'join',code,nickname:'Other',avatarId:9})).token};
 assert.equal(ok(await call({action:'state',code},outsider)).me.avatarId,9);
 assert.equal((await call({action:'avatar',code,avatarId:100},h)).status,401);
 const tv=ok(await call({action:'screen_link',code},h));s=ok(await call({action:'screen_state',code,screenToken:tv.screenToken}));assert.equal(s.players.find(x=>x.nickname==='FigureQA').avatarId,32777);
 ok(await call({action:'start',code},h));assert.equal((await call({action:'avatar',code,avatarId:10},p)).status,409);
 console.log('PASS: all 32,768 combinations round-trip; validation, join, own-avatar edit, legacy IDs, TV sync, authorization and in-game lock.');
}finally{await db.close();}
