import assert from 'node:assert/strict';import {createLocalDb} from './local-db.mjs';
const {db,call,host}=await createLocalDb({studio:true});const ok=r=>{assert.equal(r.status,200,JSON.stringify(r));return r.data;};try{
const h=await host('FlowRepair'),code=ok(await call({action:'create'},h)).code,players=[];
for(let i=0;i<6;i++)players.push({token:ok(await call({action:'join',code,nickname:'Human'+i,avatarId:i})).token});
ok(await call({action:'start',code},h));await db.query("update mortplash_private.rooms set remix_data=remix_data||'{\"special\":\"comeback\",\"specialRound\":2}'::jsonb where code=$1",[code]);await db.query('select mortplash_private.remix_begin($1,2)',[code]);
let state=ok(await call({action:'state',code},h));assert.equal(state.room.phase,'setup');assert.ok(state.room.deadline-state.serverTime<=15000);
for(const p of players){const s=ok(await call({action:'state',code},p));if(s.me.canSetup)ok(await call({action:'setup',code,expectedRound:2,content:'Hva skjuler Mort?'},p));}
let answers=0;for(const p of players){const s=ok(await call({action:'state',code},p));for(const task of s.me.tasks??[])if(!task.submitted){ok(await call({action:'answer',code,expectedRound:2,matchupId:task.id,lines:['Unikt svar '+answers++]},p));}}
state=ok(await call({action:'state',code},h));assert.equal(state.room.phase,'vote');assert.equal(state.answers.length,5);assert.equal(new Set(state.answers.map(a=>a.text)).size,5);
const screen=ok(await call({action:'screen_link',code},h));assert.equal(ok(await call({action:'screen_state',code,screenToken:screen.screenToken})).room.phase,'vote');
console.log('PASS: six-human Comeback, 15s setup cap, all five submitted answers visible for voting, TV opens after start.');
}finally{await db.close();}
