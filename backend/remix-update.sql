begin;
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

create or replace function mortplash_private.remix_state(_code text,_host text,_token text,_screen boolean default false) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;m mortplash_private.party_matchups%rowtype;
 s jsonb;ps jsonb;tasks jsonb;ans jsonb;wins jsonb;groups jsonb;mini jsonb;k text;revealed boolean;can_vote boolean;lim integer;voted integer;gain integer;top integer;
begin
 select * into r from mortplash_private.rooms where code=_code;
 select * into me from mortplash_private.players where room_code=_code and not is_bot and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
 select * into m from mortplash_private.party_matchups where room_code=_code and round=r.round and position=r.active_matchup;
 s:=mortplash_private.party_state(_code,_host,_token,_screen);k:=coalesce(r.remix_data->>'kind','duel');revealed:=r.phase in ('results','finished');
 lim:=case when k in ('all','reverse') then 2 else 1 end;
 select count(*) into voted from mortplash_private.remix_votes where matchup_id=m.id and voter_id=me.id;
 can_vote:=r.phase='vote' and me.id is not null and case when k in ('all','reverse') then true when k='partners' then exists(select 1 from mortplash_private.party_answers a join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id where a.matchup_id=m.id and a.player_id<>me.id and w.partner is distinct from me.id) when k='comeback' then me.id::text is distinct from r.remix_data->>'trailer' else not exists(select 1 from mortplash_private.party_writers where matchup_id=m.id and player_id=me.id) end;
 if k in ('all','reverse') then lim:=least(lim,(select count(*) from mortplash_private.party_answers where matchup_id=m.id and player_id<>me.id));end if;
 select jsonb_agg(jsonb_build_object('id',p.id,'slot',p.slot,'avatarId',p.avatar_id,'nickname',p.nickname,'isBot',p.is_bot,'isAutoBot',p.is_auto_bot,'isVip',p.id=r.vip_player_id,
 'miniPoints',coalesce(ms.points,0),'score',mortplash_private.remix_score(_code,p.id)+coalesce(ms.points,0),
 'resultGain',case when r.phase='mini_results' then coalesce(ms.points,0) when revealed and r.result_kind='round' then mortplash_private.remix_score(_code,p.id,r.round) when revealed then (select count(*)*case when m.final then 200 when k in ('comeback','reverse') then 200 when k='partners' then 50 else 100 end from mortplash_private.remix_votes v join mortplash_private.party_answers a on a.id=v.answer_id join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id where v.matchup_id=m.id and (a.player_id=p.id or (k='partners' and w.partner=p.id))) else 0 end) order by p.slot)
 into ps from mortplash_private.players p left join mortplash_private.remix_mini_scores ms on ms.room_code=_code and ms.player_id=p.id where p.room_code=_code;
 if me.id is not null then
  select coalesce(jsonb_agg(jsonb_build_object('id',pm.id,'index',pm.position,'prompt',case when k='reverse' and r.phase='write' then case when r.question_language='nb' then 'Skriv et kort svar. Spørsmålet kommer etterpå!' else 'Write a short answer. The question comes later!' end when k='partners' and r.phase='write' then coalesce(r.remix_data->'setups'->>w.partner::text,case when r.question_language='nb' then 'En katt går inn i en bar …' else 'A cat walks into a bar …' end) else mortplash_private.remix_prompt(pm.id) end,'answerCount',case when pm.final then 3 else 1 end,'submitted',a.id is not null,'lines',a.lines,'secret',w.secret) order by pm.position),'[]') into tasks from mortplash_private.party_writers w join mortplash_private.party_matchups pm on pm.id=w.matchup_id left join mortplash_private.party_answers a on a.matchup_id=w.matchup_id and a.player_id=me.id where w.room_code=_code and w.round=r.round and w.player_id=me.id;
  s:=jsonb_set(s,'{me}',coalesce(s->'me','{}')||jsonb_build_object('tasks',tasks,'canPet',false,'vote',case when voted>=lim and voted>0 then 'submitted' else null end,'votesCast',voted,'votesRequired',lim,'chosenAnswers',(select coalesce(jsonb_agg(answer_id),'[]') from mortplash_private.remix_votes where matchup_id=m.id and voter_id=me.id),'canSetup',r.phase='setup' and (k='partners' or me.id::text=r.remix_data->>'trailer') and not(coalesce(r.remix_data->'setups','{}')?me.id::text),'canShortlist',r.phase='shortlist' and me.id::text=r.remix_data->>'trailer'));
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'text',(select string_agg(value,E'\n') from jsonb_array_elements_text(a.lines)),'lines',case when k='partners' then jsonb_build_array(coalesce(r.remix_data->'setups'->>w.partner::text,case when r.question_language='nb' then 'En katt går inn i en bar …' else 'A cat walks into a bar …' end),a.lines->>0) else a.lines end,'isOwn',coalesce(a.player_id=me.id or (k='partners' and w.partner=me.id),false),'matchupId',a.matchup_id)||case when revealed then jsonb_build_object('playerId',p.id,'slot',p.slot,'avatarId',p.avatar_id,'nickname',p.nickname,'partnerId',w.partner,'partnerName',(select nickname from mortplash_private.players where id=w.partner),'secret',w.secret,'isBot',p.is_bot,'votes',(select count(*) from mortplash_private.remix_votes where answer_id=a.id)) else '{}' end order by a.sort_key),'[]') into ans from mortplash_private.party_answers a join mortplash_private.players p on p.id=a.player_id join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id where a.room_code=_code and a.round=r.round and ((revealed and r.result_kind is distinct from 'question') or a.matchup_id=m.id) and (r.phase in ('results','finished','shortlist') or (r.phase='vote' and (not(m.context?'finalists') or m.context->'finalists'?a.id::text)));
 select coalesce(jsonb_agg(jsonb_build_object('id',pm.id,'index',pm.position,'prompt',mortplash_private.remix_prompt(pm.id),'size',(select count(*) from mortplash_private.party_writers where matchup_id=pm.id),'skipped',(select count(*) from mortplash_private.party_answers where matchup_id=pm.id)<2) order by pm.position),'[]') into groups from mortplash_private.party_matchups pm where pm.room_code=_code and pm.round=r.round and (r.result_kind is distinct from 'question' or pm.id=m.id);
 select max((p->>'resultGain')::integer) into top from jsonb_array_elements(ps) p;
 select coalesce(jsonb_agg(p||jsonb_build_object('score',(p->>'resultGain')::integer)),'[]') into wins from jsonb_array_elements(ps) p where (p->>'resultGain')::integer=top and top>0;
 mini:=jsonb_build_object('kind',r.remix_data->>'mini','start',r.remix_data->'miniStart','seed',r.remix_data->'miniSeed','cap',300,'winner',r.remix_data->'miniWinner','scores',(select coalesce(jsonb_agg(jsonb_build_object('id',player_id,'points',points,'step',step,'streak',streak)),'[]') from mortplash_private.remix_mini_scores where room_code=_code));
 s:=s||jsonb_build_object('players',ps,'answers',ans,'matchups',case when revealed then groups else '[]' end,'roundWinners',wins,'mini',mini);
 s:=jsonb_set(s,'{room}',s->'room'||jsonb_build_object('resultsStartedAt',case when r.phase='mini_results' then r.results_started_at else (s->'room'->>'resultsStartedAt')::bigint end,'resultsRevealUntil',case when r.phase='mini_results' then r.results_started_at+10000 else (s->'room'->>'resultsRevealUntil')::bigint end,'remixMode',true,'roundKind',case when r.phase in ('mini','mini_results') then r.remix_data->>'mini' else k end,'prompt',case when r.phase='write' then null else mortplash_private.remix_prompt(m.id) end,'questionText',case when r.phase='write' then null else mortplash_private.remix_prompt(m.id) end,'votePoints',case when r.round=r.max_rounds or k in ('reverse','comeback') then 200 when k='partners' then 50 else 100 end));
 if m.id is not null then s:=jsonb_set(s,'{matchup}',coalesce(s->'matchup','{}')||jsonb_build_object('canVote',can_vote,'isContestant',case when k in ('all','reverse','comeback','partners') then false else exists(select 1 from mortplash_private.party_writers where matchup_id=m.id and player_id=me.id) end,'size',(select count(*) from mortplash_private.party_writers where matchup_id=m.id)));end if;
 s:=jsonb_set(s,'{stats}',s->'stats'||jsonb_build_object('votes',(select count(*) from mortplash_private.remix_votes where matchup_id=m.id),'eligibleVoters',case when k in ('all','reverse') then (select sum(least(2,(select count(*) from mortplash_private.party_answers where matchup_id=m.id and player_id<>p.id))) from mortplash_private.players p where p.room_code=_code) when k='partners' then (select count(*) from mortplash_private.players p where p.room_code=_code and exists(select 1 from mortplash_private.party_answers a join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id where a.matchup_id=m.id and a.player_id<>p.id and w.partner is distinct from p.id)) when k='comeback' then jsonb_array_length(ps)-1 else jsonb_array_length(ps)-2 end));
 return s;
end;$$;

create or replace function mortplash_private.remix_api(_request jsonb,_gateway_key text)
returns jsonb language plpgsql security invoker set search_path='' as $api$
#variable_conflict use_variable
declare
 action text:=_request->>'action';code text:=upper(coalesce(_request->>'code',''));
 host_name text:=nullif(_request->>'host','');token text:=coalesce(_request->>'playerToken','');
 r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;
 is_host boolean;screen_ok boolean;vip uuid;mid uuid;own_mid uuid;answer_id uuid;
 response jsonb;cfg jsonb;body text;k text;w text;rowid uuid;ids jsonb;sc mortplash_private.remix_mini_scores%rowtype;elapsed bigint;pos numeric;target numeric;quality numeric;award integer;lim integer;n integer;requested integer;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 if _gateway_key is null or length(_gateway_key)<>64 or not exists(select 1 from mortplash_private.settings where key='gateway_sha256' and value=encode(extensions.digest(_gateway_key,'sha256'),'hex')) then return mortplash_private.error_response(401,'Unauthorized request.');end if;
 if action in ('session','create') then
  response:=mortplash_private.question_flow_api(_request,_gateway_key);
  if action='create' and response->>'status'='200' then
   code:=response->'data'->>'code';update mortplash_private.rooms set question_flow=true,party_flow=true,remix_flow=true where rooms.code=code;
   perform mortplash_private.flow_sync_bot(code);
  end if;
  if action='session' and response->>'status'='200' then response:=jsonb_set(response,'{data}',response->'data'||jsonb_build_object('capabilities',jsonb_build_object('remix',4)));end if;
  return response;
 end if;
 if code!~'^[A-Z]{4}$' then return mortplash_private.error_response(400,'Enter the four-letter room code.');end if;
 select * into r from mortplash_private.rooms room where room.code=code for update;
 if not found then return mortplash_private.error_response(404,'Room not found. Check the code and try again.');end if;
 if r.created_at<now_ms-86400000 then return mortplash_private.error_response(410,'This room has expired. Ask the host to create a new one.');end if;
 is_host:=coalesce(host_name=r.host_user,false);
 screen_ok:=r.screen_token_hash is not null and r.screen_token_hash=encode(extensions.digest(coalesce(_request->>'screenToken',''),'sha256'),'hex');
 select * into me from mortplash_private.players p where p.room_code=code and p.token_hash=encode(extensions.digest(token,'sha256'),'hex') and not p.is_bot;
 if action='join' then
  if me.id is null and r.phase='lobby' and (select count(*) from mortplash_private.players p where p.room_code=code)>=12 then
   delete from mortplash_private.players p where p.room_code=code and p.is_auto_bot;
  end if;
  response:=mortplash_private.question_flow_api(_request,_gateway_key);
  perform mortplash_private.flow_sync_bot(code);return response;
 end if;
 if action in ('screen_state','screen_start') then
  if not screen_ok then return mortplash_private.error_response(401,'This TV link is invalid. Ask the host to share a new TV link.');end if;
 elsif not is_host and me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
 if r.phase='lobby' then update mortplash_private.rooms room set question_flow=true,party_flow=true,remix_flow=true where room.code=code;end if;
 if action='bots' then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'Bots can only be changed in the lobby.');end if;
  if jsonb_typeof(_request->'count') is distinct from 'number' or (_request->>'count')::numeric not between 0 and 12 or (_request->>'count')::numeric<>trunc((_request->>'count')::numeric) then return mortplash_private.error_response(400,'Choose between 0 and 12 bots.');end if;
  requested:=(_request->>'count')::numeric::integer;
  select count(*) into n from mortplash_private.players p where p.room_code=code and not p.is_bot;
  if n+requested>12 then return mortplash_private.error_response(409,'There is not enough room for that many bots.');end if;
  delete from mortplash_private.players p where p.room_code=code and p.is_auto_bot;
  perform mortplash_private.configure_bots(code,requested);perform mortplash_private.flow_sync_bot(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action in ('language','avatar','screen_link') then return mortplash_private.classic_matchup_api(_request,_gateway_key);end if;
 perform mortplash_private.remix_advance(code);select * into r from mortplash_private.rooms room where room.code=code;
 vip:=r.vip_player_id;
 select m.id into mid from mortplash_private.party_matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
 own_mid:=null;
 k:=r.remix_data->>'kind';
 if action='suggest_word' then
  if me.id is null then return mortplash_private.error_response(403,'Join as a player to suggest a word.');end if;
  body:=btrim(coalesce(_request->>'content',''));
  if char_length(body) not between 1 and 80 or coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') then return mortplash_private.error_response(400,'Choose a category, language and a word or phrase of up to 80 characters.');end if;
  if (select count(*) from mortplash_private.remix_words where submitter=me.id and created_at>now_ms-3600000)>=20 or (select count(*) from mortplash_private.remix_words where room_code=code and status='pending')>=200 then return mortplash_private.error_response(429,'The suggestion box is full for now.');end if;
  if exists(select 1 from mortplash_private.remix_words where owner=r.host_user and language=_request->>'language' and lower(content)=lower(body) and status<>'dismissed') then return mortplash_private.error_response(409,'That suggestion is already in the box.');end if;
  insert into mortplash_private.remix_words(owner,room_code,submitter,nickname,category,language,content) values(r.host_user,code,me.id,me.nickname,_request->>'category',_request->>'language',body);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action in ('word_admin','word_import','word_moderate','word_delete','remix_config') then
  if not is_host then return mortplash_private.error_response(403,'Only the host can edit the word bank.');end if;
  insert into mortplash_private.remix_settings(owner) values(r.host_user) on conflict do nothing;
  if action='word_admin' then
   return jsonb_build_object('status',200,'data',jsonb_build_object('config',(select config from mortplash_private.remix_settings where owner=r.host_user),'words',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'content',content,'category',category,'language',language,'nickname',nickname,'status',status) order by created_at desc),'[]') from mortplash_private.remix_words where owner=r.host_user and status<>'dismissed')));
  elsif action='word_import' then
   if coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') or char_length(coalesce(_request->>'content',''))>20000 then return mortplash_private.error_response(400,'Invalid word list.');end if;
   for body in select distinct btrim(v) from regexp_split_to_table(coalesce(_request->>'content',''),E'\n') v where char_length(btrim(v)) between 1 and 80 limit 200 loop
    if not exists(select 1 from mortplash_private.remix_words where owner=r.host_user and language=_request->>'language' and lower(content)=lower(body) and status='accepted') then insert into mortplash_private.remix_words(owner,nickname,category,language,content,status) values(r.host_user,r.host_user,_request->>'category',_request->>'language',body,'accepted');end if;
   end loop;
  elsif action='word_moderate' then
   ids:=_request->'ids';
   if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids)>200 or coalesce(_request->>'status','') not in ('accepted','dismissed') then return mortplash_private.error_response(400,'Invalid selection.');end if;
   body:=nullif(btrim(_request->>'content'),'');
   if body is not null and (jsonb_array_length(ids)<>1 or char_length(body)>80) then return mortplash_private.error_response(400,'Edit one suggestion at a time.');end if;
   update mortplash_private.remix_words set status=_request->>'status',content=coalesce(body,content) where owner=r.host_user and ids?id::text;
  elsif action='word_delete' then
   delete from mortplash_private.remix_words where owner=r.host_user and coalesce(_request->'ids','[]')?id::text;
  else
   cfg:=_request->'config';
   if jsonb_typeof(cfg) is distinct from 'object' or jsonb_typeof(cfg->'bots') is distinct from 'boolean' or jsonb_typeof(cfg->'questions') is distinct from 'boolean' or coalesce(cfg->>'frequency','') not in ('occasional','often') or jsonb_typeof(cfg->'specials') is distinct from 'array' then return mortplash_private.error_response(400,'Invalid settings.');end if;
   if exists(select 1 from jsonb_array_elements_text(cfg->'specials') v where v not in ('all','rewrite','partners','smuggle','comeback','reverse')) then return mortplash_private.error_response(400,'Invalid special round.');end if;
   update mortplash_private.remix_settings set config=config||jsonb_build_object('bots',cfg->'bots','questions',cfg->'questions','frequency',cfg->'frequency','specials',cfg->'specials') where owner=r.host_user;
  end if;
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='setup' then
  if me.id is null or r.phase<>'setup' or coalesce(_request->>'expectedRound','')<>r.round::text or (k='comeback' and me.id::text is distinct from r.remix_data->>'trailer') then return mortplash_private.error_response(409,'This setup is not available.');end if;
  body:=btrim(coalesce(_request->>'content',''));
  if char_length(body) not between 1 and 180 then return mortplash_private.error_response(400,'Write up to 180 characters.');end if;
  if coalesce(r.remix_data->'setups','{}')?me.id::text then return mortplash_private.error_response(409,'Already submitted.');end if;
  update mortplash_private.rooms set remix_data=jsonb_set(remix_data,array['setups',me.id::text],to_jsonb(body)) where rooms.code=code;
  perform mortplash_private.remix_advance(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='shortlist' then
  if me.id is null or r.phase<>'shortlist' or me.id::text is distinct from r.remix_data->>'trailer' or coalesce(_request->>'expectedRound','')<>r.round::text then return mortplash_private.error_response(409,'Only the comeback player picks the finalists.');end if;
  ids:=_request->'ids';
  if jsonb_typeof(ids) is distinct from 'array' then return mortplash_private.error_response(400,'Pick two different answers.');end if;
  if jsonb_array_length(ids)<>2 or ids->>0=ids->>1 or (select count(*) from mortplash_private.party_answers where matchup_id=mid and ids?id::text)<>2 then return mortplash_private.error_response(400,'Pick two different answers.');end if;
  update mortplash_private.party_matchups set context=context||jsonb_build_object('finalists',ids) where id=mid;
  perform mortplash_private.remix_open(code,1);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='mini_attempt' then
  if me.id is null or r.phase<>'mini' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'minigame','') is distinct from r.remix_data->>'mini' then return mortplash_private.error_response(409,'The minigame has ended.');end if;
  select * into sc from mortplash_private.remix_mini_scores where room_code=code and player_id=me.id for update;
  if coalesce(_request->>'step','')<>sc.step::text or now_ms-sc.last_at<700 then return mortplash_private.error_response(409,'Wait for the next attempt.');end if;
  if jsonb_typeof(_request->'elapsed') is distinct from 'number' or abs((_request->>'elapsed')::numeric-(now_ms-(r.remix_data->>'miniStart')::bigint))>600 then return mortplash_private.error_response(400,'Refresh your game clock.');end if;
  elapsed:=(_request->>'elapsed')::numeric::bigint;
  if elapsed<0 or now_ms<(r.remix_data->>'miniStart')::bigint then return mortplash_private.error_response(409,'Get ready! The race starts after the countdown.');end if;
  target:=25+((r.remix_data->>'miniSeed')::integer+sc.step*17)%51;
  if r.remix_data->>'mini'='cat' then quality:=case when coalesce(_request->>'zone','')=(((r.remix_data->>'miniSeed')::integer+sc.step*7)%3)::text then 0 else 100 end;
  elsif r.remix_data->>'mini'='milk' then
   if jsonb_typeof(_request->'hold') is distinct from 'number' or (_request->>'hold')::numeric not between 0 and least(4000,now_ms-greatest(sc.last_at,(r.remix_data->>'miniStart')::bigint)+600) then return mortplash_private.error_response(400,'Invalid pour.');end if;
   pos:=least(115,(_request->>'hold')::numeric/(14+((r.remix_data->>'miniSeed')::integer+sc.step)%9));quality:=abs(pos-target);
  else pos:=50+48*sin((elapsed+(r.remix_data->>'miniSeed')::integer*13)::numeric/(360+((r.remix_data->>'miniSeed')::integer+sc.step*31)%360));quality:=abs(pos-target);end if;
  award:=case when quality<=5 then 30 when quality<=12 then 20 when quality<=20 then 10 else 0 end;
  if award>0 and sc.streak>=3 then award:=least(30,award+10);end if;
  update mortplash_private.remix_mini_scores set points=least(300,points+award),step=step+1,streak=case when award>0 then streak+1 else 0 end,last_at=now_ms where room_code=code and player_id=me.id returning * into sc;
  if sc.points=300 then update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('miniWinner',me.id) where rooms.code=code;perform mortplash_private.remix_mini_end(code);end if;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
  return jsonb_build_object('status',200,'data',jsonb_build_object('points',sc.points,'step',sc.step,'streak',sc.streak,'award',award));
 end if;

 if action='state' then return jsonb_build_object('status',200,'data',mortplash_private.remix_state(code,host_name,token,false));end if;
 if action='screen_state' then return jsonb_build_object('status',200,'data',mortplash_private.remix_state(code,null,'',true));end if;
 if action in ('start','screen_start') then
  if not (is_host or me.id=vip or (action='screen_start' and screen_ok)) then return mortplash_private.error_response(403,'Only the first human player or host can start.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has already started.');end if;
  select count(*) into n from mortplash_private.players p where p.room_code=code;
  if n<4 then return mortplash_private.error_response(400,'You need at least four players so every matchup has voters.');end if;
  perform mortplash_private.remix_begin(code,1);
 elsif action='answer' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if r.phase<>'write' or coalesce(_request->>'expectedRound','')<>r.round::text then return mortplash_private.error_response(409,'That question has ended. Refresh the game and try again.');end if;
  begin own_mid:=(_request->>'matchupId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid task.');end;
  if not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=own_mid and w.room_code=code and w.round=r.round and w.player_id=me.id) then return mortplash_private.error_response(403,'That is not your task.');end if;
  if jsonb_typeof(_request->'lines') is distinct from 'array' then return mortplash_private.error_response(400,'Enter every answer.');end if;
  if jsonb_array_length(_request->'lines')<>(case when r.round=r.max_rounds then 3 else 1 end) or exists(select 1 from jsonb_array_elements(_request->'lines') x where jsonb_typeof(x)<>'string' or char_length(btrim(x#>>'{}')) not between 1 and (case when r.round=r.max_rounds then 60 else 180 end)) then return mortplash_private.error_response(400,'Enter every answer within the character limit.');end if;
  select secret into w from mortplash_private.party_writers where matchup_id=own_mid and player_id=me.id;
  if w is not null and not mortplash_private.remix_contains(_request->'lines'->>0,w) then return mortplash_private.error_response(400,case when r.question_language='nb' then 'Husk det hemmelige ordet: ' else 'Include your secret word: ' end||w);end if;
  insert into mortplash_private.party_answers(room_code,round,player_id,lines,matchup_id) values(code,r.round,me.id,(select jsonb_agg(btrim(x)) from jsonb_array_elements_text(_request->'lines') x),own_mid) on conflict(matchup_id,player_id) do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Your answer was already submitted.');end if;
  perform mortplash_private.remix_advance(code);
 elsif action='vote' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if mid is null or r.phase<>'vote' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','')<>mid::text then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');end if;
  if (k not in ('all','reverse','comeback','partners') and exists(select 1 from mortplash_private.party_writers where matchup_id=mid and player_id=me.id)) or (k='comeback' and me.id::text=r.remix_data->>'trailer') then return mortplash_private.error_response(403,'You cannot vote in this matchup.');end if;
  begin answer_id:=(_request->>'answerId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid answer.');end;
  if not exists(select 1 from mortplash_private.party_answers a join mortplash_private.party_matchups m on m.id=a.matchup_id where a.id=answer_id and a.matchup_id=mid and a.player_id<>me.id and not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=a.player_id and w.partner=me.id) and (not(m.context?'finalists') or m.context->'finalists'?a.id::text)) then return mortplash_private.error_response(400,'Choose another player’s answer.');end if;
  lim:=case when k in ('all','reverse') then 2 else 1 end;
  if (select count(*) from mortplash_private.remix_votes where matchup_id=mid and voter_id=me.id)>=lim then return mortplash_private.error_response(409,'Your votes are already in.');end if;
  insert into mortplash_private.remix_votes values(mid,me.id,answer_id) on conflict do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Choose a different favourite.');end if;
  perform mortplash_private.remix_advance(code);
 elsif action='bonus' then return mortplash_private.error_response(409,'Minigames now have their own shared break.');
 elsif action in ('open_vote','reveal','finish','next') then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  if r.phase in ('results','mini_results') then return mortplash_private.error_response(409,'Round results are shown for at least 10 seconds.');end if;
  if action='finish' then update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
  elsif coalesce(_request->>'expectedRound','')<>r.round::text or (action in ('open_vote','reveal') and coalesce(_request->>'matchupId','')<>mid::text) then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
  elsif action='open_vote' and r.phase='write' then perform mortplash_private.remix_open(code,1);
  elsif action='reveal' and r.phase='vote' then perform mortplash_private.flow_reveal(code,'question');
  else return mortplash_private.error_response(409,'The game advances automatically.');end if;
 else return mortplash_private.error_response(400,'Unknown action.');end if;
 perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
 return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
end;
$api$;



create or replace function public.mortplash_api(_request jsonb,_gateway_key text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r mortplash_private.rooms%rowtype;begin
 if _request->>'action' in ('create','session') then
  if _request->>'flowVersion'='4' then return mortplash_private.remix_api(_request,_gateway_key);elsif _request->>'flowVersion'='3' then return mortplash_private.party_api(_request,_gateway_key);else return mortplash_private.sequential_route(_request,_gateway_key);end if;
 end if;
 select * into r from mortplash_private.rooms where code=upper(coalesce(_request->>'code',''));
 if r.remix_flow or (r.phase='lobby' and _request->>'flowVersion'='4') then return mortplash_private.remix_api(_request,_gateway_key);end if;
 if r.party_flow or (r.phase='lobby' and _request->>'flowVersion'='3') then return mortplash_private.party_api(_request,_gateway_key);end if;
 return mortplash_private.sequential_route(_request,_gateway_key);end;$$;
revoke all on all functions in schema mortplash_private from public,anon,authenticated;
grant execute on all functions in schema mortplash_private to service_role;
revoke all on function public.mortplash_api(jsonb,text) from public,anon,authenticated;
grant execute on function public.mortplash_api(jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
