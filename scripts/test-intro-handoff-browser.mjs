import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve('dist/client');
const server=createServer(async(req,res)=>{
 try{
  let file=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);
  if(!file.startsWith(root+path.sep)&&file!==root)throw Error('Path');
  if((await stat(file)).isDirectory())file=path.join(file,'index.html');
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg'})[path.extname(file)]||'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const runtime=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(runtime?await runtime.executablePath():undefined),args:runtime?runtime.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
async function entry({blocked=false,musicOff=false,muted=false}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'no-preference'});
 await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await context.addInitScript(({blocked,musicOff,muted})=>{
  try{if(musicOff)localStorage.setItem('mortplash-music-phone','off');if(muted)localStorage.setItem('mortplash-sound','off');}catch{}
  window.__media=[];window.__allowAudio=!blocked;
  function record(el){if(!el.__rec){const r={el,url:el.src,playing:false,plays:0,pauses:0};el.__rec=r;window.__media.push(r);Object.defineProperty(el,'paused',{configurable:true,get:()=>!r.playing});Object.defineProperty(el,'currentTime',{configurable:true,writable:true,value:7});}return el.__rec;}
  HTMLMediaElement.prototype.play=function(){const r=record(this);r.plays++;if(!window.__allowAudio)return Promise.reject(new DOMException('Blocked','NotAllowedError'));r.playing=true;return Promise.resolve();};
  HTMLMediaElement.prototype.pause=function(){const r=record(this);r.pauses++;r.playing=false;};
 },{blocked,musicOff,muted});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);
 return {context,page};
}
async function settled(page){await page.waitForFunction(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-lobby.mp3')&&r.playing&&Math.abs(r.el.volume-.12)<.001));}
try{
 await mkdir('qa',{recursive:true});
 // Natural completion starts overlap before the 24.936-second intro file ends.
 const {context,page}=await entry();await page.locator('.royal-playing').waitFor();
 for(const width of [320,1280,1920]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await page.waitForFunction(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-lobby.mp3')&&r.playing),{},{timeout:26000});
 const before=await page.evaluate(()=>{const intro=window.__media.findLast(r=>r.url.endsWith('/music/mortplash-intro.mp3'));return {playing:intro.playing,volume:intro.el.volume};});
 assert.ok(before.playing&&before.volume>.2);
 await page.waitForTimeout(800);
 const during=await page.evaluate(()=>{const intro=window.__media.findLast(r=>r.url.endsWith('/music/mortplash-intro.mp3'));const lobby=window.__media.find(r=>r.url.endsWith('/music/mortplash-lobby.mp3'));return {intro:intro.el.volume,lobby:lobby.el.volume,playing:intro.playing&&lobby.playing};});
 assert.ok(during.playing&&during.intro<before.volume&&during.lobby>0&&during.lobby<.12);
 await page.locator('.royal-intro').waitFor({state:'detached',timeout:6000});await settled(page);
 assert.ok(await page.evaluate(()=>{const lobby=window.__media.filter(r=>r.url.endsWith('/music/mortplash-lobby.mp3'));return lobby.length===1&&lobby[0].el.currentTime===7&&window.__media.filter(r=>r.url.endsWith('/music/mortplash-intro.mp3')).every(r=>!r.playing);}));
 // One animated parent contains every face layer; thumbnails remain static.
 await page.locator('.figure-builder').waitFor();
 assert.equal(await page.locator('.figure-preview .figure-art [data-figure-part]').count(),5);
 assert.equal(await page.locator('.figure-preview .figure-art').evaluate(e=>getComputedStyle(e).animationName),'figure-sway');
 assert.equal(await page.locator('.figure-part .figure-art').first().evaluate(e=>getComputedStyle(e).animationName),'none');
 assert.equal(await page.evaluate(async()=>{const im=new Image();im.src='/avatars/figure-atlas-v1.png';await im.decode();return im.naturalWidth;}),1774);
 const snapshots=[];
 for(let i=0;i<8;i++){
  for(const tab of ['Øyne','Nese','Munn','Hår']){await page.getByRole('tab',{name:tab,exact:true}).click();await page.locator('.figure-part').nth(i).click();}
  snapshots.push(await page.locator('.figure-preview .figure-art').evaluate((e,i)=>{let svg=e.outerHTML;for(const node of e.querySelectorAll('[id]'))svg=svg.replaceAll(node.id,node.id+'-sample-'+i);return svg;},i));
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await page.locator('.figure-preview .figure-art').evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.evaluate(snapshots=>{document.body.innerHTML='<main style="display:grid;grid-template-columns:repeat(4,1fr);gap:24px;background:#302038;padding:32px">'+snapshots.map((s,i)=>'<div style="background:#fff0d8;border-radius:20px;padding:12px;text-align:center;color:#3b2638;font:bold 20px sans-serif">'+s+'<p>Variant '+(i+1)+'</p></div>').join('')+'</main>';},snapshots);
 await page.setViewportSize({width:1280,height:1000});await page.screenshot({path:'qa/atlas-variants.png',fullPage:true});await context.close();
 // Skip transfers ownership without pausing the intro on React's cleanup.
 const skipped=await entry();await skipped.page.getByRole('button',{name:/Hopp over/}).click();
 await skipped.page.waitForTimeout(250);
 assert.ok(await skipped.page.evaluate(()=>window.__media.some(r=>r.url.endsWith('/music/mortplash-intro.mp3')&&r.playing&&r.el.volume>0&&r.el.volume<.35)));
 await settled(skipped.page);await skipped.context.close();
 // Master mute interrupts a transition immediately and it cannot restart later.
 const silent=await entry();await silent.page.getByRole('button',{name:/Hopp over/}).click();
 await silent.page.getByRole('button',{name:'Slå på lyd',exact:true}).click();await silent.page.getByRole('button',{name:'Slå av lyd',exact:true}).click();
 await silent.page.waitForTimeout(2700);assert.ok(await silent.page.evaluate(()=>window.__media.every(r=>!r.playing)));await silent.context.close();
 for(const pref of [{musicOff:true},{muted:true}]){const p=await entry(pref);await p.page.getByRole('button',{name:/Hopp over/}).click();await p.page.waitForTimeout(2600);assert.ok(await p.page.evaluate(()=>window.__media.every(r=>!r.playing)));await p.context.close();}
 const blocked=await entry({blocked:true});await blocked.page.locator('.royal-audio-hint').waitFor();await blocked.page.evaluate(()=>window.__allowAudio=true);await blocked.page.getByRole('button',{name:'Slå på lyd',exact:true}).click();await blocked.page.locator('.royal-audio-hint').waitFor({state:'detached'});await blocked.page.getByRole('button',{name:/Hopp over/}).click();await settled(blocked.page);await blocked.context.close();
 assert.deepEqual(errors,[]);
 console.log('PASS: natural and skipped intro crossfades, no pause at scene cleanup, one continuous lobby playhead, mute/opt-out/autoplay recovery, atlas loading, all eight part sets, shared sway and reduced motion.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
