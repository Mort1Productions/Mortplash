// Covers both connection and response-body stalls. No automatic mutation retries.
export async function requestJson(url:string,init:RequestInit,timeoutMs=15000){
 const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
 const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{reject(new Error('The connection timed out. Please try again.'));controller.abort();},timeoutMs);});
 try{return await Promise.race([(async()=>{const response=await fetch(url,{...init,signal:controller.signal});return {response,json:await response.json()};})(),timeout]);}
 finally{clearTimeout(timer);}
}
