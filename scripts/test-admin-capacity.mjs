import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {capacity,dayBounds} from '../worker/admin-capacity.js';
const now=new Date('2026-12-14T16:00:00Z'),token='a'.repeat(64),req=new Request('https://mortplash.example/api/admin/capacity',{headers:{'x-mortplash-host':token}}),env={CF_ANALYTICS_ACCOUNT_ID:'b'.repeat(32),CF_ANALYTICS_TOKEN:'mock-secret'};
let authCalls=0,metricCalls=0;
const stub=async(url,init)=>{if(url.includes('supabase.co')){authCalls++;assert.equal(init.headers['x-mortplash-host'],token);return Response.json({loggedIn:true,username:'Mort1',capabilities:{wordBank:true,quizOnly:false}});}metricCalls++;assert.equal(init.headers.authorization,'Bearer mock-secret');assert.doesNotMatch(JSON.parse(init.body).query,/scriptName|dimensions/);assert.match(JSON.parse(init.body).query,/\$accountTag:string!,\$start:Time!/);assert.match(JSON.parse(init.body).query,/\$end:Time!/);return Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:1234}}]}]}}});};
assert.equal((await capacity(new Request(req.url),env,stub,now)).status,401);assert.equal(authCalls,0);
assert.equal((await capacity(req,env,async()=>Response.json({loggedIn:true,username:'Guest',capabilities:{quizOnly:true}}),now)).status,403);
assert.equal((await (await capacity(req,{},stub,now)).json()).status,'unconfigured');
const data=await(await capacity(req,env,stub,now)).json();assert.equal(data.remaining,98766);assert.equal(data.resetAt,'2026-12-15T00:00:00.000Z');assert.equal(data.estimated,true);
await capacity(req,env,stub,new Date(now.getTime()+1000));assert.equal(metricCalls,1);
assert.equal(dayBounds(new Date('2026-12-15T00:00:00Z')).start,'2026-12-15T00:00:00.000Z');
const panel=await readFile('src/admin-panel.tsx','utf8'),tv=await readFile('src/tv-screen.tsx','utf8'),wr=JSON.parse(await readFile('wrangler.jsonc','utf8')),css=await readFile('src/player-colours.css','utf8');
assert.doesNotMatch(panel,/useRoomSync|useGameSound|<Game\b|<QuizStage|gameApi\(['"]create/);assert.doesNotMatch(tv,/<Game initialHost embeddedHost/);assert.match(tv,/<AdminPanel/);
assert.deepEqual(wr.assets.run_worker_first,['/api/admin/capacity']);assert.match(css,/mort-correct-checker 2.5s linear infinite/);assert.match(css,/correct::before\{animation:none!important\}/);
console.log('PASS admin isolation, Mort1-only analytics authorization, UTC reset, cache, narrow Worker routing and correct-answer checker animation rules');

const adminCss=await readFile('src/admin-panel.css','utf8'),hub=await readFile('src/word-hub.tsx','utf8'),host=await readFile('src/host-page.tsx','utf8'),old=await readFile('src/host-layout.css','utf8');
assert.match(tv,/className="word-dialog host-admin-dialog"/);assert.match(host,/className="word-dialog admin-standalone"/);assert.match(panel,/className="word-tabs admin-tabs"/);assert.match(panel,/current==='content'&&privileged&&<WordHub host username=\{session.username\} inline/);assert.match(hub,/if\(!host\|\|username!=='Mort1'\)return null/);assert.match(hub,/if\(inline\)return <WordBox state=\{adminState\} defaultOpen\/>/);assert.match(panel,/current==='overview'&&<>\{privileged&&<CapacityPanel/);assert.doesNotMatch(old,/\.host-admin-dialog\{[^}]*background:/);assert.doesNotMatch(adminCss,/\.admin-section|#513072|#683e94/);console.log('PASS shared Words dialog, tabs and inline content, lazy admin tabs, no old competing dialog styles');

const unconfigured=await(await capacity(req,{},stub,now)).json();assert.deepEqual(unconfigured.missing,['CF_ANALYTICS_TOKEN','CF_ANALYTICS_ACCOUNT_ID']);assert.equal(wr.keep_vars,true);assert.equal((await(await capacity(req,{CF_ANALYTICS_TOKEN:'mock-secret'},stub,now)).json()).missing[0],'CF_ANALYTICS_ACCOUNT_ID');assert.doesNotMatch(JSON.stringify(unconfigured),/mock-secret/);const app=await readFile('src/main.tsx','utf8'),intro=await readFile('src/royal-intro.tsx','utf8');assert.match(app,/<IntroGate oncePerSession continueLobby=\{false\}><MainMenu\/><\/IntroGate>/);assert.doesNotMatch(app,/<IntroGate key=\{path\}/);assert.match(intro,/sessionStorage\.setItem\(INTRO_SESSION,'1'\)/);console.log('PASS main-page-only session intro, fade without lobby audio in admin, dashboard variable preservation and safe missing-binding diagnostics');

assert.match(panel,/<ServerCapacityPanel\/>/);assert.match(panel,/gameApi<GlobalCapacity>\('admin_capacity'\)/);assert.match(panel,/gameApi\('admin_close_abandoned',\{\},closeCode\)/);assert.match(panel,/not measured usage/);assert.match(panel,/r\.abandoned&&<button/);console.log('PASS server capacity UI wiring and estimated usage label');

const wrongType=await capacity(req,{...env,CF_ANALYTICS_ACCOUNT_ID:'c'.repeat(32)},async(url,init)=>url.includes('supabase.co')?stub(url,init):Response.json({errors:[{message:'secret details must not be returned'}]}),now);const failed=await wrongType.json();assert.equal(failed.reason,'analytics_query');assert.equal(failed.used,undefined);assert.doesNotMatch(JSON.stringify(failed),/secret details/);
const denied=await capacity(req,{...env,CF_ANALYTICS_ACCOUNT_ID:'d'.repeat(32)},async(url,init)=>url.includes('supabase.co')?stub(url,init):new Response('',{status:403}),now);assert.equal((await denied.json()).reason,'analytics_permissions');
console.log('PASS documented Cloudflare Time! variables, no fake zero, permission and query failures safely classified');
