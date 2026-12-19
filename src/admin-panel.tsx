import {requestJson} from './request-json';
import {useEffect,useState,useRef,lazy,Suspense,type FormEvent} from 'react';
import {gameApi} from './game-api';
import {WordHub} from './word-hub';
import {QuestionBank} from './question-bank';
const LearnProfiles=lazy(()=>import('./learn').then(m=>({default:m.LearnProfiles})));
import {Version} from './version';
import {navigate} from './navigation';
import {hostPath} from './browser-compat';
import {Cloud,RefreshCw,LogOut,X} from 'lucide-react';
import {useLocale} from './locale';
type Room={code:string;phase:string;round:number;expired?:boolean};
type Session={loggedIn:boolean;username:string|null;rooms:Room[];activeRooms?:number;maxActiveRooms?:number;capabilities?:{wordBank?:boolean;quizOnly?:boolean;privateThemes?:boolean}};
type Capacity={status:'ok'|'unconfigured'|'unavailable';limit:number;used?:number;remaining?:number;resetAt:string;asOf?:string;estimated?:boolean;missing?:string[];reason?:string};
const interval=600000;
let capacityCache:{token:string;at:number;data:Capacity}|undefined,capacityPending:{token:string;promise:Promise<Capacity>}|undefined;
async function readCapacity():Promise<Capacity>{
 const token=sessionStorage.getItem('mortplash-host-session')||'';
 if(!token)throw Error('Please log in as Mort1.');
 if(capacityCache?.token===token&&Date.now()-capacityCache.at<interval&&Date.now()<Date.parse(capacityCache.data.resetAt))return capacityCache.data;
 if(capacityPending?.token===token)return capacityPending.promise;
 const promise=(async()=>{
 const {response:res,json}=await requestJson('/api/admin/capacity',{method:'GET',cache:'no-store',headers:{'x-mortplash-host':token}},12000);
 if(res.status===429)throw Error('Cloudflare request limit reached; see the dashboard.');
 if(res.status===401||res.status===403)throw Error('Session expired. Sign in as Mort1 again.');
 if(!res.ok)throw Error('Usage currently unavailable.');
 const data=json as Capacity;
 if(!['ok','unconfigured','unavailable'].includes(data.status)||!Number.isFinite(data.limit)||data.limit<=0||!Number.isFinite(Date.parse(data.resetAt))||(data.status==='ok'&&(!Number.isFinite(data.used)||!Number.isFinite(data.remaining))))throw Error('Usage currently unavailable.');
 capacityCache={token,at:Date.now(),data};return data;
 })();
 capacityPending={token,promise};try{return await promise;}finally{if(capacityPending?.promise===promise)capacityPending=undefined;}
}
function CapacityPanel(){
 const {t}=useLocale();
 const [data,setData]=useState<Capacity>(),[error,setError]=useState('');
 useEffect(()=>{let live=true,running=false;let timer:ReturnType<typeof setTimeout>|undefined;const load=async()=>{if(!live||document.hidden||running)return;running=true;try{const value=await readCapacity();if(live){setData(value);setError('');}}catch(e){if(live){setData(undefined);setError(e instanceof Error&&['Cloudflare request limit reached; see the dashboard.','Session expired. Sign in as Mort1 again.'].includes(e.message)?e.message:'Usage currently unavailable.');}}finally{running=false;clearTimeout(timer);if(live&&!document.hidden)timer=setTimeout(load,interval);}};const visibility=()=>{clearTimeout(timer);if(!document.hidden)void load();};void load();document.addEventListener('visibilitychange',visibility);return()=>{live=false;clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);};},[]);
 const pct=data?.status==='ok'&&typeof data.remaining==='number'?Math.max(0,Math.min(100,data.remaining/data.limit*100)):undefined;
 const reset=data?.resetAt?new Date(data.resetAt).toLocaleString('en-GB',{timeZone:'Europe/Oslo',weekday:'short',hour:'2-digit',minute:'2-digit'}):'00:00 UTC';
 return <section className="capacity-panel admin-group"><h3><Cloud size={19}/> {t('Cloudflare-kapasitet','Cloudflare capacity')}</h3>{pct!==undefined?<><strong className="capacity-value" style={{color:pct>50?'#a7eccd':pct>20?'#f4c779':'#ffadb9'}}>{pct.toFixed(1)}% {t('igjen','remaining')}</strong><div className="capacity-track" role="progressbar" aria-label={t('Estimert gjenværende Worker-kvote','Estimated remaining daily Worker requests')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{width:pct+'%',background:pct>50?'#39c97d':pct>20?'#ffbb4d':'#ee626c'}}/></div><p>{data?.used?.toLocaleString('en-US')} / {data?.limit.toLocaleString('en-US')} Worker requests</p><small>{t('Estimert kontoforbruk · Oppdatert','Account usage estimate · Updated')} {data?.asOf?new Date(data.asOf).toLocaleTimeString('en-GB'):'—'} · {t('Kan være forsinket','May be delayed')}</small></>:<p role="status">{error||(data?.status==='unconfigured'?t('Analytics er ikke konfigurert.','Analytics connection not configured.'):data?.status==='unavailable'?t('Analytics er midlertidig utilgjengelig.','Analytics temporarily unavailable.'):t('Sjekker kapasitet …','Checking capacity…'))}</p>}{data?.status==='unconfigured'&&<small>{t('Manglende innstillinger i aktiv Worker-versjon:','Missing settings in the active Worker version:')} {(data.missing??[]).filter(name=>['CF_ANALYTICS_TOKEN','CF_ANALYTICS_ACCOUNT_ID'].includes(name)).join(', ')||t('Ukjent','Unknown')}. {t('Legg dem til i Cloudflare → Settings → Variables and Secrets (runtime).','Add them in Cloudflare → Settings → Variables and Secrets (runtime).')}</small>}{data?.status==='unavailable'&&data.reason&&<small>{({invalid_account:'Check the Cloudflare account ID.',analytics_permissions:'Check the token has Account Analytics Read permission.',analytics_query:'Cloudflare rejected the analytics query. Check token permissions and account access.',analytics_account:'The token cannot see the configured account.'} as Record<string,string>)[data.reason]}</small>}<small>{t('100 000 Worker-forespørsler/dag · Nullstilles','100,000 Worker requests/day · Resets')} {reset}. {t('Statiske filer er unntatt. Supabase har egne grenser.','Static assets excluded. Supabase has separate limits.')}</small><a href="https://dash.cloudflare.com/" target="_blank" rel="noreferrer">Cloudflare dashboard</a></section>;
}

type GlobalRoom={code:string;host:string;phase:string;gameMode:string;round:number;lastActivityAt:number;abandoned:boolean;humans:number};
type GlobalCapacity={rooms:GlobalRoom[];activeRooms:number;limit:number;reservedForMort1:number;estimatedConnections:number;connectionLimit:number;warning:boolean};
function ServerCapacityPanel(){
 const [data,setData]=useState<GlobalCapacity>(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const live=useRef(false),pending=useRef(false);
 async function load(closeCode?:string){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');
  try{
   if(closeCode)await gameApi('admin_close_abandoned',{},closeCode);
   const value=await gameApi<GlobalCapacity>('admin_capacity');
   if(live.current)setData(value);
  }catch(e){if(live.current)setError(e instanceof Error?e.message:'Server capacity unavailable.');}
  finally{pending.current=false;if(live.current)setBusy(false);}
 }
 useEffect(()=>{live.current=true;void load();return()=>{live.current=false;};},[]);
 function closeRoom(r:GlobalRoom){if(confirm('Close inactive room '+r.code+' hosted by '+r.host+'? Its unfinished game data will be deleted.'))void load(r.code);}
 return <section className="admin-group">
  <div className="admin-group-head"><h3>Mortplash server</h3><button type="button" className="room-manage" aria-label="Refresh server capacity" disabled={busy} onClick={()=>void load()}><RefreshCw size={15}/></button></div>
  {error&&<p role="alert" className="admin-error">{error}</p>}
  {!data?<p>{busy?'Loading capacity…':'Capacity unavailable.'}</p>:<>
   <div className="word-row"><div><strong>Active games</strong><small>{data.reservedForMort1} slot reserved for Mort1</small></div><b>{data.activeRooms}/{data.limit}</b></div>
   <div className="capacity-track" role="progressbar" aria-label="Active game capacity" aria-valuemin={0} aria-valuemax={data.limit} aria-valuenow={Math.min(data.activeRooms,data.limit)}><i style={{width:Math.min(100,data.activeRooms/data.limit*100)+'%',background:data.warning?'#ffbb4d':'#39c97d'}}/></div>
   <div className="word-row"><div><strong>Estimated Realtime connections</strong><small>Human players + host and TV per game; not measured usage.</small></div><b>{data.estimatedConnections}/{data.connectionLimit}</b></div>
   {data.warning&&<p role="status" style={{color:'#f4c779'}}>Approaching room or estimated connection capacity.</p>}
   {data.rooms.length===0?<p>No active games.</p>:data.rooms.map(r=><div className="word-row admin-room" key={r.code}><div><strong>{r.code} · {r.host}</strong><small>{r.gameMode==='quiz'?'Quiz':'Classic'} · {r.phase==='lobby'?'Lobby':'Round '+r.round+' · '+r.phase} · {r.humans} players{r.abandoned?' · Inactive':''}</small></div>{r.abandoned&&<button type="button" className="room-manage" disabled={busy} onClick={()=>closeRoom(r)}>Close</button>}</div>)}
   <small>Room list updates when opened or refreshed. Inactive rooms can be closed after 15 minutes without gameplay activity.</small>
  </>}
  <a href="https://supabase.com/dashboard/org/azamixmemphsmbglmobg/usage" target="_blank" rel="noreferrer">Supabase usage dashboard</a>
 </section>;
}

type Tab='overview'|'rooms'|'content'|'questions'|'learn';
export function AdminPanel({standalone=false,onClose,onRoomChanged}:{standalone?:boolean;onClose?:()=>void;onRoomChanged?:()=>void}){
 const {t}=useLocale();
 const [session,setSession]=useState<Session|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[user,setUser]=useState(''),[password,setPassword]=useState('');
 const [tab,setTab]=useState<Tab>(()=>standalone&&new URLSearchParams(location.search).get('tab')==='rooms'?'rooms':'overview');
 const mounted=useRef(true);
 async function read(){const s=await gameApi<Session>();if(mounted.current)setSession(s);}
 useEffect(()=>{mounted.current=true;void read().catch(()=>{if(mounted.current)setError(t('Kunne ikke laste administrasjon.','Could not load administration.'));});return()=>{mounted.current=false;};},[]);
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){if(mounted.current)setError(e instanceof Error?e.message:t('Kunne ikke fullføre.','Could not complete action.'));}finally{if(mounted.current)setBusy(false);}}
 async function login(e:FormEvent){e.preventDefault();await run(async()=>{await gameApi('login',{username:user,password});setPassword('');await read();});}
 async function manage(r:Room){const remove=r.expired||r.phase==='finished'||r.phase==='lobby';if(!confirm(remove?t('Slette rom '+r.code+' permanent?','Delete room '+r.code+' permanently?'):t('Avslutte rom '+r.code+' for alle?','End room '+r.code+' for everyone?')))return;await run(async()=>{await gameApi(remove?'delete_room':'finish',{},r.code);await read();onRoomChanged?.();});}
 const privileged=session?.loggedIn&&session.username==='Mort1'&&session.capabilities?.wordBank===true&&session.capabilities?.quizOnly===false;
 const rooms=session?.rooms??[],active=rooms.filter(r=>!r.expired&&r.phase!=='finished');
 const tabs:{id:Tab;label:string}[]=[{id:'overview',label:t('Oversikt','Overview')},{id:'rooms',label:t('Rom','Rooms')},...(privileged?[{id:'content' as Tab,label:t('Ord','Words')},{id:'questions' as Tab,label:t('Spørsmål','Questions')},{id:'learn' as Tab,label:'Learn'}]:[])];
 const current=tabs.some(x=>x.id===tab)?tab:'overview';
 return <><header><h2 id="admin-title">{t('Administrasjon','Admin controls')}</h2><button type="button" aria-label={t('Lukk administrasjon','Close admin controls')} onClick={onClose??(()=>navigate(hostPath()))}><X size={22}/></button></header><div className="admin-panel">
 {error&&<p role="alert" className="word-message admin-error">{error}</p>}
 {!session?<><p>{error?t('Administrasjon utilgjengelig.','Administration unavailable.'):t('Laster administrasjon …','Loading administration…')}</p>{error&&<nav className="word-tabs"><button disabled={busy} onClick={()=>void run(read)}>{t('Prøv igjen','Retry')}</button></nav>}</>:!session.loggedIn?<form className="public-word-form" onSubmit={login}><label>{t('Brukernavn','Username')}<input autoComplete="username" value={user} onChange={e=>setUser(e.target.value)} required/></label><label>{t('Passord','Password')}<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label><nav className="word-tabs"><button type="submit" className="selected" disabled={busy}>{t('Logg inn','Sign in')}</button></nav></form>:<>
 <nav className="word-tabs admin-tabs" aria-label={t('Administrasjon','Administration')}>{tabs.map(x=><button key={x.id} type="button" aria-pressed={current===x.id} className={current===x.id?'selected':''} onClick={()=>setTab(x.id)}>{x.label}</button>)}</nav>
 {current==='overview'&&<>{privileged&&<CapacityPanel/>}{privileged&&<ServerCapacityPanel/>}<section className="admin-group"><div className="word-row"><div><strong>{t('Aktive rom','Active rooms')}</strong></div><b>{session.activeRooms??active.length}/{session.maxActiveRooms??3}</b></div><div className="word-row"><div>{t('Avsluttede rom i listen','Finished rooms in list')}</div><b>{rooms.filter(r=>r.phase==='finished').length}</b></div><div className="word-row"><div><strong>{session.username}</strong><small>{privileged?t('Administrator','Administrator'):t('Quiz-vert','Quiz host')}</small></div>{standalone&&<button type="button" className="room-manage" disabled={busy} onClick={()=>void run(async()=>{await gameApi('logout');capacityCache=undefined;setTab('overview');setSession(null);await read();})}><LogOut size={14}/> {t('Logg ut','Sign out')}</button>}</div></section></>}
 {current==='rooms'&&<section className="admin-group"><div className="admin-group-head"><h3>{t('Dine rom','Your rooms')} · {session.activeRooms??active.length}/{session.maxActiveRooms??3}</h3><button type="button" className="room-manage" aria-label={t('Oppdater rom','Refresh rooms')} disabled={busy} onClick={()=>void run(read)}><RefreshCw size={15}/></button></div>{rooms.length===0?<p>{t('Ingen rom.','No rooms.')}</p>:rooms.map(r=><div className="word-row admin-room" key={r.code}><div><strong>{r.code}</strong><small>{r.expired?t('Utløpt','Expired'):r.phase==='lobby'?'Lobby':r.phase==='finished'?t('Avsluttet','Finished'):t('Runde ','Round ')+r.round+' · '+r.phase}</small></div><button type="button" className="room-manage" disabled={busy} onClick={()=>void manage(r)}>{r.expired||r.phase==='finished'||r.phase==='lobby'?t('Slett','Delete'):t('Avslutt','End')}</button></div>)}</section>}
 {current==='content'&&privileged&&<WordHub host username={session.username} inline/>}
 {current==='questions'&&privileged&&<QuestionBank/>}
 {current==='learn'&&privileged&&<Suspense fallback={<p>Loading Learn…</p>}><LearnProfiles/></Suspense>}
 </>}
 <footer className="admin-footer"><Version/>{standalone&&<a href={hostPath()} onClick={e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();navigate(hostPath());}}>{t('Til vertssiden','Back to host')}</a>}</footer>
 </div></>;
}
