import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
// Keep source/test URLs readable; production media URLs change with the bytes.
export default defineConfig({plugins:[{
 name:'version-audio',enforce:'pre',
 transform(code,id){
  if(!id.includes('/src/')||!id.match(/\.tsx?$/))return;
  return code.replace(/\/(?:music|intro\/sfx)\/[^'"`?\s]+\.mp3/g,url=>{
   const file=resolve('public','.'+url);if(!existsSync(file))return url;
   return url+'?v='+createHash('sha256').update(readFileSync(file)).digest('hex').slice(0,12);
  });
 }
},react()],build:{target:['chrome94','edge111','firefox114','safari16.4'],outDir:'dist/client',emptyOutDir:true}});
