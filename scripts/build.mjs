import { build } from "vite";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
await build();
await mkdir("dist/client/host", { recursive: true });
await copyFile("dist/client/index.html", "dist/client/host/index.html");
await mkdir("dist/client/screen", { recursive: true });
await copyFile("dist/client/index.html", "dist/client/screen/index.html");
await mkdir("dist/client/play", { recursive: true });
await copyFile("dist/client/index.html", "dist/client/play/index.html");
console.log("Built one Worker website with /, /play, /host and /screen.");

const {version}=JSON.parse(await readFile('package.json','utf8'));
await writeFile('dist/client/version.json',JSON.stringify({version,deploymentSource:'github'})+'\n');
