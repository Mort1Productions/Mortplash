-- Additive v4 flow. Existing v1-v3 rooms keep their original engine.
alter table mortplash_private.rooms add column if not exists remix_flow boolean not null default false;
alter table mortplash_private.rooms add column if not exists remix_data jsonb not null default '{}';
alter table mortplash_private.rooms drop constraint if exists rooms_phase_check;
alter table mortplash_private.rooms add constraint rooms_phase_check check(phase in ('lobby','write','vote','results','finished','mini','mini_results','setup','shortlist'));
alter table mortplash_private.party_matchups add column if not exists custom_prompt text;
alter table mortplash_private.party_matchups add column if not exists context jsonb not null default '{}';
alter table mortplash_private.party_writers add column if not exists secret text;
alter table mortplash_private.party_writers add column if not exists partner uuid references mortplash_private.players(id) on delete set null;
create table if not exists mortplash_private.remix_settings (
 owner text primary key, config jsonb not null default '{"bots":true,"questions":true,"frequency":"occasional","specials":["all","rewrite","partners","smuggle","comeback","reverse"]}',last_mini text,last_special text
);
create table if not exists mortplash_private.remix_words (
 id uuid primary key default gen_random_uuid(),owner text not null,room_code text references mortplash_private.rooms(code) on delete set null,
 submitter uuid references mortplash_private.players(id) on delete set null, nickname text not null,
 category text not null check(category in ('noun','verb','phrase')),language text not null check(language in ('nb','en')),
 content text not null check(char_length(content) between 1 and 80),status text not null default 'pending' check(status in ('pending','accepted','dismissed')),created_at bigint not null default floor(extract(epoch from clock_timestamp())*1000)::bigint
);
create index if not exists mortplash_remix_writer_partner on mortplash_private.party_writers(partner);
create index if not exists mortplash_remix_words_owner on mortplash_private.remix_words(owner,status);
create index if not exists mortplash_remix_words_submitter on mortplash_private.remix_words(submitter,created_at);
create index if not exists mortplash_remix_words_room on mortplash_private.remix_words(room_code);
create table if not exists mortplash_private.remix_votes (
 matchup_id uuid not null references mortplash_private.party_matchups(id) on delete cascade,
 voter_id uuid not null references mortplash_private.players(id) on delete cascade,
 answer_id uuid not null references mortplash_private.party_answers(id) on delete cascade,
 primary key(matchup_id,voter_id,answer_id)
);
create index if not exists mortplash_remix_votes_answer on mortplash_private.remix_votes(answer_id);
create index if not exists mortplash_remix_votes_voter on mortplash_private.remix_votes(voter_id);
create table if not exists mortplash_private.remix_mini_scores (
 room_code text not null references mortplash_private.rooms(code) on delete cascade,
 player_id uuid not null references mortplash_private.players(id) on delete cascade, points integer not null default 0 check(points between 0 and 300),
 step integer not null default 0,streak integer not null default 0,last_at bigint not null default 0,
 primary key(room_code,player_id)
);
create index if not exists mortplash_remix_mini_player on mortplash_private.remix_mini_scores(player_id);
alter table mortplash_private.remix_settings enable row level security;
alter table mortplash_private.remix_words enable row level security;
alter table mortplash_private.remix_votes enable row level security;
alter table mortplash_private.remix_mini_scores enable row level security;
revoke all on mortplash_private.remix_settings,mortplash_private.remix_words,mortplash_private.remix_votes,mortplash_private.remix_mini_scores from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.remix_settings,mortplash_private.remix_words,mortplash_private.remix_votes,mortplash_private.remix_mini_scores to service_role;

create or replace function mortplash_private.remix_prompt(_mid uuid) returns text language sql stable security invoker set search_path='' as $$
 select coalesce(m.custom_prompt,mortplash_private.party_prompt(m.prompt_id,r.question_language,m.final)) from mortplash_private.party_matchups m join mortplash_private.rooms r on r.code=m.room_code where m.id=_mid;
$$;
create or replace function mortplash_private.remix_contains(_answer text,_word text) returns boolean language sql immutable security invoker set search_path='' as $$
 select lower(_word)=any(regexp_split_to_array(lower(_answer),'[^[:alnum:]_]+'));
$$;
create or replace function mortplash_private.remix_bot(_code text) returns text language plpgsql volatile security invoker set search_path='' as $$
#variable_conflict use_column
declare r mortplash_private.rooms%rowtype;w text;begin
 select * into r from mortplash_private.rooms where code=_code;
 if coalesce((r.remix_data->'config'->>'bots')::boolean,true) and random()<(case when r.remix_data->'config'->>'frequency'='often' then .8 else .4 end) then
  select x->>'content' into w from jsonb_array_elements(coalesce(r.remix_data->'bank','[]')) x where x->>'language'=r.question_language order by random() limit 1;
 end if;
 return coalesce(left(w,48),mortplash_private.bot_answer(r.question_language));end;$$;
create or replace function mortplash_private.remix_score(_code text,_player uuid,_round integer default null) returns integer language sql stable security invoker set search_path='' as $$
 select coalesce(sum(case when m.final then 200 when m.context->>'kind'='partners' then 50 when m.context->>'kind'='all' then 100 when m.context->>'kind' in ('comeback','reverse') then 200 else 100 end),0)::integer + coalesce((select sum(300) from mortplash_private.party_matchups cm join mortplash_private.rooms cr on cr.code=cm.room_code where cm.room_code=_code and cm.context->>'curator'=_player::text and cm.context?'finalists' and (_round is null or cm.round=_round) and (cm.round<cr.round or cr.phase='finished' or cr.result_kind='round') and exists(select 1 from mortplash_private.remix_votes cv where cv.matchup_id=cm.id)),0)::integer
 from mortplash_private.remix_votes v join mortplash_private.party_answers a on a.id=v.answer_id join mortplash_private.party_matchups m on m.id=a.matchup_id join mortplash_private.rooms r on r.code=m.room_code
 join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id
 where m.room_code=_code and (_round is null or m.round=_round) and (a.player_id=_player or (m.context->>'kind'='partners' and w.partner=_player))
 and (m.round<r.round or r.phase='finished' or r.phase in ('mini','mini_results') or r.result_kind='round' or m.position<r.active_matchup or (r.phase='results' and m.position=r.active_matchup));
$$;
create or replace function mortplash_private.remix_begin(_code text,_round integer) returns void language plpgsql security invoker set search_path='' as $$
#variable_conflict use_column
declare r mortplash_private.rooms%rowtype;ids uuid[];n integer;i integer;mid uuid;k text;word text;prompt text;bank jsonb;cfg jsonb;special text;trailer uuid;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 insert into mortplash_private.remix_settings(owner) values(r.host_user) on conflict do nothing;
 select config into cfg from mortplash_private.remix_settings where owner=r.host_user;
 select coalesce(jsonb_agg(jsonb_build_object('content',content,'category',category,'language',language)),'[]') into bank from mortplash_private.remix_words where owner=r.host_user and status='accepted';
 if _round=1 then
  if random()<.333333 then select value into special from jsonb_array_elements_text(coalesce(cfg->'specials','[]')) where value is distinct from (select last_special from mortplash_private.remix_settings where owner=r.host_user) order by random() limit 1;end if;
  update mortplash_private.rooms set remix_data=jsonb_build_object('special',special,'specialRound',2+floor(random()*greatest(1,r.max_rounds-2))::integer) where code=_code;
 end if;
 select * into r from mortplash_private.rooms where code=_code;
 k:=case when _round=r.max_rounds then 'finale' when _round=(r.remix_data->>'specialRound')::integer then coalesce(r.remix_data->>'special','duel') else 'duel' end;
 update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('kind',k,'bank',bank,'config',cfg,'stage',null,'setups','{}'::jsonb) where code=_code;
 if k not in ('duel','finale') then update mortplash_private.remix_settings set last_special=k where owner=r.host_user;end if;
 perform mortplash_private.party_begin(_code,_round);
 select array_agg(id order by random()) into ids from mortplash_private.players where room_code=_code;n:=cardinality(ids);
 if k in ('all','reverse','comeback') then
  delete from mortplash_private.party_matchups where room_code=_code and round=_round and position>1;
  select id into mid from mortplash_private.party_matchups where room_code=_code and round=_round;
  delete from mortplash_private.party_writers where matchup_id=mid;
  insert into mortplash_private.party_writers(matchup_id,room_code,round,player_id) select mid,_code,_round,unnest(ids);
  if k='comeback' then
   select p.id into trailer from mortplash_private.players p where p.room_code=_code order by mortplash_private.remix_score(_code,p.id),p.slot limit 1;
   delete from mortplash_private.party_writers where matchup_id=mid and player_id=trailer;
   update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('trailer',trailer) where code=_code;
  end if;
 end if;
 for mid in select id from mortplash_private.party_matchups where room_code=_code and round=_round loop
  update mortplash_private.party_matchups set context=jsonb_build_object('kind',k,'curator',case when k='comeback' then trailer else null end) where id=mid;
  prompt:=mortplash_private.remix_prompt(mid);
  if k='smuggle' then
   update mortplash_private.party_writers set secret=coalesce((select x->>'content' from jsonb_array_elements(bank) x where x->>'language'=r.question_language and x->>'content'~'^[[:alpha:]][[:alnum:]]{0,23}$' order by random() limit 1),(array['renzo','sploshy','humlepung','brozart','Chubba'])[1+floor(random()*5)::integer]) where matchup_id=mid;
  elsif k='rewrite' then
   select a.lines->>0 into word from mortplash_private.party_answers a where a.room_code=_code and a.round<_round order by random() limit 1;
   prompt:=case when r.question_language='nb' then 'Skriv om dette som ' else 'Rewrite this as ' end||(case when r.question_language='nb' then (array['en kjærlighetserklæring','et svar i et jobbintervju','en dramatisk filmtrailer'])[1+floor(random()*3)::integer] else (array['a love confession','a job interview answer','a dramatic movie trailer'])[1+floor(random()*3)::integer] end)||': «'||coalesce(word,'sploshy')||'»';
  elsif k='reverse' then prompt:=null;
  elsif k='partners' then
   -- One anonymous partner writes each setup; the answer author writes its punchline.
   update mortplash_private.party_writers w set partner=ids[1+array_position(ids,w.player_id)%n] where w.matchup_id=mid;
   prompt:=case when r.question_language='nb' then 'Skriv starten på en vits. Avslutt med …' else 'Write the setup of a joke. End with …' end;
  elsif k in ('duel','all') and coalesce((cfg->>'questions')::boolean,true) and random()<(case when cfg->>'frequency'='often' then .8 else .3 end) then
   select x->>'content',x->>'category' into word,special from jsonb_array_elements(bank) x where x->>'language'=r.question_language order by random() limit 1;
   if word is not null then prompt:=case when r.question_language='nb' then case special when 'noun' then 'Den verste reklamen for «'||word||'»' when 'verb' then 'Det verste tidspunktet å '||word||' på' else 'Hvem ville sagt «'||word||'», og hvorfor?' end else case special when 'noun' then 'The worst advertisement for “'||word||'”' when 'verb' then 'The worst time to '||word else 'Who would say “'||word||'”, and why?' end end;end if;
  end if;
  update mortplash_private.party_matchups set custom_prompt=prompt where id=mid;
 end loop;
 if k in ('partners','comeback') then update mortplash_private.rooms set phase='setup',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+30000 where code=_code;end if;
end;$$;

create or replace function mortplash_private.remix_mini_begin(_code text) returns void language plpgsql security invoker set search_path='' as $$
#variable_conflict use_column
declare r mortplash_private.rooms%rowtype;kind text;played jsonb;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;begin
 select * into r from mortplash_private.rooms where code=_code for update;
 -- Persistent host rotation: all five before reshuffling, and no boundary repeat.
 select coalesce(config->'playedMinis','[]') into played from mortplash_private.remix_settings where owner=r.host_user;
 select v into kind from unnest(array['panser','cat','hand','milk','shorts']) v where not played? v order by random() limit 1;
 if kind is null then played:='[]';select v into kind from unnest(array['panser','cat','hand','milk','shorts']) v where v is distinct from (select last_mini from mortplash_private.remix_settings where owner=r.host_user) order by random() limit 1;end if;
 update mortplash_private.remix_settings set last_mini=kind,config=jsonb_set(config,'{playedMinis}',played||to_jsonb(kind)) where owner=r.host_user;
 insert into mortplash_private.remix_mini_scores(room_code,player_id) select _code,id from mortplash_private.players where room_code=_code on conflict do nothing;
 update mortplash_private.rooms set phase='mini',active_matchup=null,result_kind=null,results_started_at=null,deadline=now_ms+50000,remix_data=remix_data||jsonb_build_object('mini',kind,'miniStart',now_ms+5000,'miniSeed',floor(random()*10000)::integer,'miniWinner',null) where code=_code;
end;$$;
create or replace function mortplash_private.remix_mini_end(_code text) returns void language plpgsql security invoker set search_path='' as $$
begin
 update mortplash_private.rooms set phase='mini_results',results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+10000 where code=_code and phase='mini';
end;$$;
create or replace function mortplash_private.remix_open(_code text,_position integer) returns void language plpgsql security invoker set search_path='' as $$
begin
 update mortplash_private.party_matchups m set custom_prompt=mortplash_private.party_prompt(m.prompt_id,r.question_language,false) from mortplash_private.rooms r where r.code=_code and m.room_code=r.code and m.round=r.round and m.context->>'kind'='reverse';
 perform mortplash_private.party_open(_code,_position);
end;$$;
create or replace function mortplash_private.remix_tick(_code text) returns void language plpgsql security invoker set search_path='' as $$
#variable_conflict use_column
declare r mortplash_private.rooms%rowtype;p record;target uuid;mid uuid;lines jsonb;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;lim integer;
begin
 select * into r from mortplash_private.rooms where code=_code;
 if r.phase='write' then
  for p in select w.*,m.final from mortplash_private.party_writers w join mortplash_private.players player on player.id=w.player_id join mortplash_private.party_matchups m on m.id=w.matchup_id where w.room_code=_code and w.round=r.round and player.is_bot and now_ms>=r.deadline-case when m.final then 120000 else 90000 end+2500+(player.slot*1379+m.position*997)%5000 loop
   lines:=case when p.final then jsonb_build_array(mortplash_private.remix_bot(_code),mortplash_private.remix_bot(_code),mortplash_private.remix_bot(_code)) else jsonb_build_array(case when p.secret is not null then p.secret||' '||mortplash_private.remix_bot(_code) else mortplash_private.remix_bot(_code) end) end;
   insert into mortplash_private.party_answers(matchup_id,room_code,round,player_id,lines) values(p.matchup_id,_code,r.round,p.player_id,lines) on conflict do nothing;
  end loop;
 elsif r.phase='vote' then
  select id into mid from mortplash_private.party_matchups where room_code=_code and round=r.round and position=r.active_matchup;
  lim:=case when r.remix_data->>'kind' in ('all','reverse') then 2 else 1 end;
  for p in select id from mortplash_private.players player where player.room_code=_code and player.is_bot and now_ms>=r.deadline-45000+2200+(player.slot*1297)%3500 and ((r.remix_data->>'kind' in ('all','reverse','partners') or (r.remix_data->>'kind'='comeback' and player.id::text is distinct from r.remix_data->>'trailer')) or not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=player.id)) loop
   insert into mortplash_private.remix_votes select mid,p.id,a.id from mortplash_private.party_answers a join mortplash_private.party_matchups m on m.id=a.matchup_id where a.matchup_id=mid and a.player_id<>p.id and not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=a.player_id and w.partner=p.id) and not exists(select 1 from mortplash_private.remix_votes v where v.matchup_id=mid and v.voter_id=p.id and v.answer_id=a.id) and (not(m.context?'finalists') or m.context->'finalists'?a.id::text) order by random() limit greatest(0,lim-(select count(*) from mortplash_private.remix_votes where matchup_id=mid and voter_id=p.id)) on conflict do nothing;
  end loop;
 elsif r.phase='mini' then
  update mortplash_private.remix_mini_scores s set points=greatest(0,least(300,((now_ms-(r.remix_data->>'miniStart')::bigint)/1800)::integer*10)) from mortplash_private.players p where p.id=s.player_id and p.is_bot and s.room_code=_code;
  if exists(select 1 from mortplash_private.remix_mini_scores where room_code=_code and points=300) or r.deadline<=now_ms then perform mortplash_private.remix_mini_end(_code);end if;
 end if;
end;$$;
create or replace function mortplash_private.remix_advance(_code text) returns void language plpgsql security invoker set search_path='' as $$
#variable_conflict use_column
declare r mortplash_private.rooms%rowtype;mid uuid;n integer;total integer;pos integer;k text;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;setups jsonb;p record;v text;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if r.phase='lobby' then perform mortplash_private.flow_sync_bot(_code);return;end if;
 perform mortplash_private.remix_tick(_code);select * into r from mortplash_private.rooms where code=_code;k:=r.remix_data->>'kind';
 if r.phase='setup' then
  setups:=coalesce(r.remix_data->'setups','{}');
  for p in select id from mortplash_private.players where room_code=_code and is_bot loop setups:=setups||jsonb_build_object(p.id::text,mortplash_private.remix_bot(_code));end loop;
  total:=case when k='comeback' then 1 else (select count(*) from mortplash_private.players where room_code=_code) end;
  n:=case when k='comeback' then case when setups?(r.remix_data->>'trailer') then 1 else 0 end else (select count(*) from jsonb_object_keys(setups)) end;
  update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('setups',setups) where code=_code;
  if n>=total or r.deadline<=now_ms then
   if k='comeback' then
    v:=coalesce(setups->>(r.remix_data->>'trailer'),case when r.question_language='nb' then 'Den verste superkraften' else 'The worst superpower' end);
    update mortplash_private.party_matchups set custom_prompt=v where room_code=_code and round=r.round;
   end if;
   update mortplash_private.rooms set phase='write',deadline=now_ms+90000 where code=_code;
  end if;
 elsif r.phase='write' then
  select count(*) into total from mortplash_private.party_writers where room_code=_code and round=r.round;
  select count(*) into n from mortplash_private.party_answers where room_code=_code and round=r.round;
  if n=total or r.deadline<=now_ms then
   if k='comeback' and n>2 then update mortplash_private.rooms set phase='shortlist',active_matchup=1,deadline=now_ms+20000 where code=_code;
   else perform mortplash_private.remix_open(_code,1);end if;
  end if;
 elsif r.phase='shortlist' then
  if r.deadline<=now_ms or exists(select 1 from mortplash_private.players where id=(r.remix_data->>'trailer')::uuid and is_bot) then
   select id into mid from mortplash_private.party_matchups where room_code=_code and round=r.round;
   update mortplash_private.party_matchups set context=context||jsonb_build_object('finalists',(select jsonb_agg(id) from (select id from mortplash_private.party_answers where matchup_id=mid order by random() limit 2) a)) where id=mid;
   perform mortplash_private.remix_open(_code,1);
  end if;
 elsif r.phase='vote' then
  select id into mid from mortplash_private.party_matchups where room_code=_code and round=r.round and position=r.active_matchup;
  select count(*) into n from mortplash_private.remix_votes where matchup_id=mid;
  if k in ('all','reverse') then
   select sum(least(2,(select count(*) from mortplash_private.party_answers a where a.matchup_id=mid and a.player_id<>p.id))) into total from mortplash_private.players p where room_code=_code;
  elsif k='partners' then select count(*) into total from mortplash_private.players p where p.room_code=_code and exists(select 1 from mortplash_private.party_answers a join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id where a.matchup_id=mid and a.player_id<>p.id and w.partner is distinct from p.id);
  elsif k='comeback' then select count(*)-1 into total from mortplash_private.players where room_code=_code;
  else select count(*) into total from mortplash_private.players p where room_code=_code and not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=p.id);end if;
  if n>=total or r.deadline<=now_ms then perform mortplash_private.flow_reveal(_code,'question');end if;
 elsif r.phase='results' and r.deadline<=now_ms then
  if r.result_kind='question' then
   select min(position) into pos from mortplash_private.party_matchups where room_code=_code and round=r.round and position>r.active_matchup;
   if pos is null then perform mortplash_private.flow_reveal(_code,'round');else perform mortplash_private.remix_open(_code,pos);end if;
  elsif r.round>=r.max_rounds then update mortplash_private.rooms set phase='finished',deadline=null where code=_code;
  elsif r.round=1 and not(r.remix_data?'mini') then perform mortplash_private.remix_mini_begin(_code);
  else perform mortplash_private.remix_begin(_code,r.round+1);end if;
 elsif r.phase='mini_results' and r.deadline<=now_ms then perform mortplash_private.remix_begin(_code,r.round+1);
 end if;
end;$$;
