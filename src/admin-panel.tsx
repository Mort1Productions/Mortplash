import {useEffect,useState,useRef,type FormEvent} from 'react';
import {gameApi} from './game-api';
import {WordHub} from './word-hub';
import {Version} from './version';
import {navigate} from './navigation';
import {Cloud,Shield,RefreshCw,Monitor,LogOut} from 'lucide-react';
type Room={code:string;phase:string;round:number;expired?:boolean};
type Session={loggedIn:boolean;username:string|null;rooms:Room[];activeRooms?:number;maxActiveRooms?:number;capabilities?:{wordBank?:boolean;quizOnly?:boolean;privateThemes?:boolean}};
type Capacity={status:'ok'|'unconfigured'|'unavailable';limit:number;used?:number;remaining?:number;resetAt:string;asOf?:string;estimated?:boolean};
const interval=600000;
let capacityCache:{token:string;at:number;data:Capacity}|undefined,capacityPending:{token:string;promise:Promise<Capacity>}|undefined;
async function readCapacity():Promise<Capacity>{
 const token=sessionStorage.getItem('mortplash-host-session')||'';
 if(!token)throw Error('Please log in as Mort1.');
 if(capacityCache?.token===token&&Date.now()-capacityCache.at<interval&&Date.now()<Date.parse(capacityCache.data.resetAt))return capacityCache.data;
 if(capacityPending?.token===token)return capacityPending.promise;
 const promise=(async()=>{
 const res=await fetch('/api/admin/capacity',{method:'GET',cache:'no-store',headers:{'x-mortplash-host':token},signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error('Usage currently unavailable.');
 const data=await res.json() as Capacity;
 if(!['ok','unconfigured','unavailable'].includes(data.status)||!Number.isFinite(data.limit)||!Number.isFinite(Date.parse(data.resetAt)))throw Error('Usage currently unavailable.');
 capacityCache={token,at:Date.now(),data};return data;
 })();
 capacityPending={token,promise};try{return await promise;}finally{if(capacityPending?.promise===promise)capacityPending=undefined;}
}
function CapacityPanel(){
 const [data,setData]=useState<Capacity>(),[error,setError]=useState('');
 useEffect(()=>{let live=true;let timer:ReturnType<typeof setTimeout>|undefined;const load=async()=>{if(!live||document.hidden)return;try{const value=await readCapacity();if(live){setData(value);setError('');}}catch{if(live)setError('Usage currently unavailable.');}finally{if(live&&!document.hidden)timer=setTimeout(load,interval);}};const visibility=()=>{clearTimeout(timer);if(!document.hidden)void load();};void load();document.addEventListener('visibilitychange',visibility);return()=>{live=false;clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);};},[]);
 const pct=data?.status==='ok'&&typeof data.remaining==='number'?Math.max(0,Math.min(100,data.remaining/data.limit*100)):undefined;
 const reset=data?.resetAt?new Date(data.resetAt).toLocaleString('en-GB',{timeZone:'Europe/Oslo',weekday:'short',hour:'2-digit',minute:'2-digit'}):'00:00 UTC';
 return <section className="admin-section capacity-panel"><h2><Cloud size={20}/> Cloudflare capacity</h2>{pct!==undefined?<><strong className="capacity-value" style={{color:pct>50?'#78f5ad':pct>20?'#ffc65b':'#ff8b91'}}>{pct.toFixed(1)}% remaining</strong><div className="capacity-track" role="progressbar" aria-label="Estimated remaining daily Worker requests" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{width:pct+'%',background:pct>50?'#39c97d':pct>20?'#ffbb4d':'#ee626c'}}/></div><p>{data?.used?.toLocaleString('en-US')} / {data?.limit.toLocaleString('en-US')} Worker requests</p><small>Account analytics estimate · Updated {data?.asOf?new Date(data.asOf).toLocaleTimeString('en-GB'): '—'} · May be delayed</small></>:<p role="status">{error||(data?.status==='unconfigured'?'Analytics connection not configured.':data?.status==='unavailable'?'Analytics temporarily unavailable.':'Checking capacity…')}</p>}<small>Free limit: 100,000 Worker requests/day · Resets {reset} · Static assets excluded. Supabase has separate limits.</small><a href="https://dash.cloudflare.com/" target="_blank" rel="noreferrer">Cloudflare dashboard</a></section>;
}
export function AdminPanel({standalone=false,onRoomChanged}:{standalone?:boolean;onRoomChanged?:()=>void}){
 const [session,setSession]=useState<Session|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[user,setUser]=useState(''),[password,setPassword]=useState('');
 const mounted=useRef(true);
 async function read(){const s=await gameApi<Session>();if(mounted.current)setSession(s);}
 useEffect(()=>{mounted.current=true;void read().catch(()=>{if(mounted.current)setError('Could not load administration.');});return()=>{mounted.current=false;};},[]);
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Could not complete action.');}finally{if(mounted.current)setBusy(false);}}
 async function login(e:FormEvent){e.preventDefault();await run(async()=>{await gameApi('login',{username:user,password});setPassword('');await read();});}
 async function manage(r:Room){const remove=r.expired||r.phase==='finished'||r.phase==='lobby';if(!confirm(remove?'Delete room '+r.code+' permanently?':'End room '+r.code+' for everyone?'))return;await run(async()=>{await gameApi(remove?'delete_room':'finish',{},r.code);await read();onRoomChanged?.();});}
 const privileged=session?.loggedIn&&session.username==='Mort1'&&session.capabilities?.wordBank===true&&session.capabilities?.quizOnly===false;
 const rooms=session?.rooms??[],active=rooms.filter(r=>!r.expired&&r.phase!=='finished');
 return <div className="admin-panel"><header><div><h1><Shield size={24}/> Admin controls</h1><Version/></div>{standalone&&<a href="/host" className="admin-nav" onClick={e=>{e.preventDefault();navigate('/host');}}>Host a game</a>}</header>{error&&<p role="alert" className="admin-error">{error}</p>}{!session?<p>{error?'Administration unavailable.':'Loading administration…'}</p>:!session.loggedIn?<form className="admin-login" onSubmit={login}><label>Username<input autoComplete="username" value={user} onChange={e=>setUser(e.target.value)} required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label><button disabled={busy}>Sign in</button></form>:<>
 <section className="admin-section"><h2>Account</h2><p><strong>{session.username}</strong> · {privileged?'Administrator':'Quiz host'}</p>{standalone&&<button disabled={busy} onClick={()=>void run(async()=>{await gameApi('logout');capacityCache=undefined;setSession(null);await read();})}><LogOut size={16}/> Sign out</button>}</section>
 {privileged&&<CapacityPanel/>}
 <section className="admin-section"><h2>Rooms <span>{session.activeRooms??active.length}/{session.maxActiveRooms??3}</span><button aria-label="Refresh rooms" disabled={busy} onClick={()=>void run(read)}><RefreshCw size={16}/></button></h2>{rooms.length===0?<p>No rooms.</p>:rooms.map(r=><div className="admin-room" key={r.code}><div><strong>{r.code}</strong><small>{r.expired?'Expired':r.phase==='lobby'?'Lobby':r.phase==='finished'?'Finished':'Round '+r.round+' · '+r.phase}</small></div><button disabled={busy} onClick={()=>void manage(r)}>{r.expired||r.phase==='finished'||r.phase==='lobby'?'Delete':'End'}</button></div>)}</section>
 {privileged&&<section className="admin-section"><h2>Content</h2><WordHub host username={session.username}/><small>Manage the existing word bank, submitted prompts and special-round settings.</small></section>}
 <section className="admin-section"><h2>Room overview</h2><p>{active.length} active · {rooms.filter(r=>r.phase==='finished').length} finished in the returned room list</p><small>Room list statistics, not lifetime totals.</small></section>
 </>}</div>;
}
