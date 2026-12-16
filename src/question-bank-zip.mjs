// Minimal ZIP container for OOXML. Export uncompressed; import stored or raw
// DEFLATE entries. Enforce bounded archive, inflated sizes and CRC.
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const MAX=32*1024*1024;
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const part=n=>new Uint8Array(n);
function concat(parts){const n=parts.reduce((a,b)=>a+b.length,0);if(n>MAX)throw Error('Workbook exceeds size limit.');const out=part(n);let off=0;for(const p of parts){out.set(p,off);off+=p.length;}return out;}
function pathOk(name){return /^[A-Za-z0-9_.\/\[\]-]+$/.test(name)&&!name.startsWith('/')&&!name.split('/').some(x=>x==='..'||x==='.'||!x);}
export function zipStore(files){
 const locals=[],central=[];let offset=0;
 const entries=Object.entries(files);
 if(entries.length>256)throw Error('Too many workbook entries.');
 for(const [name,text] of entries){
  if(!pathOk(name))throw Error('Invalid workbook entry path.');
  const n=enc.encode(name),data=typeof text==='string'?enc.encode(text):text,c=crc32(data);
  const l=part(30),v=view(l);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,c,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);
  const h=part(46),w=view(h);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,c,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);
  locals.push(l,n,data);central.push(h,n);offset+=l.length+n.length+data.length;
 }
 const directory=concat(central),e=part(22),v=view(e);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,directory.length,true);v.setUint32(16,offset,true);
 return concat([...locals,directory,e]);
}
export async function unzipWorkbook(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>MAX)throw Error('Invalid or oversized workbook.');
 const v=view(bytes);let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===bytes.length){end=i;break;}
 if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))throw Error('Unsupported ZIP archive.');
 const count=v.getUint16(end+10,true),start=v.getUint32(end+16,true),length=v.getUint32(end+12,true);
 if(count>256||count!==v.getUint16(end+8,true)||start+length!==end)throw Error('Invalid workbook directory.');
 let p=start,total=0;const entries=new Map();
 for(let i=0;i<count;i++){
  if(p+46>end||v.getUint32(p,true)!==0x02014b50)throw Error('Invalid workbook entry.');
  const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),compressed=v.getUint32(p+20,true),size=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),local=v.getUint32(p+42,true);
  if(p+46+nl+xl+cl>end||local+30>start||flags&1||![0,8].includes(method)||size>MAX||(total+=size)>MAX||v.getUint32(local,true)!==0x04034b50)throw Error('Unsupported or oversized workbook entry.');
  const name=dec.decode(bytes.subarray(p+46,p+46+nl));
  const lnl=v.getUint16(local+26,true),lxl=v.getUint16(local+28,true),dataStart=local+30+lnl+lxl;
  if(!pathOk(name)||entries.has(name)||dataStart+compressed>start||v.getUint16(local+8,true)!==method||dec.decode(bytes.subarray(local+30,local+30+lnl))!==name)throw Error('Invalid workbook entry name or length.');
  entries.set(name,{method,crc,compressed,size,dataStart});
  p+=46+nl+xl+cl;
 }
 if(p!==end)throw Error('Invalid workbook directory length.');
 return async name=>{
  const e=entries.get(name);if(!e)return undefined;
  let data=bytes.subarray(e.dataStart,e.dataStart+e.compressed);
  if(e.method===8){
   if(typeof DecompressionStream==='undefined')throw Error('This browser cannot open compressed Excel files.');
   const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();const parts=[];let n=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>e.size||n>MAX){await reader.cancel();throw Error('Invalid inflated workbook size.');}parts.push(value);}}finally{reader.releaseLock();}
   data=concat(parts);
  }
  if(data.length!==e.size||crc32(data)!==e.crc)throw Error('Corrupt workbook entry.');
  return dec.decode(data);
 };
}
