-- Source fragment assembled into matchup-update.sql; do not run separately.
alter table mortplash_private.rooms add column if not exists matchup_mode boolean not null default false;
alter table mortplash_private.rooms add column if not exists active_matchup integer;
alter table mortplash_private.rooms add column if not exists screen_token_hash text;
alter table mortplash_private.rooms add column if not exists results_started_at bigint;
alter table mortplash_private.rooms add column if not exists question_language text not null default 'nb' check (question_language in ('en','nb'));
alter table mortplash_private.rooms alter column question_language set default 'nb';
alter table mortplash_private.players add column if not exists is_bot boolean not null default false;

create table if not exists mortplash_private.matchups (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references mortplash_private.rooms(code) on delete cascade,
  round integer not null check (round between 1 and 5),
  position integer not null check (position between 1 and 6),
  prompt_id integer not null check (prompt_id between 0 and 39),
  unique (room_code,round,position),
  unique (id,room_code,round)
);
create table if not exists mortplash_private.matchup_players (
  matchup_id uuid not null,
  room_code text not null,
  round integer not null,
  player_id uuid not null references mortplash_private.players(id) on delete cascade,
  primary key (matchup_id,player_id),
  unique (room_code,round,player_id),
  foreign key (matchup_id,room_code,round)
    references mortplash_private.matchups(id,room_code,round) on delete cascade
);
create index if not exists mortplash_matchup_player on mortplash_private.matchup_players(player_id);
create index if not exists mortplash_matchup_membership_fk on mortplash_private.matchup_players(matchup_id,room_code,round);
alter table mortplash_private.answers add column if not exists matchup_id uuid references mortplash_private.matchups(id) on delete cascade;
alter table mortplash_private.votes add column if not exists matchup_id uuid references mortplash_private.matchups(id) on delete cascade;
alter table mortplash_private.votes drop constraint if exists votes_room_code_round_voter_id_key;
create unique index if not exists mortplash_one_matchup_vote on mortplash_private.votes(matchup_id,voter_id);
create unique index if not exists mortplash_one_legacy_vote on mortplash_private.votes(room_code,round,voter_id) where matchup_id is null;
create index if not exists mortplash_matchup_answers on mortplash_private.answers(matchup_id);
alter table mortplash_private.matchups enable row level security;
alter table mortplash_private.matchup_players enable row level security;
revoke all on mortplash_private.matchups,mortplash_private.matchup_players from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.matchups,mortplash_private.matchup_players to service_role;

-- Existing games keep their original rules. New games and existing lobbies use
-- matchups. Preserve the current implementation once, including avatar support.
do $legacy$
begin
  if to_regprocedure('mortplash_private.legacy_api(jsonb,text)') is null then
    execute replace(pg_get_functiondef('public.mortplash_api(jsonb,text)'::regprocedure),
      'public.mortplash_api(', 'mortplash_private.legacy_api(');
  end if;
end;
$legacy$;

create or replace function mortplash_private.begin_matchup_round(_code text, _round integer)
returns void language plpgsql security invoker set search_path=''
as $fn$
declare
  ids uuid[]; candidate uuid[]; best uuid[];
  group_size integer; group_start integer; group_end integer;
  n integer; pos integer; i integer; attempt integer; overlap integer; best_overlap integer:=1000;
  m_id uuid; prompt integer;
begin
  -- Caller holds the room row lock for the entire action.
  select count(*) into n from mortplash_private.players where room_code=_code;
  if n<4 then raise exception 'Matchups require at least four players'; end if;
  for attempt in 1..48 loop
    select array_agg(p.id order by random()) into candidate from mortplash_private.players p where p.room_code=_code;
    overlap:=0; group_start:=1;
    while group_start<=n loop
      group_size:=case when group_start=1 and n%2=1 then 3 else 2 end;
      group_end:=group_start+group_size-1;
      select overlap+count(*)::integer into overlap
      from mortplash_private.matchup_players a
      join mortplash_private.matchup_players b on b.matchup_id=a.matchup_id and a.player_id<b.player_id
      where a.room_code=_code and a.round=_round-1
        and a.player_id=any(candidate[group_start:group_end])
        and b.player_id=any(candidate[group_start:group_end]);
      group_start:=group_end+1;
    end loop;
    if overlap<best_overlap then best:=candidate; best_overlap:=overlap; end if;
    exit when best_overlap=0;
  end loop;
  ids:=best; group_start:=1; pos:=0;
  while group_start<=n loop
    pos:=pos+1;
    group_size:=case when group_start=1 and n%2=1 then 3 else 2 end;
    group_end:=group_start+group_size-1;
    select s into prompt from generate_series(0,39) s
    where not exists(select 1 from mortplash_private.matchups m where m.room_code=_code and m.prompt_id=s)
    order by random() limit 1;
    insert into mortplash_private.matchups(room_code,round,position,prompt_id)
      values(_code,_round,pos,prompt) returning id into m_id;
    for i in group_start..group_end loop
      insert into mortplash_private.matchup_players(matchup_id,room_code,round,player_id)
        values(m_id,_code,_round,ids[i]);
    end loop;
    group_start:=group_end+1;
  end loop;
  update mortplash_private.rooms set matchup_mode=true,phase='write',round=_round,active_matchup=null,results_started_at=null,
    deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+90000 where code=_code;
end;
$fn$;

create or replace function mortplash_private.next_matchup(_code text)
returns void language plpgsql security invoker set search_path=''
as $fn$
declare
  r mortplash_private.rooms%rowtype;
  next_position integer;
begin
  select * into r from mortplash_private.rooms where code=_code for update;
  -- Matchups with fewer than two submitted answers are skipped without votes.
  select m.position into next_position from mortplash_private.matchups m
  where m.room_code=_code and m.round=r.round and m.position>coalesce(r.active_matchup,0)
    and (select count(*) from mortplash_private.answers a where a.matchup_id=m.id)>=2
  order by m.position limit 1;
  update mortplash_private.rooms set
    phase=case when next_position is null then 'results' else 'vote' end,
    results_started_at=case when next_position is null then floor(extract(epoch from clock_timestamp())*1000)::bigint else null end,
    active_matchup=next_position,
    deadline=case when next_position is null then null else floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 end
  where code=_code;
end;
$fn$;

create or replace function mortplash_private.advance_matchups(_code text)
returns void language plpgsql security invoker set search_path=''
as $fn$
declare
  r mortplash_private.rooms%rowtype;
  active_id uuid;
  n_players integer; n_answers integer; n_votes integer; eligible integer;
  now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
  select * into r from mortplash_private.rooms where code=_code for update;
  if r.phase='results' and r.results_started_at is null then
    update mortplash_private.rooms set results_started_at=now_ms where code=_code;
  end if;
  if r.phase not in ('write','vote') then return; end if;
  perform mortplash_private.tick_bots(_code);
  select count(*) into n_players from mortplash_private.players where room_code=_code;
  if r.phase='write' then
    select count(*) into n_answers from mortplash_private.answers where room_code=_code and round=r.round;
    if r.deadline<=now_ms or n_answers>=n_players then perform mortplash_private.next_matchup(_code); end if;
  else
    select id into active_id from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
    select n_players-count(*)::integer into eligible from mortplash_private.matchup_players where matchup_id=active_id;
    select count(*) into n_votes from mortplash_private.votes where matchup_id=active_id;
    if r.deadline<=now_ms or n_votes>=eligible then perform mortplash_private.next_matchup(_code); end if;
  end if;
end;
$fn$;

create or replace function mortplash_private.matchup_state(_code text,_host text,_token text,_screen boolean default false)
returns jsonb language plpgsql security invoker set search_path=''
as $fn$
declare
  r mortplash_private.rooms%rowtype;
  me mortplash_private.players%rowtype;
  active mortplash_private.matchups%rowtype;
  own_matchup uuid; shown_id uuid;
  revealed boolean; mine_answer text; mine_vote uuid;
  players_json jsonb; answers_json jsonb; matchups_json jsonb; winners_json jsonb; me_json jsonb:=null; matchup_json jsonb:=null;
  n_players integer; n_answers integer; n_votes integer:=0; n_matchups integer; n_contestants integer:=0; eligible integer:=0;
  prompt integer; max_points integer;
begin
  select * into r from mortplash_private.rooms where code=_code;
  select * into me from mortplash_private.players where room_code=_code
    and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
  revealed:=r.phase in ('results','finished');
  select count(*) into n_players from mortplash_private.players where room_code=_code;
  select count(*) into n_answers from mortplash_private.answers where room_code=_code and round=r.round;
  select count(*) into n_matchups from mortplash_private.matchups where room_code=_code and round=r.round;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.slot),'[]'::jsonb) into players_json from (
    select p.id,p.slot,p.nickname,p.is_bot as "isBot",coalesce(p.avatar_id,p.slot%10) as "avatarId",count(v.id)*100 as score
    from mortplash_private.players p
    left join mortplash_private.answers a on a.player_id=p.id and a.round<=case when revealed then r.round else r.round-1 end
    left join mortplash_private.votes v on v.answer_id=a.id
    where p.room_code=_code group by p.id
  ) x;
  select matchup_id into own_matchup from mortplash_private.matchup_players where room_code=_code and round=r.round and player_id=me.id;
  if r.phase='vote' then
    select * into active from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
    shown_id:=active.id;
    select count(*) into n_contestants from mortplash_private.matchup_players where matchup_id=active.id;
    eligible:=n_players-n_contestants;
    select count(*) into n_votes from mortplash_private.votes where matchup_id=active.id;
  elsif r.phase='write' and me.id is not null then
    select * into active from mortplash_private.matchups where id=own_matchup;
    shown_id:=active.id;
    select count(*) into n_contestants from mortplash_private.matchup_players where matchup_id=active.id;
  end if;
  prompt:=active.prompt_id;
  if active.id is not null then
    matchup_json:=jsonb_build_object('id',active.id,'index',active.position,'count',n_matchups,'size',n_contestants,
      'isContestant',coalesce(own_matchup=active.id,false),
      'canVote',r.phase='vote' and me.id is not null and own_matchup is distinct from active.id);
  end if;
  if me.id is not null then
    select body into mine_answer from mortplash_private.answers where room_code=_code and round=r.round and player_id=me.id;
    select answer_id into mine_vote from mortplash_private.votes where matchup_id=shown_id and voter_id=me.id;
    me_json:=jsonb_build_object('id',me.id,'slot',me.slot,'avatarId',coalesce(me.avatar_id,me.slot%10),'nickname',me.nickname,
      'answer',mine_answer,'vote',mine_vote,'matchupId',own_matchup);
  end if;
  if r.phase in ('lobby','write') then answers_json:='[]'::jsonb;
  else
    select coalesce(jsonb_agg(
      jsonb_build_object('id',a.id,'text',a.body,'isOwn',coalesce(a.player_id=me.id,false),'matchupId',a.matchup_id) ||
      case when revealed then jsonb_build_object('playerId',p.id,'slot',p.slot,'avatarId',coalesce(p.avatar_id,p.slot%10),'nickname',p.nickname,'isBot',p.is_bot,
        'votes',(select count(*) from mortplash_private.votes v where v.answer_id=a.id)) else '{}'::jsonb end order by a.sort_key
    ),'[]'::jsonb) into answers_json
    from mortplash_private.answers a join mortplash_private.players p on p.id=a.player_id
    where a.room_code=_code and a.round=r.round and (revealed or a.matchup_id=shown_id);
  end if;
  matchups_json:='[]'::jsonb;
  if revealed or (r.phase='write' and (_screen or _host=r.host_user)) then
    select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'index',m.position,'prompt',mortplash_private.prompt_text_for_language(m.prompt_id,r.question_language),
      'size',(select count(*) from mortplash_private.matchup_players mp where mp.matchup_id=m.id),
      'skipped',revealed and (select count(*) from mortplash_private.answers a where a.matchup_id=m.id)<2) order by m.position),'[]'::jsonb)
    into matchups_json from mortplash_private.matchups m where m.room_code=_code and m.round=r.round;
  end if;
  winners_json:='[]'::jsonb;
  if revealed then
    select max(x.points) into max_points from (
      select count(v.id)*100 as points from mortplash_private.answers a
      left join mortplash_private.votes v on v.answer_id=a.id
      where a.room_code=_code and a.round=r.round group by a.player_id
    ) x;
    if max_points>0 then
      select coalesce(jsonb_agg(to_jsonb(x) order by x.slot),'[]'::jsonb) into winners_json from (
        select p.id,p.slot,p.nickname,p.is_bot as "isBot",coalesce(p.avatar_id,p.slot%10) as "avatarId",count(v.id)*100 as score
        from mortplash_private.players p join mortplash_private.answers a on a.player_id=p.id and a.round=r.round
        left join mortplash_private.votes v on v.answer_id=a.id
        where p.room_code=_code group by p.id having count(v.id)*100=max_points
      ) x;
    end if;
  end if;
  return jsonb_build_object(
    'room',jsonb_build_object('code',r.code,'phase',r.phase,'round',r.round,'maxRounds',r.max_rounds,'deadline',r.deadline,'promptId',prompt,'matchupMode',true,
      'questionLanguage',r.question_language,'questionText',mortplash_private.prompt_text_for_language(prompt,r.question_language),
      'resultsStartedAt',case when revealed then r.results_started_at else null end,
      'resultsRevealUntil',case when r.phase='results' then r.results_started_at+10000 else null end),
    'players',players_json,'isHost',coalesce(_host=r.host_user,false) and not _screen,'me',me_json,'answers',answers_json,
    'matchup',matchup_json,'matchups',matchups_json,'roundWinners',winners_json,
    'stats',jsonb_build_object('players',n_players,'bots',(select count(*) from mortplash_private.players p where p.room_code=_code and p.is_bot),'humans',(select count(*) from mortplash_private.players p where p.room_code=_code and not p.is_bot),'answers',n_answers,'votes',n_votes,'eligibleVoters',eligible,'matchups',n_matchups,
      'pairs',case when n_players>=4 then (n_players-case when n_players%2=1 then 3 else 0 end)/2 else 0 end,
      'trios',case when n_players>=4 and n_players%2=1 then 1 else 0 end),
    'serverTime',floor(extract(epoch from clock_timestamp())*1000)::bigint
  );
end;
$fn$;
