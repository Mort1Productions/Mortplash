import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
const {code}=await transform(await readFile(new URL('../src/avatar-catalog.ts',import.meta.url),'utf8'),{loader:'ts',format:'esm'});
const {avatarOptions,getAvatar,isAvatarId,pickAvatarOptions}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
assert.equal(avatarOptions.length,20);assert.equal(new Set(avatarOptions.map(a=>a.id)).size,20);
assert.equal(new Set(['brown','silver','beard'].map(f=>avatarOptions.filter(a=>a.family===f).map(a=>a.key.slice(f.length+1)).join(','))).size,3,'Each face gets a different meme mix');
for(const family of ['brown','silver','beard'])assert.equal(avatarOptions.filter(a=>a.family===family).length,4);
for(let id=0;id<=32777;id++){if(id>=30000&&id<=30011)assert.equal(getAvatar(id).id,id);else assert.equal(getAvatar(id).id,id%8,'Legacy identity '+id);}
for(const bad of [-1,8,9,29999,30012,32778,null,undefined,'30000',NaN,Infinity,1.5])assert.equal(isAvatarId(bad),false);
let seed=349435;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const seen=new Set(),sets=new Set();
for(let i=0;i<200;i++){
 const selected=i%2?avatarOptions[i%20].id:null,choices=pickAvatarOptions(selected,random);
 assert.equal(choices.length,8);assert.equal(new Set(choices.map(a=>a.id)).size,8);assert.ok(choices.every(a=>isAvatarId(a.id)));
 if(selected!==null)assert.ok(choices.some(a=>a.id===selected));
 choices.forEach(a=>seen.add(a.id));sets.add(choices.map(a=>a.id).join(','));
}
assert.equal(seen.size,20);assert.ok(sets.size>180);
console.log('PASS: 20 stable IDs, four variants per new face, every previous ID keeps its old display, unique random eights cover the whole bank, and saved selection is retained.');
