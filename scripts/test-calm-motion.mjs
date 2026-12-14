import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
async function load(entry){const code=(await build({entryPoints:[entry],bundle:true,write:false,format:'cjs',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':'{}'}})).outputFiles[0].text;const mod={exports:{}};new Function('require','module','exports',code)(require,mod,mod.exports);return mod.exports;}
const {questionTheme}=await load('src/question-scene.tsx');
const state=(round,questionOrdinal,phase='write')=>({room:{round,questionOrdinal,phase,flowMode:true}});
for(let round=1;round<=3;round++){const expected=questionTheme(state(round,1));for(let i=2;i<=15;i++)assert.deepEqual(questionTheme(state(round,i)),expected);}
assert.notDeepEqual(questionTheme(state(1,1)),questionTheme(state(2,1)));
assert.equal(questionTheme(state(1,1,'lobby')),undefined);
const {avatarRewardArrival,coinArrival,COIN_REWARD_MS}=await load('src/mortcoin-timing.ts');
assert.equal(avatarRewardArrival(0),null);
for(let i=1;i<=28;i++)assert.equal(avatarRewardArrival(i),coinArrival(0,i)*COIN_REWARD_MS);
const css=await readFile('src/calm-motion.css','utf8');
assert.match(css,/prefers-reduced-motion/);assert.match(css,/data-motion-paused/);
console.log('PASS calm motion palette and first coin timing');
