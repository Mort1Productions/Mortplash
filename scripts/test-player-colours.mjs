import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
const code=(await build({entryPoints:['src/player-colours.ts'],bundle:true,write:false,format:'esm',platform:'node'})).outputFiles[0].text;
const {PLAYER_COLOURS,playerColour}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
assert.equal(PLAYER_COLOURS.length,12);
assert.equal(new Set(PLAYER_COLOURS.map(p=>p[0])).size,12);
for(let i=0;i<12;i++){assert.deepEqual(playerColour(i),{'--player-accent':PLAYER_COLOURS[i][0],'--player-base':PLAYER_COLOURS[i][1]});assert.deepEqual(playerColour(i),playerColour(i));}
for(const n of [undefined,-1,12,1.2,NaN])assert.equal(playerColour(n),undefined);
const css=await readFile('src/player-colours.css','utf8');
assert.match(css,/data-personal-colour/);assert.match(css,/data-revealed=true/);assert.match(css,/prefers-reduced-motion/);
assert.doesNotMatch(css,/\.answer-option/);assert.doesNotMatch(css,/\.quiz-option[^\{]*\{[^}]*var\(--player-/);
const game=await readFile('src/mortplash.tsx','utf8');
assert.match(game,/playerColour\(g\?\.me\?\.slot\)/);
assert.match(game,/data-player-colour=\{p.slot\}/);
assert.doesNotMatch(game.match(/<div className="answer-options">[^\n]+/)?.[0]??'',/playerColour|data-player-colour/);
console.log('PASS: 12 stable unique player colours, personal controls, anonymous votes and reveal scope');
