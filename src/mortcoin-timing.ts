export const COIN_REWARD_MS=3200;
export const COIN_SCREEN_MS=5000;
export const rewardStart=(startedAt:number,endsAt:number,split:boolean)=>split&&endsAt>0?Math.max(startedAt,endsAt-COIN_SCREEN_MS):startedAt;
export const coinCount=(points:number)=>points<=0?0:Math.max(6,Math.min(28,Math.round(5+Math.sqrt(points)*.45)));
// The same deterministic, irregular schedule drives animation, counters and sound.
// No gameplay RNG, network calls or independent random clocks.
export const coinNoise=(i:number,count:number,salt=0)=>{const n=Math.sin((i+1)*127.1+count*311.7+salt*74.7)*43758.5453123;return n-Math.floor(n);};
export const coinArrival=(index:number,count:number)=>{
 if(count<=1||index>=count-1)return 1;
 const weight=(i:number)=>.28+Math.pow(coinNoise(i,count),2)*1.95;
 let total=0,partial=0;
 for(let i=0;i<count;i++){const w=weight(i);total+=w;if(i<=index)partial+=w;}
 return .22+.78*partial/total;
};
export const avatarRewardArrival=(count:number)=>count>0?coinArrival(0,count)*COIN_REWARD_MS:null;
export function coinProgress(progress:number,count:number){
 if(!count)return 1;
 let n=0;while(n<count&&progress>=coinArrival(n,count)-1e-7)n++;
 return n/count;
}

// The presentation and host sound use the identical five-second phase boundary.
export const isRewardScene=(seconds:number)=>seconds<=COIN_SCREEN_MS/1000;
export const splitRewardPresentation=(phase:string|undefined,mode:string|undefined,flow:boolean|undefined,compact:boolean)=>phase==='results'&&(mode==='quiz'||(compact&&!!flow));
