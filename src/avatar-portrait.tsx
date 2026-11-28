import {useId} from 'react';
// Native portrait frames preserve original pixels and proportions. Clip in image
// coordinates so no adjacent portrait can enter the frame at any display size.
const BOXES=[[82,19,338,349],[467,19,724,349],[856,2,1102,350],[1188,2,1525,352],[1583,0,1932,351],[57,401,373,727],[455,376,728,732],[788,377,1139,778],[1235,391,1496,732],[1613,394,1933,762]];
const CENTERS=[210,595,980,1360,1760,215,594,975,1365,1765],EYES=[190,190,190,190,205,588,576,587,588,591];
export function AvatarPortrait({id}:{id:number}){
 const clip='portrait-'+useId().replace(/[^a-zA-Z0-9_-]/g,''),[x,y,right,bottom]=BOXES[id];
 return <svg className="avatar-portrait" viewBox="0 0 100 100"><defs><clipPath id={clip}><rect x={x} y={y} width={right-x} height={bottom-y}/></clipPath></defs><g transform={`translate(${50-CENTERS[id]*.25} ${52-EYES[id]*.25}) scale(.25)`} clipPath={'url(#'+clip+')'}><image href="/avatars/mort1-faces.png?v=4.2.2" width="1983" height="793"/></g></svg>;
}
