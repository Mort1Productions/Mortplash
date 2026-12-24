import { build } from "vite";
import { copyFile, mkdir, readFile, writeFile, rm, readdir } from "node:fs/promises";
await build();
// Retain source artwork, but never publish inactive portraits of real people.
for(const path of ['avatars/colleagues','avatars/memes','avatars/parts-v2','avatars/mort1-faces.png']){
 await rm('dist/client/'+path,{recursive:true,force:true});
}
const avatarEntries=await readdir('dist/client/avatars');
if(avatarEntries.some(name=>name!=='poo'))throw new Error('Unreviewed avatar asset in public build: '+avatarEntries.join(', '));
await mkdir("dist/client/host", { recursive: true });
await copyFile("dist/client/index.html", "dist/client/host/index.html");
await mkdir("dist/client/screen", { recursive: true });
await copyFile("dist/client/index.html", "dist/client/screen/index.html");
await mkdir("dist/client/play", { recursive: true });
await copyFile("dist/client/index.html", "dist/client/play/index.html");
await mkdir("dist/client/tv", { recursive: true });
await copyFile("dist/client/index.html", "dist/client/tv/index.html");
await mkdir("dist/client/learn/play", { recursive: true });
await copyFile("dist/client/index.html", "dist/client/learn/index.html");
await copyFile("dist/client/index.html", "dist/client/learn/play/index.html");
console.log("Built one Worker website with /, /play, /host, /screen and /tv.");

const {version}=JSON.parse(await readFile('package.json','utf8'));
await writeFile('dist/client/version.json',JSON.stringify({version,deploymentSource:'github'})+'\n');

// Keep transfer-sized source parts outside public/. Ship one seekable static MP4.
const film = Buffer.concat(await Promise.all(Array.from({length:32}, (_,i) =>
  readFile('media/mortmas/p'+String(i).padStart(2,'0')))));
const {createHash} = await import('node:crypto');
if(createHash('sha256').update(film).digest('hex') !== '95b010e62a2e034b3ae70371f9036675157436efda0bcc30ee0613cd2363a286'){
  throw new Error('Incomplete Mortmas film');
}
await writeFile('dist/client/mortmas/mortmas-2026.mp4', film);
