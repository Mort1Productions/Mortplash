-- Mortplash 2: simultaneous writing, two prompts each, three-part finale.
alter table mortplash_private.rooms add column if not exists party_flow boolean not null default false;
create table if not exists mortplash_private.party_matchups (
 id uuid primary key default gen_random_uuid(), room_code text not null references mortplash_private.rooms(code) on delete cascade,
 round integer not null check(round between 1 and 5), position integer not null check(position between 1 and 12),
 prompt_id integer not null check(prompt_id between 0 and 79), final boolean not null, unique(room_code,round,position), unique(id,room_code,round)
);
create table if not exists mortplash_private.party_writers (
 matchup_id uuid not null,room_code text not null,round integer not null,
 player_id uuid not null references mortplash_private.players(id) on delete cascade,
 primary key(matchup_id,player_id),foreign key(matchup_id,room_code,round) references mortplash_private.party_matchups(id,room_code,round) on delete cascade
);
create index if not exists mortplash_party_writer_membership on mortplash_private.party_writers(matchup_id,room_code,round);
create index if not exists mortplash_party_writer_round on mortplash_private.party_writers(room_code,round,player_id);
create index if not exists mortplash_party_writer on mortplash_private.party_writers(player_id);
create table if not exists mortplash_private.party_answers (
 id uuid primary key default gen_random_uuid(),matchup_id uuid not null,room_code text not null,round integer not null,
 player_id uuid not null references mortplash_private.players(id) on delete cascade,
 lines jsonb not null check(jsonb_typeof(lines)='array'),sort_key double precision not null default random(),
 unique(matchup_id,player_id),foreign key(matchup_id,room_code,round) references mortplash_private.party_matchups(id,room_code,round) on delete cascade
);
create index if not exists mortplash_party_answer_membership on mortplash_private.party_answers(matchup_id,room_code,round);
create index if not exists mortplash_party_answer_round on mortplash_private.party_answers(room_code,round,player_id);
create index if not exists mortplash_party_answer_player on mortplash_private.party_answers(player_id);
create table if not exists mortplash_private.party_votes (
 matchup_id uuid not null references mortplash_private.party_matchups(id) on delete cascade,
 voter_id uuid not null references mortplash_private.players(id) on delete cascade,
 answer_id uuid not null references mortplash_private.party_answers(id) on delete cascade,
 primary key(matchup_id,voter_id)
);
create index if not exists mortplash_party_vote_answer on mortplash_private.party_votes(answer_id);
create index if not exists mortplash_party_vote_voter on mortplash_private.party_votes(voter_id);
alter table mortplash_private.party_matchups enable row level security;
alter table mortplash_private.party_writers enable row level security;
alter table mortplash_private.party_answers enable row level security;
alter table mortplash_private.party_votes enable row level security;
revoke all on mortplash_private.party_matchups,mortplash_private.party_writers,mortplash_private.party_answers,mortplash_private.party_votes from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.party_matchups,mortplash_private.party_writers,mortplash_private.party_answers,mortplash_private.party_votes to service_role;
do $backup$ begin
 if to_regprocedure('mortplash_private.sequential_route(jsonb,text)') is null then
 execute replace(pg_get_functiondef('public.mortplash_api(jsonb,text)'::regprocedure),'public.mortplash_api(', 'mortplash_private.sequential_route(');end if;
end;$backup$;

create or replace function mortplash_private.party_begin(_code text,_round integer)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype;ids uuid[];n integer;i integer;j integer;mid uuid;pid integer;is_final boolean;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 select array_agg(id order by random()) into ids from mortplash_private.players where room_code=_code;
 n:=array_length(ids,1);is_final:=_round=r.max_rounds;
 for i in 1..case when is_final then n/2 else n end loop
  select s into pid from generate_series(0,case when is_final then 19 else 79 end) s where not exists(select 1 from mortplash_private.party_matchups m where m.room_code=_code and m.final=is_final and m.prompt_id=s) order by random() limit 1;
  insert into mortplash_private.party_matchups(room_code,round,position,prompt_id,final) values(_code,_round,i,pid,is_final) returning id into mid;
  j:=case when is_final then i*2-1 else i end;
  insert into mortplash_private.party_writers values(mid,_code,_round,ids[j]),(mid,_code,_round,ids[case when is_final then j+1 else j%n+1 end]);
 end loop;
 update mortplash_private.rooms set phase='write',round=_round,active_matchup=null,result_kind=null,results_started_at=null,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+case when is_final then 120000 else 90000 end where code=_code;
end;$fn$;

create or replace function mortplash_private.party_tick(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype;p record;mid uuid;target uuid;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code;
 if r.phase='write' then
  for p in select w.player_id,w.matchup_id,m.final from mortplash_private.party_writers w join mortplash_private.players player on player.id=w.player_id join mortplash_private.party_matchups m on m.id=w.matchup_id where w.room_code=_code and w.round=r.round and player.is_bot and now_ms>=r.deadline-case when m.final then 120000 else 90000 end+2000+(player.slot*1379+m.position*997)%5000 loop
   insert into mortplash_private.party_answers(matchup_id,room_code,round,player_id,lines) values(p.matchup_id,_code,r.round,p.player_id,case when p.final then jsonb_build_array(mortplash_private.bot_answer(r.question_language),mortplash_private.bot_answer(r.question_language),mortplash_private.bot_answer(r.question_language)) else jsonb_build_array(mortplash_private.bot_answer(r.question_language)) end) on conflict(matchup_id,player_id) do nothing;
  end loop;
 elsif r.phase='vote' then
  select id into mid from mortplash_private.party_matchups where room_code=_code and round=r.round and position=r.active_matchup;
  for p in select id from mortplash_private.players player where player.room_code=_code and player.is_bot and now_ms>=r.deadline-45000+1800+(player.slot*1297)%3500 and not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=player.id) loop
   select id into target from mortplash_private.party_answers where matchup_id=mid order by random() limit 1;
   if target is not null then insert into mortplash_private.party_votes values(mid,p.id,target) on conflict do nothing;end if;
  end loop;
 end if;
end;$fn$;

create or replace function mortplash_private.party_open(_code text,_position integer)
returns void language plpgsql security invoker set search_path='' as $fn$
declare mid uuid;n integer;
begin
 select m.id into mid from mortplash_private.party_matchups m join mortplash_private.rooms r on r.code=m.room_code and r.round=m.round where r.code=_code and m.position=_position;
 update mortplash_private.rooms set active_matchup=_position,results_started_at=null,result_kind=null where code=_code;
 select count(*) into n from mortplash_private.party_answers where matchup_id=mid;
 if n<2 then perform mortplash_private.flow_reveal(_code,'question');else update mortplash_private.rooms set phase='vote',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 where code=_code;end if;
end;$fn$;

create or replace function mortplash_private.party_advance(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype;mid uuid;n integer;total integer;pos integer;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if r.phase='lobby' then perform mortplash_private.flow_sync_bot(_code);return;end if;
 perform mortplash_private.party_tick(_code);
 if r.phase='write' then
  select count(*) into total from mortplash_private.party_writers where room_code=_code and round=r.round;
  select count(*) into n from mortplash_private.party_answers where room_code=_code and round=r.round;
  if n=total or r.deadline<=now_ms then perform mortplash_private.party_open(_code,1);end if;
 elsif r.phase='vote' then
  select id into mid from mortplash_private.party_matchups where room_code=_code and round=r.round and position=r.active_matchup;
  select count(*) into n from mortplash_private.party_votes where matchup_id=mid;
  select count(*)-2 into total from mortplash_private.players where room_code=_code;
  if n>=total or r.deadline<=now_ms then perform mortplash_private.flow_reveal(_code,'question');end if;
 elsif r.phase='results' and r.deadline<=now_ms then
  if r.result_kind='question' then
   select min(position) into pos from mortplash_private.party_matchups where room_code=_code and round=r.round and position>r.active_matchup;
   if pos is null then perform mortplash_private.flow_reveal(_code,'round');else perform mortplash_private.party_open(_code,pos);end if;
  elsif r.round>=r.max_rounds then update mortplash_private.rooms set phase='finished',deadline=null where code=_code;
  else perform mortplash_private.party_begin(_code,r.round+1);end if;
 end if;
end;$fn$;
