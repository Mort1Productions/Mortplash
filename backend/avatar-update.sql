-- Mortplash: selectable avatars. Existing clients remain compatible.
alter table mortplash_private.players add column avatar_id smallint check (avatar_id between 0 and 9);
create trigger mortplash_player_avatar_changed after update of avatar_id on mortplash_private.players
for each row when (old.avatar_id is distinct from new.avatar_id) execute function mortplash_private.broadcast_update();
CREATE OR REPLACE FUNCTION public.mortplash_api(_request jsonb, _gateway_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare
  action text := _request->>'action';
  code text := upper(coalesce(_request->>'code',''));
  host_name text := nullif(_request->>'host','');
  player_token text := coalesce(_request->>'playerToken','');
  r mortplash_private.rooms%rowtype;
  me mortplash_private.players%rowtype;
  is_host boolean := false;
  now_ms bigint := floor(extract(epoch from clock_timestamp())*1000)::bigint;
  n integer; new_slot integer; nickname text; nickname_key text; secret_token text;
  selected_avatar integer;
  body text; chosen uuid; chosen_author uuid; ids integer[]; rooms_json jsonb;
begin
  if _gateway_key is null or length(_gateway_key)<>64 or
     not exists(select 1 from mortplash_private.settings where key='gateway_sha256'
       and value=encode(extensions.digest(_gateway_key,'sha256'),'hex')) then
    return mortplash_private.error_response(401,'Unauthorized request.');
  end if;
  if action='session' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into rooms_json from (
      select room.code,room.phase,room.round,room.max_rounds,room.created_at from mortplash_private.rooms room
      where room.host_user=host_name and room.created_at>now_ms-86400000 order by room.created_at desc limit 6
    ) x;
    return jsonb_build_object('status',200,'data',jsonb_build_object('loggedIn',host_name is not null,'username',host_name,'rooms',rooms_json));
  end if;
  if action='create' then
    if host_name is null then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    select count(*) into n from mortplash_private.rooms where host_user=host_name and created_at>now_ms-86400000 and phase<>'finished';
    if n>=12 then return mortplash_private.error_response(400,'Finish an open game before creating more rooms.'); end if;
    n:=case when _request->>'rounds'='5' then 5 else 3 end;
    select array_agg(x.id) into ids from (select s as id from generate_series(0,39) s order by random() limit n) x;
    loop
      select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ',1+floor(random()*24)::integer,1),'') into code from generate_series(1,4);
      exit when not exists(select 1 from mortplash_private.rooms room where room.code=code);
    end loop;
    insert into mortplash_private.rooms(code,host_user,max_rounds,prompt_ids,created_at) values(code,host_name,n,ids,now_ms);
    return jsonb_build_object('status',200,'data',jsonb_build_object('code',code));
  end if;
  if code !~ '^[A-Z]{4}$' then return mortplash_private.error_response(400,'Enter the four-letter room code.'); end if;
  select * into r from mortplash_private.rooms room where room.code=code for update;
  if not found then return mortplash_private.error_response(404,'Room not found. Check the code and try again.'); end if;
  if r.created_at<now_ms-86400000 then return mortplash_private.error_response(410,'This room has expired. Ask the host to create a new one.'); end if;
  is_host:=coalesce(host_name=r.host_user,false);
  select * into me from mortplash_private.players p where p.room_code=code and p.token_hash=encode(extensions.digest(player_token,'sha256'),'hex');
  if action in ('join','avatar') and _request ? 'avatarId' then
    if jsonb_typeof(_request->'avatarId') is distinct from 'number' then return mortplash_private.error_response(400,'Choose one of the ten avatars.'); end if;
    if (_request->>'avatarId')::numeric not between 0 and 9 or (_request->>'avatarId')::numeric<>trunc((_request->>'avatarId')::numeric) then return mortplash_private.error_response(400,'Choose one of the ten avatars.'); end if;
    selected_avatar:=(_request->>'avatarId')::numeric::integer;
  end if;
  if action='join' then
    if me.id is not null then
      if r.phase='lobby' and selected_avatar is not null then update mortplash_private.players p set avatar_id=selected_avatar where p.id=me.id; end if;
      return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'existing',true,'avatarId',case when r.phase='lobby' and selected_avatar is not null then selected_avatar else coalesce(me.avatar_id,me.slot%10) end));
    end if;
    if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has started. Join when the host creates a new room.'); end if;
    nickname:=btrim(regexp_replace(coalesce(_request->>'nickname',''),'\s+',' ','g'));
    if char_length(nickname) not between 2 and 18 or nickname !~ '^[[:alnum:] _.''-]+$' then
      return mortplash_private.error_response(400,'Choose a nickname with 2–18 letters, numbers, spaces, or . _ '' -');
    end if;
    nickname_key:=lower(nickname);
    if exists(select 1 from mortplash_private.players p where p.room_code=code and p.nickname_key=nickname_key) then
      return mortplash_private.error_response(409,'That nickname is taken. Try another.');
    end if;
    select s into new_slot from generate_series(0,11) s where not exists(select 1 from mortplash_private.players p where p.room_code=code and p.slot=s) order by s limit 1;
    if new_slot is null then return mortplash_private.error_response(409,'The room is full. There is room for 12 players.'); end if;
    secret_token:=encode(extensions.gen_random_bytes(32),'hex');
    insert into mortplash_private.players(room_code,slot,nickname,nickname_key,token_hash,joined_at,avatar_id)
    values(code,new_slot,nickname,nickname_key,encode(extensions.digest(secret_token,'sha256'),'hex'),now_ms,coalesce(selected_avatar,new_slot%10));
    return jsonb_build_object('status',200,'data',jsonb_build_object('token',secret_token,'slot',new_slot,'nickname',nickname,'avatarId',coalesce(selected_avatar,new_slot%10)));
  end if;
  if not is_host and me.id is null then return mortplash_private.error_response(401,'Please join the room first.'); end if;
  if action='avatar' then
    if me.id is null then return mortplash_private.error_response(401,'Join as a player to choose an avatar.'); end if;
    if r.phase<>'lobby' then return mortplash_private.error_response(409,'Avatars can be changed in the lobby.'); end if;
    if selected_avatar is null then return mortplash_private.error_response(400,'Choose one of the ten avatars.'); end if;
    update mortplash_private.players p set avatar_id=selected_avatar where p.id=me.id;
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'avatarId',selected_avatar));
  end if;
  perform mortplash_private.advance_room(code);
  select * into r from mortplash_private.rooms room where room.code=code;
  if action='state' then
    return jsonb_build_object('status',200,'data',mortplash_private.room_state(code,host_name,player_token));
  end if;
  if action in ('start','next','open_vote','reveal','finish') then
    if not is_host then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    if action='finish' then update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
    elsif action in ('start','next') then
      if (action='start' and r.phase<>'lobby') or (action='next' and r.phase<>'results') then return mortplash_private.error_response(409,'The round has already changed. Refreshing the game.'); end if;
      select count(*) into n from mortplash_private.players p where p.room_code=code;
      if n<3 then return mortplash_private.error_response(400,'You need at least three players.'); end if;
      if r.round>=r.max_rounds then update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
      else update mortplash_private.rooms room set phase='write',round=round+1,deadline=now_ms+90000 where room.code=code; end if;
    elsif action='open_vote' then
      if r.phase<>'write' then return mortplash_private.error_response(409,'The writing round has ended.'); end if;
      select count(*) into n from mortplash_private.answers a where a.room_code=code and a.round=r.round;
      if n<2 then return mortplash_private.error_response(400,'Wait until at least two players have answered.'); end if;
      update mortplash_private.rooms room set phase='vote',deadline=now_ms+45000 where room.code=code;
    else
      if r.phase<>'vote' then return mortplash_private.error_response(409,'Voting has ended.'); end if;
      update mortplash_private.rooms room set phase='results',deadline=null where room.code=code;
    end if;
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
  end if;
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.'); end if;
  if action='answer' then
    if r.phase<>'write' then return mortplash_private.error_response(409,'Time is up. Wait for the next round.'); end if;
    body:=btrim(coalesce(_request->>'answer',''));
    if char_length(body) not between 1 and 180 then return mortplash_private.error_response(400,'Write an answer between 1 and 180 characters.'); end if;
    if exists(select 1 from mortplash_private.answers a where a.room_code=code and a.round=r.round and a.player_id=me.id) then return mortplash_private.error_response(409,'Your answer was already submitted.'); end if;
    insert into mortplash_private.answers(room_code,round,player_id,body) values(code,r.round,me.id,body);
  elsif action='vote' then
    if r.phase<>'vote' then return mortplash_private.error_response(409,'Voting has ended.'); end if;
    begin chosen:=(_request->>'answerId')::uuid; exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid answer.'); end;
    select a.player_id into chosen_author from mortplash_private.answers a where a.id=chosen and a.room_code=code and a.round=r.round;
    if chosen_author is null then return mortplash_private.error_response(400,'That answer does not belong to this round.'); end if;
    if chosen_author=me.id then return mortplash_private.error_response(400,'You cannot vote for your own answer.'); end if;
    if exists(select 1 from mortplash_private.votes v where v.room_code=code and v.round=r.round and v.voter_id=me.id) then return mortplash_private.error_response(409,'Your vote was already submitted.'); end if;
    insert into mortplash_private.votes(room_code,round,voter_id,answer_id) values(code,r.round,me.id,chosen);
  else return mortplash_private.error_response(400,'Unknown action.'); end if;
  perform mortplash_private.advance_room(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
end;
$function$;
CREATE OR REPLACE FUNCTION mortplash_private.room_state(_code text, _host text, _token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  r mortplash_private.rooms%rowtype;
  me mortplash_private.players%rowtype;
  revealed boolean; mine_answer text; mine_vote uuid;
  players_json jsonb; answers_json jsonb; me_json jsonb := null;
  n_players integer; n_answers integer; n_votes integer;
begin
  select * into r from mortplash_private.rooms where code=_code;
  select * into me from mortplash_private.players
  where room_code=_code and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
  revealed := r.phase in ('results','finished');
  select coalesce(jsonb_agg(to_jsonb(p) order by p.slot),'[]'::jsonb) into players_json from (
    select p.id,p.slot,p.nickname,coalesce(p.avatar_id,p.slot%10) as "avatarId",count(v.id)*100 as score from mortplash_private.players p
    left join mortplash_private.answers a on a.player_id=p.id
      and a.round<=case when revealed then r.round else r.round-1 end
    left join mortplash_private.votes v on v.answer_id=a.id
    where p.room_code=_code group by p.id
  ) p;
  if me.id is not null then
    select body into mine_answer from mortplash_private.answers where room_code=_code and round=r.round and player_id=me.id;
    select answer_id into mine_vote from mortplash_private.votes where room_code=_code and round=r.round and voter_id=me.id;
    me_json:=jsonb_build_object('id',me.id,'slot',me.slot,'avatarId',coalesce(me.avatar_id,me.slot%10),'nickname',me.nickname,'answer',mine_answer,'vote',mine_vote);
  end if;
  if r.phase in ('lobby','write') then answers_json:='[]'::jsonb;
  else
    select coalesce(jsonb_agg(
      jsonb_build_object('id',a.id,'text',a.body,'isOwn',coalesce(a.player_id=me.id,false)) ||
      case when revealed then jsonb_build_object('slot',p.slot,'avatarId',coalesce(p.avatar_id,p.slot%10),'nickname',p.nickname,
        'votes',(select count(*) from mortplash_private.votes v where v.answer_id=a.id))
      else '{}'::jsonb end order by a.sort_key
    ),'[]'::jsonb) into answers_json
    from mortplash_private.answers a join mortplash_private.players p on p.id=a.player_id
    where a.room_code=_code and a.round=r.round;
  end if;
  select count(*) into n_players from mortplash_private.players where room_code=_code;
  select count(*) into n_answers from mortplash_private.answers where room_code=_code and round=r.round;
  select count(*) into n_votes from mortplash_private.votes where room_code=_code and round=r.round;
  return jsonb_build_object(
    'room',jsonb_build_object('code',r.code,'phase',r.phase,'round',r.round,'maxRounds',r.max_rounds,'deadline',r.deadline,'promptId',r.prompt_ids[r.round]),
    'players',players_json,'isHost',coalesce(_host=r.host_user,false),'me',me_json,'answers',answers_json,
    'stats',jsonb_build_object('players',n_players,'answers',n_answers,'votes',n_votes),
    'serverTime',floor(extract(epoch from clock_timestamp())*1000)::bigint
  );
end;
$function$;
notify pgrst,'reload schema';
