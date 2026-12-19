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
const {GameModePicker,QuizStage,QuizIntro,QuizModifiers,QUIZ_MODIFIERS,quizThemeIds,QuizGameplayHeader,QuizRoomDetails,usesQuizGameplayHeader}=await load('src/quiz.tsx');
const pick=renderToStaticMarkup(createElement(GameModePicker,{value:'quiz',learnAllowed:true,onChange(){}}));
assert.match(pick,/data-mode="classic"/);assert.match(pick,/data-mode="quiz"/);assert.match(pick,/data-mode="learn"/);assert.match(pick,/CLASSIC/);assert.match(pick,/QUIZ/);assert.doesNotMatch(pick,/5 rounds/);
const restrictedPick=renderToStaticMarkup(createElement(GameModePicker,{value:'quiz',quizOnly:true,onChange(){}}));
assert.match(restrictedPick,/<button[^>]*disabled=""[^>]*class="mode-locked"[^>]*aria-label="Classic — locked"/);
assert.match(restrictedPick,/class="[^"]*mode-lock/);assert.match(restrictedPick,/CLASSIC/);
assert.match(restrictedPick,/<button[^>]*class="selected"[^>]*aria-pressed="true"/);
assert.doesNotMatch(pick,/mode-locked|Classic — locked|Learn — locked/);
assert.match(pick,/<button[^>]*data-mode="learn"[^>]*aria-label="Learn"/);
assert.match(restrictedPick,/<button[^>]*disabled=""[^>]*data-mode="learn"[^>]*aria-label="Learn — locked"/);
for(const menu of [pick,restrictedPick]){
 assert.match(menu,/LEARN/);
 assert.equal((menu.match(/<button /g)||[]).length,3);
 assert.doesNotMatch(menu,/3 rounds|COMING SOON/);
}
assert.equal(quizThemeIds.length,20);assert.ok(!quizThemeIds.includes('t19'));
for(const asset of ['general-knowledge.webp','true-or-false.webp']){
 const webp=await readFile('public/quiz/'+asset);assert.equal(webp.toString('ascii',0,4),'RIFF');assert.equal(webp.toString('ascii',8,12),'WEBP');assert.equal(webp.toString('ascii',12,16),'VP8X');assert.ok(webp[20]&16,asset+' must have an alpha channel');
}
const quizCss=await readFile('src/quiz.css','utf8');assert.doesNotMatch(quizCss,/mask-image:radial-gradient/);
const base={room:{code:'TEST',gameMode:'quiz',phase:'write',round:1,maxRounds:3,questionNumber:1,prompt:'Which planet is closest to the Sun?'},players:[{id:'p',slot:0,nickname:'Mort',score:0,resultGain:0}],me:{id:'p',slot:0,nickname:'Mort',answer:null,vote:null},answers:[],stats:{players:1,answers:0,votes:0},quiz:{ordinal:1,options:['Mercury','Venus','Earth','Mars'],selected:null,duration:20}};
const markup=(state,other={})=>renderToStaticMarkup(createElement(QuizStage,{state,seconds:15,startedAt:0,endsAt:0,...other}));
const write=markup(base);assert.match(write,/Which planet is closest to the Sun/);assert.match(write,/Mercury/);assert.doesNotMatch(write,/quiz-option-0 correct/);assert.doesNotMatch(write,/Answer locked in/);
const locked=markup({...base,quiz:{...base.quiz,selected:0}});assert.match(locked,/Answer locked in/);assert.match(locked,/quiz-option-0 chosen/);
const resultState={...base,room:{...base.room,phase:'results'},players:[{...base.players[0],score:950,resultGain:950}],quiz:{...base.quiz,selected:0,correct:0,explanation:'Mercury is closest to the Sun.',counts:[1,0,0,0]}};
const result=markup(resultState,{seconds:8});
assert.match(result,/quiz-option-0 correct/);assert.match(result,/data-revealed="true"/);assert.equal((result.match(/class="quiz-correct-mark"/g)||[]).length,1);assert.equal((result.match(/class="quiz-incorrect-mark"/g)||[]).length,3);assert.doesNotMatch(write,/quiz-correct-mark|quiz-incorrect-mark|data-revealed/);assert.match(result,/Mercury is closest/);assert.doesNotMatch(result,/MORTCOINS EARNED/);const reward=markup(resultState,{seconds:4});assert.match(reward,/MORTCOINS EARNED/);assert.match(reward,/950/);assert.doesNotMatch(reward,/quiz-options/);const desktopAnswer=markup(resultState,{tv:true,compact:false,seconds:6});assert.match(desktopAnswer,/quiz-option-0 correct/);assert.doesNotMatch(desktopAnswer,/Leaderboard|MORTCOINS AWARDED|reveal-countdown/);
const desktop=markup(resultState,{tv:true,compact:false,seconds:5});assert.match(desktop,/tv-coin-reward/);assert.match(desktop,/Leaderboard/);assert.doesNotMatch(desktop,/quiz-options|reveal-countdown/);
const phoneHost=markup(resultState,{tv:true,compact:true,seconds:5});assert.match(phoneHost,/MORTCOINS AWARDED/);assert.doesNotMatch(phoneHost,/quiz-options/);
const truth=markup({...base,room:{...base.room,round:3},quiz:{ordinal:11,options:['True','False'],selected:null,duration:10}});assert.match(truth,/data-count="2"/);
const intro=renderToStaticMarkup(createElement(QuizIntro,{state:base}));assert.match(intro,/general-knowledge.webp/);assert.match(intro,/General Knowledge/);assert.doesNotMatch(intro,/Orders are simple/);const tfIntro=renderToStaticMarkup(createElement(QuizIntro,{state:{...base,room:{...base.room,round:3}}}));assert.match(tfIntro,/true-or-false.webp/);
const timing=await load('src/mortcoin-timing.ts');
assert.equal(timing.splitRewardPresentation('results','quiz',true,false),true);assert.equal(timing.splitRewardPresentation('results','quiz',true,true),true);assert.equal(timing.splitRewardPresentation('write','quiz',true,false),false);
assert.equal(timing.isRewardScene(6),false);assert.equal(timing.isRewardScene(5),true);
assert.equal(timing.rewardStart(1000,11000,true),6000);assert.equal(timing.rewardStart(1000,11000,false),1000);
for(const points of [10,100,950,10000]){const n=timing.coinCount(points),arr=Array.from({length:n},(_,i)=>timing.coinArrival(i,n));assert.equal(arr.at(-1),1);assert.ok(arr.every((v,i)=>i===0||v>arr[i-1]));assert.ok(new Set(arr.slice(1).map((v,i)=>Math.round((v-arr[i])*10000))).size>1);for(let i=0;i<n;i++)assert.ok(Math.abs(timing.coinProgress(arr[i],n)-(i+1)/n)<1e-8);}
const bank=await readFile('backend/quiz-seed.sql','utf8');assert.ok(!bank.includes("('t19-"));assert.equal((bank.match(/^\('/gm)||[]).length,210);
const audio=await load('src/show-audio.ts');assert.equal(audio.showEvent(base).key,'TEST:1:quiz-question:1');assert.equal(audio.showEvent({...base,room:{...base.room,phase:'results'}}).cue,'reveal');
console.log('PASS: Quiz picker, 20 public themes, round intro asset, answer options, locked answer, correct reveal and audio cues.');

const modifierMenu=renderToStaticMarkup(createElement(QuizModifiers,{value:[...QUIZ_MODIFIERS],onChange(){}}));
assert.equal(QUIZ_MODIFIERS.length,6);
for(const name of ['Double or Nothing','Mystery Question','Closest Wins','Answer Streaks','Underdog','Final Gamble'])assert.match(modifierMenu,new RegExp(name));
const mystery=markup({...base,quiz:{...base.quiz,kind:'mystery'}});assert.match(mystery,/MYSTERY QUESTION/);
const double=markup({...base,quiz:{...base.quiz,kind:'normal',doubleAvailable:true,streakEnabled:true,streak:2}});assert.match(double,/DOUBLE OR NOTHING/);assert.match(double,/STREAK/);
const guess=markup({...base,quiz:{...base.quiz,kind:'closest',options:[]}});assert.match(guess,/LOCK GUESS/);assert.doesNotMatch(guess,/quiz-option-0/);
const closestResult=markup({...resultState,quiz:{...resultState.quiz,kind:'closest',options:[],target:42195,guesses:[{name:'Mort',guess:42000,points:300}]}},{tv:true,seconds:8});assert.match(closestResult,/42,195/);assert.doesNotMatch(closestResult,/\+300/);
const setup={...base,room:{...base.room,phase:'setup',round:3,questionNumber:5,prompt:null},quiz:{ordinal:15,kind:'gamble',options:[],selected:null,duration:15,wagerMax:300,wager:null}};
assert.match(markup(setup),/LOCK WAGER/);assert.match(markup(setup,{tv:true}),/wagers locked/);assert.doesNotMatch(markup(setup),/Mercury/);
assert.equal(audio.showEvent(setup).key,'TEST:3:quiz-wager:5');assert.equal(audio.showEvent({...base,quiz:{...base.quiz,kind:'mystery'}}).cue,'round');
const loss=markup({...resultState,players:[{...base.players[0],score:200,resultGain:-300}]},{seconds:4});assert.match(loss,/MORTCOINS LOST/);assert.match(loss,/data-final="-300"/);
console.log('PASS: six Quiz modifier controls, numeric reveal, private wager stage, loss display and phase-bound audio cues.');

const headerState={...base,room:{...base.room,questionCount:5,questionOrdinal:1,questionLanguage:'nb'}};
const headerMarkup=(state,seconds=10)=>renderToStaticMarkup(createElement(QuizGameplayHeader,{state,seconds,logo:createElement('a',{className:'image-logo'},'Logo'),menu:createElement('details',{className:'host-menu'},createElement('summary',null,'Menu'),createElement(QuizRoomDetails,{state}))}));
assert.equal(usesQuizGameplayHeader(headerState),true);
assert.equal(usesQuizGameplayHeader({...headerState,room:{...headerState.room,phase:'setup'}}),true);
assert.equal(usesQuizGameplayHeader({...headerState,room:{...headerState.room,phase:'lobby'}}),false);
assert.equal(usesQuizGameplayHeader({...headerState,room:{...headerState.room,phase:'finished'}}),false);
assert.equal(usesQuizGameplayHeader({...headerState,room:{...headerState.room,gameMode:'classic'}}),false);
assert.match(headerMarkup(headerState),/GENERAL KNOWLEDGE/);
assert.match(headerMarkup(headerState),/QUESTION 1 \/ 5/);
assert.match(headerMarkup(headerState),/ROUND 1 \/ 3/);
assert.match(headerMarkup(headerState),/role="timer"/);
assert.match(headerMarkup(headerState),/<details class="host-menu">.*ROOM DETAILS.*Questions: Norwegian/);
const finalHeader={...setup,room:{...setup.room,questionOrdinal:15}};
assert.match(headerMarkup(finalHeader),/FINAL QUESTION/);
assert.match(headerMarkup(finalHeader),/TRUE OR FALSE/);
assert.match(headerMarkup(finalHeader),/ROUND 3 \/ 3/);
assert.doesNotMatch(headerMarkup({...finalHeader,room:{...finalHeader.room,phase:'results'}}),/role="timer"/);
assert.doesNotMatch(markup(headerState,{tv:true,headerContext:true}),/quiz-round-name|quiz-meta|role="timer"/);
assert.match(markup(headerState),/quiz-round-name/);
assert.match(markup(headerState),/role="timer"/);
assert.doesNotMatch(markup(finalHeader,{tv:true,headerContext:true}),/quiz-meta|role="timer"/);
assert.match(markup(finalHeader,{tv:true,headerContext:true}),/FINAL GAMBLE/);
assert.match(markup(resultState,{tv:true,headerContext:true,seconds:4}),/MORTCOINS AWARDED/);
console.log('PASS: full-width Quiz TV header, final-question label, single countdown, room metadata in menu, player and Classic isolation.');
