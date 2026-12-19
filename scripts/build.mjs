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
