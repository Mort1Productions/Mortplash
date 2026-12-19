import {useEffect,useRef,useState} from 'react';
import QRCode from 'qrcode';
export function RoomQr({code}:{code:string}){
 const canvas=useRef<HTMLCanvasElement>(null),[failed,setFailed]=useState(false);
 const url=location.origin+'/play?room='+encodeURIComponent(code);
 useEffect(()=>{
  setFailed(false);
  const el=canvas.current;
  if(!el)return;
  // Integer module size and four-module opaque quiet zone. Keep machine-readable
  // even on a low-resolution TV; never draw a logo or effects over the modules.
  try{
   const qr=QRCode.create(url,{errorCorrectionLevel:'Q'}),scale=8,margin=4;
   el.width=el.height=(qr.modules.size+margin*2)*scale;
   const ctx=el.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
   ctx.fillStyle='#FFF3DC';ctx.fillRect(0,0,el.width,el.height);
   ctx.fillStyle='#29122F';
   for(let row=0;row<qr.modules.size;row++)for(let col=0;col<qr.modules.size;col++)
    if(qr.modules.get(row,col))ctx.fillRect((col+margin)*scale,(row+margin)*scale,scale,scale);
  }catch{setFailed(true);}
 },[url]);
 return <a href={url} className="room-qr" aria-label={'Join room '+code} title={'Scan to join '+code}><canvas ref={canvas} role="img" aria-label={'QR code for room '+code} hidden={failed}/>{failed&&<span>Join room</span>}</a>;
}
