// Only this explicit admin endpoint invokes Worker code. Game and asset routing stay asset-first.
const SUPABASE_URL='https://zzdllythqruzbxyppuxe.supabase.co/functions/v1/mortplash-web';
const PUBLISHABLE_KEY='sb_publishable_7KKYz7WvvVRxA3IujGoDug_OLDm2of5';
const LIMIT=100000,TTL=600000;
let cached,pending;
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':'private, no-store','x-content-type-options':'nosniff'}});}
export function dayBounds(now=new Date()){const start=new Date(now);start.setUTCHours(0,0,0,0);const reset=new Date(start.getTime()+86400000);return {start:start.toISOString(),resetAt:reset.toISOString()};}
export async function capacity(request,env,fetcher=fetch,now=new Date()){
 if(request.method!=='GET')return json({error:'Method not allowed'},405);
 const token=request.headers.get('x-mortplash-host')||'';
 if(!/^[a-f0-9]{64}$/.test(token))return json({error:'Unauthorized'},401);
 try{
 const auth=await fetcher(SUPABASE_URL,{method:'POST',headers:{'content-type':'application/json',apikey:PUBLISHABLE_KEY,'x-mortplash-host':token},body:JSON.stringify({action:'session',code:'',flowVersion:4}),signal:AbortSignal.timeout(8000)});
 if(!auth.ok)return json({error:'Unauthorized'},403);
 const session=await auth.json();
 if(session.loggedIn!==true||session.username!=='Mort1'||session.capabilities?.wordBank!==true||session.capabilities?.quizOnly!==false)return json({error:'Forbidden'},403);
 const {start,resetAt}=dayBounds(now);
 const base={limit:LIMIT,resetAt,estimated:true};
 const missing=['CF_ANALYTICS_TOKEN','CF_ANALYTICS_ACCOUNT_ID'].filter(name=>typeof env[name]!=='string'||!env[name].trim());
 if(missing.length)return json({...base,status:'unconfigured',missing});
 const account=env.CF_ANALYTICS_ACCOUNT_ID.trim();
 if(!/^[a-f0-9]{32}$/.test(account))return json({...base,status:'unavailable',reason:'invalid_account'});
 const key=account+':'+start;
 if(cached?.key===key&&now.getTime()-cached.at<TTL)return json(cached.data);
 if(pending?.key===key)return json(await pending.promise);
 const promise=(async()=>{
 try{
 const result=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+env.CF_ANALYTICS_TOKEN.trim()},body:JSON.stringify({query:'query Usage($accountTag:string!,$start:Time!,$end:Time!){viewer{accounts(filter:{accountTag:$accountTag}){workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}){sum{requests}}}}}',variables:{accountTag:account,start,end:now.toISOString()}}),signal:AbortSignal.timeout(8000)});
 if(result.status===401||result.status===403)return {...base,status:'unavailable',reason:'analytics_permissions'};
 if(!result.ok)throw Error('Analytics unavailable');
 const body=await result.json(),accounts=body?.data?.viewer?.accounts;
 if(body.errors?.length)return {...base,status:'unavailable',reason:'analytics_query'};
 if(!Array.isArray(accounts)||accounts.length!==1)return {...base,status:'unavailable',reason:'analytics_account'};
 const rows=accounts[0].workersInvocationsAdaptive;
 if(!Array.isArray(rows)||rows.length>1)throw Error('Invalid aggregate');
 const used=rows.length?rows[0]?.sum?.requests:0;
 if(!Number.isFinite(used)||used<0)throw Error('Invalid count');
 return {...base,status:'ok',used:Math.ceil(used),remaining:Math.max(0,LIMIT-Math.ceil(used)),asOf:now.toISOString()};
 }catch{return {...base,status:'unavailable'};}
 })();
 pending={key,promise};try{const data=await promise;cached={key,at:now.getTime(),data};return json(data);}finally{if(pending?.promise===promise)pending=undefined;}
 }catch{return json({error:'Session verification unavailable'},503);}
}
export default {async fetch(request,env){if(new URL(request.url).pathname==='/api/admin/capacity')return capacity(request,env);return env.ASSETS.fetch(request);}};
