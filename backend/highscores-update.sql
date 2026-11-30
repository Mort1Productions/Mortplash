-- Server-computed, permanent best single-game scores. No FK to temporary rooms.
-- Device secrets are hashed, never returned, and bound only with a player token.
begin;
alter table mortplash_private.players add column if not exists highscore_profile text
 check(highscore_profile is null or highscore_profile ~ '^[a-f0-9]{64}$');
create table if not exists mortplash_private.highscores(
 profile text primary key check(profile ~ '^[a-f0-9]{64}$'),
 nickname text not null check(char_length(nickname) between 2 and 18),
 avatar_id integer not null check(avatar_id>=0),
 score integer not null check(score>0),
 rounds integer not null check(rounds between 1 and 5),
 participants integer not null check(participants between 1 and 12),
 achieved_at bigint not null
);
create index if not exists mortplash_highscore_ranking on mortplash_private.highscores(score desc,achieved_at,profile);
alter table mortplash_private.highscores enable row level security;
revoke all on mortplash_private.highscores from public,anon,authenticated;
grant select,insert,update on mortplash_private.highscores to service_role;

create or replace function mortplash_private.bind_highscore_player(_code text,_token text,_secret text) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if _secret is null or _secret !~ '^[a-f0-9]{64}$' or coalesce(_token,'') !~ '^[a-f0-9]{64}$' then return;end if;
 update mortplash_private.players set highscore_profile=encode(extensions.digest(_secret,'sha256'),'hex')
 where room_code=_code and not is_bot and highscore_profile is null
 and token_hash=encode(extensions.digest(_token,'sha256'),'hex');
end;$$;

create or replace function mortplash_private.record_game_highscores() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 -- A manual early finish, a lobby or an incomplete last round earns no record.
 if new.phase='finished' and old.phase='results' and new.remix_flow
 and old.round=old.max_rounds and old.result_kind='round'
 and old.deadline<=floor(extract(epoch from clock_timestamp())*1000)::bigint then
  insert into mortplash_private.highscores as records(profile,nickname,avatar_id,score,rounds,participants,achieved_at)
  select distinct on (p.highscore_profile) p.highscore_profile,p.nickname,p.avatar_id,
   mortplash_private.remix_score(new.code,p.id)+coalesce(ms.points,0),new.max_rounds,
   (select count(*) from mortplash_private.players where room_code=new.code),new.finished_at
  from mortplash_private.players p left join mortplash_private.remix_mini_scores ms on ms.player_id=p.id and ms.room_code=new.code
  where p.room_code=new.code and not p.is_bot and p.highscore_profile is not null
   and mortplash_private.remix_score(new.code,p.id)+coalesce(ms.points,0)>0
  order by p.highscore_profile,(mortplash_private.remix_score(new.code,p.id)+coalesce(ms.points,0)) desc,p.slot
  on conflict(profile) do update set nickname=excluded.nickname,avatar_id=excluded.avatar_id,score=excluded.score,
   rounds=excluded.rounds,participants=excluded.participants,achieved_at=excluded.achieved_at
  where excluded.score>records.score;
 end if;
 return new;
end;$$;
drop trigger if exists mortplash_record_highscores on mortplash_private.rooms;
create trigger mortplash_record_highscores after update of phase on mortplash_private.rooms
for each row when(old.phase is distinct from new.phase) execute function mortplash_private.record_game_highscores();

create or replace function mortplash_private.top_highscores() returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('nickname',nickname,'avatarId',avatar_id,'score',score,
  'rounds',rounds,'players',participants,'achievedAt',achieved_at) order by score desc,achieved_at,profile),'[]'::jsonb)
 from (select * from mortplash_private.highscores order by score desc,achieved_at,profile limit 3) ranked;
$$;

do $patch$ declare d text;marker text;begin
 d:=pg_get_functiondef('public.mortplash_web_api(jsonb,text,text,text)'::regprocedure);
 if position('-- highscore-player-binding' in d)=0 then
  marker:='  verified_request:=';
  if position(marker in d)=0 then raise exception 'Player binding insertion point missing';end if;
  d:=replace(d,marker,$bind$
  -- highscore-player-binding: possession of an existing player token is required.
  perform mortplash_private.bind_highscore_player(upper(coalesce(_request->>'code','')),_player_token,_request->>'highscoreKey');
  verified_request:=$bind$);
  d:=replace(d,'(_request-''host''','(_request-''highscoreKey''-''host''');
  marker:='  response:=public.mortplash_api(verified_request,gateway_key);';
  if position(marker in d)=0 then raise exception 'Join binding insertion point missing';end if;
  d:=replace(d,marker,marker||$join$
  if action='join' and response->>'status'='200' then
   perform mortplash_private.bind_highscore_player(upper(coalesce(_request->>'code','')),response->'data'->>'token',_request->>'highscoreKey');
  end if;
$join$);
  execute d;
 end if;
 d:=pg_get_functiondef('mortplash_private.remix_state(text,text,text,boolean)'::regprocedure);
 if position('top_highscores' in d)=0 then
  if position('return s;' in d)=0 then raise exception 'Final state insertion point missing';end if;
  d:=replace(d,'return s;',$state$
 if r.phase='finished' then s:=s||jsonb_build_object('highscores',mortplash_private.top_highscores());end if;
 return s;$state$);execute d;
 end if;
end;$patch$;
revoke all on function mortplash_private.bind_highscore_player(text,text,text),mortplash_private.record_game_highscores(),mortplash_private.top_highscores() from public,anon,authenticated;
grant execute on function mortplash_private.bind_highscore_player(text,text,text),mortplash_private.record_game_highscores(),mortplash_private.top_highscores() to service_role;
notify pgrst,'reload schema';
commit;
