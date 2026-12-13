import {useId} from 'react';
// Generated English artwork, cropped from a transparent WebP atlas.
// Original Norwegian atlases and the eight English originals remain untouched.
const ids=['t1','t6','t9','t11','t12','t13','t14','t15','t16','t17','t18','t19','t20'];
export function hasEnglishThemeArt(id:string){return ids.includes(id);}
export function EnglishThemeArt({id,name}:{id:string;name:string}){
 const clip='english-theme-'+useId().replace(/:/g,''),i=ids.indexOf(id);
 if(i<0)return null;
 const x=(i%4)*384,y=Math.floor(i/4)*256;
 return <svg className="theme-logo" data-theme-art="en" data-theme={id} viewBox={`${x} ${y} 384 256`} role="img" aria-label={name} preserveAspectRatio="xMidYMid meet"><defs><clipPath id={clip}><rect x={x} y={y} width="384" height="256"/></clipPath></defs><image clipPath={`url(#${clip})`} href="/themes/english-atlas.webp" width="1536" height="1024"/></svg>;
}
