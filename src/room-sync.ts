// Broadcasts contain invalidations only: always fetch authorised state via the API.
export function watchRoom(refresh:()=>Promise<unknown>,options:{mini:()=>boolean;finished:()=>boolean;hidden?:()=>boolean;miniDelay?:()=>number;wakeAt?:()=>number|undefined}={mini:()=>false,finished:()=>false}) {
 const hidden=options.hidden??(()=>document.hidden);
 let consumedWake:number|undefined;
 let disposed=false,connected=false,inflight=false,dirty=false,failures=0,timer:ReturnType<typeof setTimeout>|undefined,burst:ReturnType<typeof setTimeout>|undefined;
 const delay=()=>options.finished()?60000:Math.min(30000,(options.mini()?(options.miniDelay?.()??2000):connected?30000:5000)*2**failures);
 const schedule=()=>{clearTimeout(timer);const wake=options.wakeAt?.();const planned=!failures&&wake&&wake!==consumedWake?Math.max(100,wake-Date.now()+100):Infinity;if(!disposed)timer=setTimeout(()=>void run(),Math.min(delay()+Math.random()*250,planned));};
 async function run(){
  if(disposed)return;
  if(hidden()){schedule();return;}
  if(inflight){dirty=true;return;}
  inflight=true;clearTimeout(timer);const wake=options.wakeAt?.();if(wake&&wake<=Date.now()+250)consumedWake=wake;
  try{const result=await refresh();failures=result===false?Math.min(4,failures+1):0;}catch{failures=Math.min(4,failures+1);}
  finally{inflight=false;if(!disposed){schedule();if(dirty){dirty=false;updated();}}}
 }
 function updated(){if(disposed||hidden()||burst)return;burst=setTimeout(()=>{burst=undefined;void run();},200);}
 void run();
 return {reschedule:schedule,readStarted:()=>{clearTimeout(burst);burst=undefined;dirty=false;},updated,status:(status:string)=>{if(disposed)return;const was=connected;connected=status==='SUBSCRIBED';schedule();if(connected&&!was)updated();},resume:()=>void run(),stop:()=>{disposed=true;clearTimeout(timer);clearTimeout(burst);}};
}
