import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve('dist/client');await mkdir('qa',{recursive:true});
const server=createServer(async(req,res)=>{
 try{let p=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!p.startsWith(root+path.sep)&&p!==root)throw Error('Path');if((await stat(p)).isDirectory())p=path.join(p,'index.html');res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.mp3':'audio/mpeg','.webp':'image/webp'})[path.extname(p)]||'application/octet-stream'});res.end(await readFile(p));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const serverless=process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE?(await import(process.env.MORTPLASH_SERVERLESS_CHROMIUM_MODULE)).default:null;
const browser=await chromium.launch({executablePath:process.env.MORTPLASH_CHROMIUM||(serverless?await serverless.executablePath():undefined),headless:true,args:serverless?serverless.args.filter(a=>a!=='--single-process'):['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try{
 for(const lang of ['nb','en'])for(const [width,height] of [[320,568],[390,660],[1280,720],[1920,1080]]){
  const c=await browser.newContext({viewport:{width,height},reducedMotion:'no-preference'});
  await c.addInitScript(lang=>{localStorage.setItem('mortplash-ui-language',lang);HTMLMediaElement.prototype.play=function(){return Promise.resolve();};},lang);
  await c.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);await p.locator('.main-menu-card').first().waitFor();await p.waitForTimeout(850);
  assert.equal(await p.locator('.main-menu-card').count(),2);
  assert.equal(await p.locator('.main-menu-card').first().evaluate(e=>getComputedStyle(e,'::before').animationName),'menu-sheen');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const logo=await p.locator('.main-menu-shell>header').boundingBox();assert.ok(Math.abs(logo.x+logo.width/2-width/2)<2);
  if(width>=900){await p.locator('.main-menu-card').first().hover();await p.waitForTimeout(250);assert.ok(await p.locator('.main-menu-card').first().evaluate(e=>new DOMMatrixReadOnly(getComputedStyle(e).transform).m42<0),'Hover lifts the button after entrance animation');}
  await p.evaluate(()=>document.documentElement.toggleAttribute('data-motion-paused',true));
  assert.equal(await p.locator('.main-menu-card').first().evaluate(e=>getComputedStyle(e,'::before').animationPlayState),'paused');
  await p.emulateMedia({reducedMotion:'reduce'});assert.equal(await p.locator('.main-menu-card').first().evaluate(e=>getComputedStyle(e).animationName),'none');
  assert.equal(await p.locator('.main-menu-card').first().evaluate(e=>getComputedStyle(e,'::before').display),'none');
  if(lang==='nb'&&[390,1280].includes(width))await p.screenshot({path:`qa/shiny-menu-${width}.png`,animations:'disabled'});
  await p.locator('a[href="/play"]').click();await p.locator('.royal-skip').click();await p.locator('.join-card').waitFor();
  await p.locator('.entry-menu summary').click();assert.ok(await p.getByLabel('Språk / Language').isVisible());
  await p.goto(origin+'/host?view=admin');await p.locator('.royal-skip').click();await p.locator('.host-screen .button.primary').waitFor();assert.equal(await p.locator('.host-screen .button.primary').evaluate(e=>getComputedStyle(e,'::before').display),'none');if(lang==='nb'&&width===390)await p.screenshot({path:'qa/shiny-host-login.png',animations:'disabled'});await p.emulateMedia({reducedMotion:'no-preference'});assert.equal(await p.locator('.host-screen .button.primary').evaluate(e=>getComputedStyle(e,'::before').animationName),'menu-sheen');await c.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS: glossy menus in both languages at phone/desktop/TV widths; logo centred, hover/paused/reduced motion, /play navigation and language menu');
}catch(e){console.error(e.stack);process.exitCode=1;}finally{await browser.close();await new Promise(r=>server.close(r));}
