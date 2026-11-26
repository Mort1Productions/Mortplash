import {readFile} from 'node:fs/promises';
import {createLocalDb} from './local-db.mjs';
let db;
try {
  ({db}=await createLocalDb());
  const result=await db.exec(await readFile(new URL('../backend/test-bots.sql',import.meta.url),'utf8'));
  for(const rowset of result)for(const row of rowset.rows??[])if(row.verification)console.log(row.verification);
}catch(error){console.error('Bot verification failed:',error.message,error.where??'');process.exitCode=1;}
finally{await db?.close();}
