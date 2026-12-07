import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
const {code}=await transform(await readFile(new URL('../src/avatar-catalog.ts',import.meta.url),'utf8'),{loader:'ts',format:'esm'});
const {avatarOptions,getAvatar,isAvatarId,pickAvatarOptions}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
assert.equal(avatarOptions.length,28);assert.equal(new Set(avatarOptions.map(a=>a.id)).size,28);
for(let id=0;id<=32777;id++)assert.equal(getAvatar(id).id,id<28?id:id%10);
for(const bad of [-1,28,30011,null,undefined,'0',NaN,Infinity,1.5])assert.equal(isAvatarId(bad),false);
let seed=349435;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const seen=new Set(),sets=new Set();
for(let i=0;i<200;i++){
 const selected=i%2?avatarOptions[i%28].id:null,choices=pickAvatarOptions(selected,random);
 assert.equal(choices.length,8);assert.equal(new Set(choices.map(a=>a.id)).size,8);assert.ok(choices.every(a=>isAvatarId(a.id)));
 if(selected!==null)assert.ok(choices.some(a=>a.id===selected));
 choices.forEach(a=>seen.add(a.id));sets.add(choices.map(a=>a.id).join(','));
}
assert.equal(seen.size,28);assert.ok(sets.size>180);
console.log('PASS: twenty-eight poo characters, consistent legacy mapping, unique random eights cover the whole bank, and saved selection is retained.');
