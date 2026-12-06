// Continuous position: changing speed never resets the reel's index.
export function themeReelPosition(elapsed:number,count:number,selected:number){
 const t=Math.min(1,Math.max(0,elapsed/6000));
 return (count*4+Math.max(0,selected))*(1-(1-t)**3);
}
