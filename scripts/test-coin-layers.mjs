// Exercise actual drawn coins, not only static reward geometry.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {CoinBurst,CoinExplosion,Mortcoin} from './src/mortcoins';
const normal=createRoot(document.querySelector('#normal'));
const modal=createRoot(document.querySelector('#modal'));
function reward(points,steps,duration){
 const start=Date.now();
 return <span className="mortcoin-counter"><Mortcoin/><b>42</b><CoinBurst points={points} steps={steps} duration={duration} startedAt={start}/><CoinExplosion points={points} endsAt={start+5000} /></span>
}
window.startNormal=()=>normal.render(reward(750));
window.startModal=()=>{document.querySelector('dialog').showModal();modal.render(reward(5,5,1250));};
window.closeModal=()=>{modal.render(null);document.querySelector('dialog').close();};
window.clearNormal=()=>normal.render(null);
`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'iife',jsx:'automatic',loader:{'.css':'empty'}});
const {chromium}=await import(process.env.MORTPLASH_PLAYWRIGHT_MODULE||'playwright');
const runtime=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(runtime?await runtime.executablePath():undefined),headless:true,args:runtime?runtime.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'no-preference'});
 await page.setContent('<style>body{padding:120px 30px}.mortcoin-counter{display:inline-flex;width:60px;height:35px}svg{width:30px}.mortcoin-flight-layer{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999}dialog{position:fixed;inset:0;width:100%;height:100%;margin:0;padding:120px 30px;max-width:none;max-height:none}</style><div id="normal"></div><dialog><div id="modal"></div></dialog>');
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 await page.evaluate(()=>window.startNormal());
 const painted=selector=>page.waitForFunction(s=>{const canvas=document.querySelector(s);return !!canvas&&canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.some((v,i)=>i%4===3&&v>0)},selector);
 await painted('body>canvas');
 await page.evaluate(()=>window.startModal());
 await painted('dialog>canvas');
 assert.equal(await page.locator('body>canvas').count(),1);
 await page.evaluate(()=>window.closeModal());
 await page.locator('dialog>canvas').waitFor({state:'detached'});
 assert.equal(await page.locator('body>canvas').count(),1);
 await page.evaluate(()=>window.clearNormal());
 await page.locator('body>canvas').waitFor({state:'detached'});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>{window.startNormal();window.startModal()});
 await page.locator('dialog .mortcoin-counter').waitFor();
 assert.equal(await page.locator('canvas').count(),0);
 console.log('PASS actual body and modal coin pixels, isolated cleanup, reduced motion ('+browser.version()+')');
}finally{await browser.close()}
