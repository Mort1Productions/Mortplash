import {apiEndpoint,publishableKey} from './config';
import {requestJson} from './request-json';

export type LearnProfile={id:string;name:string;correct:number;attempts:number;categories:number;age:number;subject:"math"|"english"|"norwegian";coins:number;difficulty:number;avatar:number;unlocked:number;enabled?:boolean;thresholds?:number[];advanced?:boolean;sessionLength?:number;mathSkills?:number[];readingSkills?:number[]};
export type LearnVisual={type:'picture';picture:string}|{type:'count';n:number}|{type:'add'|'subtract';a:number;b:number}|{type:'place';tens:number;ones:number}|{type:'clock';hour:number;minute:number}|{type:'shape';shape:string};
export type LearnQuestion={id:string;prompt:string;reverse:boolean;labels?:string[];options:number[];selected?:number;correct?:boolean;answer?:number;unlockedNow?:number|null;kind?:string|null;visual?:LearnVisual|null;optionPictures?:string[]|null;explanation?:string|null};
export type LearnState={profile:LearnProfile&{thresholds:number[]};question:LearnQuestion;session?:{length:number;answered:number;correct:number}};
export async function learnApi<T>(action:string,data:Record<string,unknown>={}):Promise<T>{

 let host='';try{host=sessionStorage.getItem('mortplash-host-session')||'';}catch{}
 const {response,json}=await requestJson(apiEndpoint,{method:'POST',cache:'no-store',credentials:'omit',
  headers:{'Content-Type':'application/json',apikey:publishableKey,...(host?{'x-mortplash-host':host}:{})},
  body:JSON.stringify({action,...data,learnVersion:9})});
 if(!response.ok)throw Object.assign(new Error(typeof json?.error==='string'?json.error:'Please try again.'),{status:response.status});
 return json as T;
}

