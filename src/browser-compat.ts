// Browser capability fallbacks shared by every entry point. Never use weak
// random identifiers for authentication, device secrets or the server lease.
export function createSyncClientId(source: Partial<Crypto>|undefined=globalThis.crypto):string|undefined {
 try {if(typeof source?.randomUUID==='function')return source.randomUUID();} catch {}
 try {
  if(typeof source?.getRandomValues!=='function')return undefined;
  const bytes=source.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
 }catch{return undefined;}
}
export function watchMediaChange(media:MediaQueryList,update:()=>void):()=>void{
 if(typeof media.addEventListener==='function'&&typeof media.removeEventListener==='function'){
  media.addEventListener('change',update);return()=>media.removeEventListener('change',update);
 }
 if(typeof media.addListener==='function'&&typeof media.removeListener==='function'){
  media.addListener(update);return()=>media.removeListener(update);
 }
 return()=>{};
}
// Older media implementations can return undefined or throw synchronously.
export function playMedia(audio:HTMLMediaElement):Promise<void>{
 try{return Promise.resolve(audio.play());}catch(error){return Promise.reject(error);}
}
export function isSmartTv(path:string,userAgent:string){
 return path.replace(/\/$/,'')==='/tv'||/web[o0]s|smart[ -]?tv|tizen|hbbtv|netcast|viera|bravia|android tv|googletv/i.test(userAgent);
}
export function hostPath(path=location.pathname){return path.replace(/\/$/,'')==='/tv'?'/tv':'/host';}

export type DisplayMode='auto'|'standard'|'tv';
const DISPLAY_KEY='mortplash-display-mode';
let displayPreference:DisplayMode='auto';
export function getDisplayMode():DisplayMode{
 try{const v=localStorage.getItem(DISPLAY_KEY);if(v==='auto'||v==='standard'||v==='tv')return v;}catch{}
 return displayPreference;
}
export function setDisplayMode(mode:DisplayMode){
 displayPreference=mode;
 try{localStorage.setItem(DISPLAY_KEY,mode);}catch{}
 window.dispatchEvent(new Event('mortplash-display-mode'));
}
export function resolveDisplayMode(mode:DisplayMode,path:string,userAgent:string){
 return mode==='tv'||(mode==='auto'&&isSmartTv(path,userAgent));
}
