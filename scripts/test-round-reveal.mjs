import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
let db;
try {
  ({db}=await createLocalDb());
  for(const result of await db.exec(await readFile(new URL('../backend/test-round-reveal.sql',import.meta.url),'utf8')))for(const row of result.rows??[])if(row.verification)console.log(row.verification);
}catch(error){console.error('Round reveal verification failed:',error.message,error.where??'');process.exitCode=1;}
finally{await db?.close();}
