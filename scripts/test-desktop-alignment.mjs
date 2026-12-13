// Desktop geometry regression using the actual stylesheet and representative DOM.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const css=(await Promise.all(['styles.css','matchup-styles.css','clean-styles.css','question-flow-styles.css','host-layout.css','studio-styles.css','show-layout.css','todo-release.css','quiz.css','theme-spin.css','mortplash-identity.css'].map(p=>readFile(new URL('../src/'+p,import.meta.url),'utf8')))).join('\n');
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 for(const [width,height] of [[1280,720],[1920,1080],[2560,1440],[3440,1440],[1366,600],[768,768]]){
  await page.setViewportSize({width,height});
  await page.setContent('<style>'+css+'</style><main class="mort-app tv-display" data-quiz-header="true" data-game-mode="quiz" data-phase="results"><header class="tv-topbar quiz-game-header"><a class="image-logo" style="height:72px"></a><div class="quiz-header-context"><strong>Norwegian Everyday Life</strong><span>FINAL QUESTION</span></div><div class="quiz-header-controls"><span class="quiz-header-round">ROUND 3 / 3</span><details class="host-menu"><summary>...</summary></details></div></header><div class="tv-content host-focus"><section class="tv-main"><div class="quiz-stage quiz-tv" style="height:300px"></div></section></div></main>');
  for(const selector of ['.tv-topbar','.quiz-header-context','.quiz-stage']){
   const r=await page.locator(selector).boundingBox();assert.ok(r&&Math.abs(r.x+r.width/2-width/2)<2,selector+' off center at '+width);
  }
  for(const label of ['WHICH THEME WILL IT BE?','NORWEGIAN EVERYDAY LIFE','THE LORD OF THE RINGS','DUNGEONS & DRAGONS']){
   await page.setContent('<style>'+css+'</style><section class="theme-spin"><div class="spin-stage"><div class="spin-title"></div><div class="spin-machine"><div class="spin-plaque">'+label+'</div></div><p>Starting in 3...</p></div></section>');
   const stage=await page.locator('.spin-stage').boundingBox();assert.ok(stage.y>=-1&&stage.y+stage.height<=height+1,'Roulette clipped');
   assert.ok(await page.locator('.spin-plaque').evaluate(e=>{const r=document.createRange();r.selectNodeContents(e);const a=r.getBoundingClientRect(),b=e.getBoundingClientRect();return a.x>=b.x-1&&a.right<=b.right+1&&a.y>=b.y-1&&a.bottom<=b.bottom+1;}),label+' overflows');
  }
  console.log('PASS desktop '+width+'×'+height);
 }
}finally{await browser.close();}
