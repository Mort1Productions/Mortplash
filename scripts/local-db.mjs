// Isolated PostgreSQL/WASM test fixture. Never connects to the live project.
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
const { PGlite } = await import(process.env.MORTPLASH_PGLITE_MODULE || '@electric-sql/pglite');
const root = new URL('../', import.meta.url);
export const hash = value => createHash('md5').update(value).digest('hex').repeat(2);
export async function createLocalDb({flow=false,party=false,remix=false,studio=false,traffic=true,reliability=true,current=false,release760=current}={}) {
  if(current&&!studio) throw new Error('Current database fixture requires studio:true');
  if(release760&&!current) throw new Error('7.6.0 fixture requires current:true');
  const db = new PGlite();
  // PGlite omits pgcrypto and Supabase Realtime. These fixture-only substitutes
  // exercise game authorization and state transitions, not crypto or broadcasts.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema extensions; grant usage on schema extensions to service_role;
    create function extensions.digest(text,text) returns bytea language sql immutable as $$ select decode(md5($1)||md5($1),'hex') $$;
    create function extensions.gen_random_bytes(integer) returns bytea language sql volatile as $$ select decode(string_agg(replace(gen_random_uuid()::text,'-',''),''),'hex') from generate_series(1,ceil($1/16.0)::integer) $$;
    create function extensions.crypt(text,text) returns text language sql immutable as $$ select md5($1||$2) $$;
    create schema realtime; grant usage on schema realtime to service_role;
    create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$ select $$;
  `);
  for (const file of ['backend/baseline/schema.sql', 'backend/baseline/web-auth.sql', 'backend/avatar-update.sql', 'backend/matchup-update.sql']) {
    await db.exec(await readFile(new URL(file, root), 'utf8'));
  }
  if(flow||party||remix||studio)await db.exec(await readFile(new URL('backend/question-flow-update.sql',root),'utf8'));
  if(party||remix||studio)await db.exec(await readFile(new URL('backend/party-update.sql',root),'utf8'));
  if(studio||remix||(party&&process.env.MORTPLASH_REMIX_COMPAT==='1')||((party||remix)&&process.env.MORTPLASH_STUDIO_COMPAT==='1'))await db.exec(await readFile(new URL('backend/remix-update.sql',root),'utf8'));
  if(studio||((party||remix)&&process.env.MORTPLASH_STUDIO_COMPAT==='1'))await db.exec(await readFile(new URL('backend/studio-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/controller-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/word-catalog-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/editor-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/themes-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/lobby-theme-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/flow-repair-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/theme-spin-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/theme-rotation-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/character-builder-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/illustrated-figures-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/game-start-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/host-permissions-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/inactivity-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/minigame-bots-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/highscores-update.sql',root),'utf8'));
  if(studio)await db.exec(await readFile(new URL('backend/content-610.sql',root),'utf8'));
  if(studio&&traffic)await db.exec(await readFile(new URL('backend/traffic-update.sql',root),'utf8'));
  if(studio&&traffic&&reliability)await db.exec(await readFile(new URL('backend/reliability-update.sql',root),'utf8'));
  // Explicit current-schema opt-in; keep legacy suites on their original fixture.
  if(current){
    for(const file of [
      'premium-update.sql','quiz-update.sql','quiz-seed.sql','quiz-verified-721.sql','question-rotation-723.sql',
      'quiz-verified-730.sql','quiz-modifiers-740.sql','quiz-bots-741.sql',
      'mort1-private-host-750.sql','content-visibility-750.sql','global-capacity-759.sql'
      // The December 16 content refresh is a live-data-specific wording patch.
      // Its exact production function text is not in the historical fixture;
      // keep synthetic/legacy seed wording here and test live anchors separately.
    ]) await db.exec(await readFile(new URL('backend/'+file,root),'utf8'));
  }
  if(release760){
    for(const file of [
      'word-submission-retirement-760.sql','question-bank-editor-760.sql',
      'classic-theme-round-two-760.sql','quiz-gamble-difficulty-760.sql',
      'question-bank-publish-760.sql'
    ]) await db.exec(await readFile(new URL('backend/'+file,root),'utf8'));
  }
  const gateway = randomBytes(32).toString('hex');
  await db.query("insert into mortplash_private.settings(key,value) values('web_gateway_key',$1),('gateway_sha256',$2)", [gateway,hash(gateway)]);
  async function call(body, { hostToken='', token='',clientIp='local-test' }={}) {
    return db.transaction(async transaction => {
      await transaction.exec('set local role service_role');
      const result = await transaction.query('select public.mortplash_web_api($1::jsonb,$2,$3,$4) as result', [JSON.stringify(studio?{...body,flowVersion:4}:remix?{...body,flowVersion:4}:party?{...body,flowVersion:3}:flow?{...body,flowVersion:2}:body),hostToken,token,clientIp]);
      return result.rows[0].result;
    });
  }
  async function host(name='LocalHost') {
    const hostToken = randomBytes(32).toString('hex');
    await db.query("insert into mortplash_private.web_hosts values($1,'fixture-only') on conflict do nothing",[name]);
    await db.query('insert into mortplash_private.web_sessions values($1,$2,$3)',[hash(hostToken),name,Date.now()+28_800_000]);
    return {hostToken};
  }
  return {db,call,host};
}
