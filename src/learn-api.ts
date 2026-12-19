import {apiEndpoint,publishableKey} from './config';
import {requestJson} from './request-json';
export const LEARN_SESSION='mortplash-learn-session';
export type LearnProfile={id:string;name:string;correct:number;attempts:number;age:number;subject:"math"|"english";coins:number;difficulty:number;avatar:number;unlocked:number;enabled?:boolean;thresholds?:number[]};
export type LearnQuestion={id:string;prompt:string;labels?:string[];options:number[];selected?:number;correct?:boolean;answer?:number;unlockedNow?:number|null};
export type LearnState={profile:LearnProfile&{thresholds:number[]};question:LearnQuestion;learnToken?:string};
export function getLearnToken(){try{return localStorage.getItem(LEARN_SESSION)||'';}catch{return '';}}
export function clearLearnToken(){try{localStorage.removeItem(LEARN_SESSION);}catch{}}
export async function learnApi<T>(action:string,data:Record<string,unknown>={},token=''):Promise<T>{
 const admin=action.startsWith('learn_admin_');
 let host='';if(admin)try{host=sessionStorage.getItem('mortplash-host-session')||'';}catch{}
 const {response,json}=await requestJson(apiEndpoint,{method:'POST',cache:'no-store',credentials:'omit',
  headers:{'Content-Type':'application/json',apikey:publishableKey,...(admin&&host?{'x-mortplash-host':host}:{}),...(!admin&&token?{Authorization:'Bearer '+token}:{})},
  body:JSON.stringify({action,...data})});
 if(!response.ok)throw Object.assign(new Error(typeof json?.error==='string'?json.error:'Please try again.'),{status:response.status});
 return json as T;
}

