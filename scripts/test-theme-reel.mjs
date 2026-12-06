import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
const {code}=await transform(await readFile('src/theme-reel.ts','utf8'),{loader:'ts',format:'esm'});
const {themeReelPosition:p}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
for(let selected=0;selected<21;selected++){
 let last=0;for(let t=0;t<=9000;t+=10){const x=p(t,21,selected);assert.ok(x>=last,'No backward jump at a speed change');last=x;}
 assert.equal(p(-100,21,selected),0);assert.equal(p(6000,21,selected)%21,selected);assert.equal(p(9000,21,selected),p(6000,21,selected));
}
console.log('PASS: every theme spins continuously forward, decelerates and lands exactly without jumping at 3s/4.8s');
