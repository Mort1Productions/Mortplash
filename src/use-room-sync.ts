import {useEffect,useRef} from 'react';
import {watchRoom} from './room-sync';
import {supabaseUrl,publishableKey} from './config';
export function useRoomSync({code,enabled,refresh,phase,syncDriver}:{code:string;enabled:boolean;refresh:()=>Promise<unknown>;phase?:string;syncDriver?:boolean}){
 const latest=useRef({refresh,phase,syncDriver});latest.current={refresh,phase,syncDriver};
 useEffect(()=>{
  if(!enabled||!code)return;
  let disposed=false,disconnect:(()=>void)|undefined;
  const watcher=watchRoom(()=>latest.current.refresh(),{mini:()=>latest.current.phase==='mini',finished:()=>latest.current.phase==='finished',miniDelay:()=>latest.current.syncDriver===false?5000:2000});
  const read=(e:Event)=>{if((e as CustomEvent).detail?.code===code)watcher.readStarted();};window.addEventListener('mortplash-read-start',read);
  const visible=()=>{if(!document.hidden)watcher.resume();};document.addEventListener('visibilitychange',visible);window.addEventListener('online',visible);
  import('@supabase/supabase-js').then(({createClient})=>{
   if(disposed)return;
   const client=createClient(supabaseUrl,publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const channel=client.channel('mortplash:'+code).on('broadcast',{event:'updated'},watcher.updated).subscribe(watcher.status);
   disconnect=()=>{void client.removeChannel(channel);};
  }).catch(()=>watcher.status('CHANNEL_ERROR'));
  return()=>{disposed=true;watcher.stop();window.removeEventListener('mortplash-read-start',read);disconnect?.();document.removeEventListener('visibilitychange',visible);window.removeEventListener('online',visible);};
 },[code,enabled]);
}
