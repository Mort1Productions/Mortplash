export const COIN_REWARD_MS=3200;
export const coinCount=(points:number)=>Math.max(6,Math.min(28,Math.round(5+Math.sqrt(Math.max(0,points))*.45)));
export const coinArrival=(index:number,count:number)=>.24+.76*(index+1)/count;
export function coinProgress(progress:number,count:number){
 return Math.max(0,Math.min(count,Math.floor((progress-.24)/.76*count+1e-7)))/count;
}
