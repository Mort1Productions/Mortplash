// Real CSS geometry for the actual group reward component. No live DB access;
// settled values keep the layout checks independent of the reward clock.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'node:http';
import {readFile,mkdir,stat} from 'node:fs/promises';
import path from 'node:path';

const require=createRequire(import.meta.url);
const js=(await build({entryPoints:['src/round-ui.tsx'],bundle:true,write:false,format:'cjs',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':'{}'}})).outputFiles[0].text;
const mod={exports:{}};new Function('require','module','exports',js)(require,mod,mod.exports);
const {TvCoinReward}=mod.exports;
const root=path.resolve('dist/client');
const cssPath=(await readFile(path.join(root,'index.html'),'utf8')).match(/href="(\/assets\/[^"]+\.css)"/)?.[1];
assert.ok(cssPath,'Build Mortplash before running reward layout checks');
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/fixture'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="'+cssPath+'"><body></body>');return;}
  const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)||!(await stat(file)).isFile())throw Error('not found');
  res.setHeader('Content-Type',({'.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE||'playwright');
const runtime=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(runtime?await runtime.executablePath():undefined),headless:true,args:runtime?runtime.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({reducedMotion:'reduce'});await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');
 await mkdir('qa',{recursive:true});
 const sizes=process.env.MORTPLASH_REWARD_NARROW==='1'?[[320,568],[390,844],[430,932]]:[[2048,961],[1920,1080],[1280,720],[1024,600],[768,768],[320,568],[390,844],[430,932]];
 const counts=process.env.MORTPLASH_REWARD_NARROW==='1'?[10,11,12]:process.env.MORTPLASH_REWARD_SINGLE==='1'?[1]:[1,2,3,4,5,6,7,8,9,10,11,12];
 for(const [width,height] of sizes){
  await page.setViewportSize({width,height});
  for(const count of counts){
   const players=Array.from({length:count},(_,i)=>({id:'fixture-'+i,avatarId:i,slot:i,nickname:i%3===0?'Bot '+(i+1):i%3===1?'MischiefMaker_1234':'WWWWWWWWWWWWWWWWWW',isBot:i%3===0,isPremium:i%3===2,score:i===0&&count===1?973:123456-i*1000,resultGain:i===0&&count===1?0:i%2===0?1000:-125}));
   const state={room:{code:'TEST',gameMode:'quiz',phase:'results',round:1,maxRounds:3,questionNumber:1},players,me:null,answers:[],stats:{players:count,answers:count,votes:0},roundWinners:[players[0]]};
   const markup=renderToStaticMarkup(createElement('main',{className:'mort-app tv-display','data-game-mode':'quiz','data-phase':'results','data-reward-scene':'true','data-quiz-header':'true'},createElement('div',{className:'tv-content host-focus'},createElement('section',{className:'tv-main'},createElement(TvCoinReward,{state,compact:width<=700,startedAt:0,endsAt:0})))));
   await page.evaluate(html=>{document.body.innerHTML=html;},markup);
   const metrics=await page.evaluate(()=>{
    const board=document.querySelector('.scoreboard'),rect=el=>el.getBoundingClientRect(),box=rect(board);
    const rows=[...board.querySelectorAll('.score-row')].map(r=>{
     const label=r.querySelector('.score-label'),name=label.querySelector('.score-name')||label,range=document.createRange();
     if(name===label)range.selectNode(label.firstChild);else range.selectNodeContents(name);
     const text=[...range.getClientRects()].filter(x=>x.width>0&&x.height>0);
     const b=rect(r),score=rect(r.querySelector(':scope > strong')),l=rect(label);
     const inside=child=>(child.width===0&&child.height===0)||child.left>=b.left-2&&child.right<=b.right+2&&child.top>=b.top-2&&child.bottom<=b.bottom+2;
     return {outside:[label,r.querySelector(':scope > strong'),...label.children,...r.querySelector(':scope > strong').children].filter(el=>!inside(rect(el))).map(el=>({class:el.className,box:rect(el).toJSON()})),name:name===label?label.firstChild.textContent:name.textContent,lines:new Set(text.map(x=>Math.round(x.top))).size,center:b.left+b.width/2,labelWidth:l.width,inside:inside(l)&&inside(score)&&text.every(inside)&&[...label.children,...r.querySelector(':scope > strong').children].every(el=>inside(rect(el))),overlap:l.right>score.left+2&&l.bottom>score.top+2&&l.top<score.bottom-2,rect:{x:b.left,y:b.top,w:b.width,h:b.height}};
    });
    return {rows,boardCenter:box.left+box.width/2,scroll:document.documentElement.scrollWidth,viewport:innerWidth};
   });
   const info=JSON.stringify({width,height,count,metrics});
   assert.equal(metrics.rows.length,count,info);
   assert.ok(metrics.scroll<=width+2,'Horizontal overflow: '+info);
   for(const r of metrics.rows){
    assert.ok(r.inside,'Clipped name or score: '+info);
    assert.ok(!r.overlap,'Name and score overlap: '+info);
    if(/^Bot \d+$/.test(r.name))assert.equal(r.lines,1,'Short bot name wraps: '+info);
   }
   if(count===1)assert.ok(Math.abs(metrics.rows[0].center-metrics.boardCenter)<3,'Single row not centered: '+info);
   if([1,12].includes(count)&&[2048,1280,320,390].includes(width))await page.screenshot({path:'qa/quiz-reward-'+width+'-'+count+'.png',fullPage:true});
  }
  console.log('PASS Quiz reward geometry '+width+'x'+height+' for '+counts.length+' player counts');
 }
 console.log('PASS all group reward layouts in Chromium '+browser.version());
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
