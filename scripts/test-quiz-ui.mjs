import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFile,access} from 'node:fs/promises';
const require=createRequire(import.meta.url);
async function load(entry){
 const code=(await build({entryPoints:[entry],bundle:true,write:false,format:'cjs',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':'{}'}})).outputFiles[0].text;
 const mod={exports:{}};new Function('require','module','exports',code)(require,mod,mod.exports);return mod.exports;
}
const {GameModePicker,QuizStage,QuizIntro,quizThemeIds}=await load('src/quiz.tsx');
const pick=renderToStaticMarkup(createElement(GameModePicker,{value:'quiz',onChange(){}}));
assert.match(pick,/CLASSIC/);assert.match(pick,/QUIZ/);assert.doesNotMatch(pick,/5 rounds/);
assert.equal(quizThemeIds.length,20);assert.ok(!quizThemeIds.includes('t19'));
await access('public/brand/mortplash-logo-v4.webp');
const base={room:{code:'TEST',gameMode:'quiz',phase:'write',round:1,maxRounds:3,questionNumber:1,prompt:'Which planet is closest to the Sun?'},players:[{id:'p',slot:0,nickname:'Mort',score:0,resultGain:0}],me:{id:'p',slot:0,nickname:'Mort',answer:null,vote:null},answers:[],stats:{players:1,answers:0,votes:0},quiz:{ordinal:1,options:['Mercury','Venus','Earth','Mars'],selected:null,duration:20}};
const markup=(state,other={})=>renderToStaticMarkup(createElement(QuizStage,{state,seconds:15,startedAt:0,endsAt:0,...other}));
const write=markup(base);assert.match(write,/Which planet is closest to the Sun/);assert.match(write,/Mercury/);assert.doesNotMatch(write,/quiz-option-0 correct/);assert.doesNotMatch(write,/Answer locked in/);
const locked=markup({...base,quiz:{...base.quiz,selected:0}});assert.match(locked,/Answer locked in/);assert.match(locked,/quiz-option-0 chosen/);
const resultState={...base,room:{...base.room,phase:'results'},players:[{...base.players[0],score:950,resultGain:950}],quiz:{...base.quiz,selected:0,correct:0,explanation:'Mercury is closest to the Sun.',counts:[1,0,0,0]}};
const result=markup(resultState,{seconds:8});
assert.match(result,/quiz-option-0 correct/);assert.match(result,/Mercury is closest/);assert.doesNotMatch(result,/MORTCOINS EARNED/);const reward=markup(resultState,{seconds:4});assert.match(reward,/MORTCOINS EARNED/);assert.match(reward,/950/);assert.doesNotMatch(reward,/quiz-options/);const desktop=markup(resultState,{tv:true,compact:false,seconds:4});assert.match(desktop,/quiz-options/);assert.match(desktop,/Leaderboard/);
const truth=markup({...base,room:{...base.room,round:3},quiz:{ordinal:11,options:['True','False'],selected:null,duration:10}});assert.match(truth,/data-count="2"/);
const intro=renderToStaticMarkup(createElement(QuizIntro,{state:base}));assert.match(intro,/mortplash-logo-v4.webp/);assert.match(intro,/General Mort1/);assert.match(intro,/viewBox="0 0 580 720"/);assert.match(intro,/clipPath/);assert.doesNotMatch(intro,/Orders are simple/);
const bank=await readFile('backend/quiz-seed.sql','utf8');assert.ok(!bank.includes("('t19-"));assert.equal((bank.match(/^\('/gm)||[]).length,210);
const audio=await load('src/show-audio.ts');assert.equal(audio.showEvent(base).key,'TEST:1:quiz-question:1');assert.equal(audio.showEvent({...base,room:{...base.room,phase:'results'}}).cue,'reveal');
console.log('PASS: Quiz picker, 20 public themes, round intro asset, answer options, locked answer, correct reveal and audio cues.');
