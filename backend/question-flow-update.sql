-- Mortplash: sequential questions, VIP/TV start, automatic pairing and cat bonus.
begin;
-- One shared question at a time. Existing in-progress games retain v1.1.
alter table mortplash_private.rooms add column if not exists question_flow boolean not null default false;
alter table mortplash_private.rooms add column if not exists vip_player_id uuid references mortplash_private.players(id) on delete set null;
create index if not exists mortplash_room_vip on mortplash_private.rooms(vip_player_id);
alter table mortplash_private.rooms add column if not exists result_kind text check(result_kind in ('question','round'));
alter table mortplash_private.players add column if not exists is_auto_bot boolean not null default false;
create table if not exists mortplash_private.cat_points(
 room_code text not null references mortplash_private.rooms(code) on delete cascade,
 round integer not null check(round between 1 and 5),
 player_id uuid not null references mortplash_private.players(id) on delete cascade,
 points integer not null default 0 check(points between 0 and 20),
 last_pet_at bigint not null default 0,
 primary key(room_code,round,player_id)
);
create index if not exists mortplash_cat_player on mortplash_private.cat_points(player_id);
alter table mortplash_private.cat_points enable row level security;
revoke all on mortplash_private.cat_points from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.cat_points to service_role;
do $backup$
begin
 if to_regprocedure('mortplash_private.classic_matchup_api(jsonb,text)') is null then
  execute replace(pg_get_functiondef('public.mortplash_api(jsonb,text)'::regprocedure),'public.mortplash_api(', 'mortplash_private.classic_matchup_api(');
 end if;
end;
$backup$;

create or replace function mortplash_private.flow_bot_name(_code text)
returns text language plpgsql volatile security invoker set search_path='' as $fn$
declare names text[]:=array['Voldemort','Mortini','Morticia','Mortimus','Mortzilla','Mortadella','Mortalicious','Mortinator','Morty','Morth Vader','Mortacus','Mortifer','Mortissimo','Mortellini','Mortastic','Lord Mort','Captain Mort','Mortnado','Mort Goblin','Mortasaurus']; candidate text; tries integer:=0;
begin
 loop
  candidate:=names[1+floor(random()*array_length(names,1))::integer];
  if tries>12 then candidate:=left(candidate,13)||' '||lpad(floor(random()*1000)::text,3,'0'); end if;
  exit when not exists(select 1 from mortplash_private.players p where p.room_code=_code and p.nickname_key=lower(candidate));
  tries:=tries+1;
 end loop;
 return candidate;
end;
$fn$;

create or replace function mortplash_private.flow_sync_bot(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype; n integer; slot_no integer; name text; bot_row record;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if r.phase<>'lobby' then return; end if;
 if r.vip_player_id is null then
  update mortplash_private.rooms set vip_player_id=(select p.id from mortplash_private.players p where p.room_code=_code and not p.is_bot order by p.joined_at,p.slot,p.id limit 1) where code=_code;
 end if;
 select count(*) into n from mortplash_private.players where room_code=_code and not is_auto_bot;
 if n%2=0 then delete from mortplash_private.players where room_code=_code and is_auto_bot;
 elsif not exists(select 1 from mortplash_private.players where room_code=_code and is_auto_bot) then
  select s into slot_no from generate_series(0,11) s where not exists(select 1 from mortplash_private.players p where p.room_code=_code and p.slot=s) order by s limit 1;
  name:=mortplash_private.flow_bot_name(_code);
  insert into mortplash_private.players(room_code,slot,nickname,nickname_key,token_hash,joined_at,avatar_id,is_bot,is_auto_bot)
  values(_code,slot_no,name,lower(name),encode(extensions.digest(encode(extensions.gen_random_bytes(32),'hex'),'sha256'),'hex'),floor(extract(epoch from clock_timestamp())*1000)::bigint,floor(random()*10)::integer,true,true);
 end if;
 for bot_row in select id from mortplash_private.players where room_code=_code and is_bot and nickname !~* 'mort' loop
  name:=mortplash_private.flow_bot_name(_code);
  update mortplash_private.players set nickname=name,nickname_key=lower(name) where id=bot_row.id;
 end loop;
end;
$fn$;

create or replace function mortplash_private.flow_begin_round(_code text,_round integer)
returns void language plpgsql security invoker set search_path='' as $fn$
begin
 perform mortplash_private.begin_matchup_round(_code,_round);
 update mortplash_private.rooms set active_matchup=1,result_kind=null where code=_code;
end;
$fn$;

create or replace function mortplash_private.flow_reveal(_code text,_kind text)
returns void language sql security invoker set search_path='' as $fn$
 update mortplash_private.rooms set phase='results',result_kind=_kind,
 results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint,
 deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+10000,
 active_matchup=case when _kind='round' then null else active_matchup end where code=_code;
$fn$;

create or replace function mortplash_private.flow_tick_bots(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype; mid uuid; p record; target uuid; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code;
 select id into mid from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
 if r.phase='write' then
  for p in select player.id from mortplash_private.players player join mortplash_private.matchup_players mp on mp.player_id=player.id and mp.matchup_id=mid
   where player.is_bot and now_ms>=r.deadline-90000+2000+(player.slot*1379+r.round*991)%5000 loop
   insert into mortplash_private.answers(room_code,round,player_id,body,matchup_id) values(_code,r.round,p.id,mortplash_private.bot_answer(r.question_language),mid) on conflict(room_code,round,player_id) do nothing;
  end loop;
 elsif r.phase='vote' then
  for p in select player.id from mortplash_private.players player where player.room_code=_code and player.is_bot
   and now_ms>=r.deadline-45000+1800+(player.slot*1297+r.round*661)%3500
   and not exists(select 1 from mortplash_private.matchup_players mp where mp.matchup_id=mid and mp.player_id=player.id)
   and not exists(select 1 from mortplash_private.votes v where v.matchup_id=mid and v.voter_id=player.id) loop
   select id into target from mortplash_private.answers where matchup_id=mid order by random() limit 1;
   if target is not null then insert into mortplash_private.votes(room_code,round,voter_id,answer_id,matchup_id) values(_code,r.round,p.id,target,mid) on conflict(matchup_id,voter_id) do nothing; end if;
  end loop;
 end if;
end;
$fn$;

create or replace function mortplash_private.flow_open_vote(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare n integer;
begin
 select count(*) into n from mortplash_private.answers a join mortplash_private.matchups m on m.id=a.matchup_id join mortplash_private.rooms r on r.code=m.room_code and r.round=m.round and r.active_matchup=m.position where r.code=_code;
 if n<2 then perform mortplash_private.flow_reveal(_code,'question');
 else update mortplash_private.rooms set phase='vote',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 where code=_code; end if;
end;
$fn$;

create or replace function mortplash_private.flow_advance(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype; mid uuid; n integer; eligible integer; pos integer; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if r.phase='lobby' then perform mortplash_private.flow_sync_bot(_code);return;end if;
 if r.phase='finished' then return;end if;
 select id into mid from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
 perform mortplash_private.flow_tick_bots(_code);
 if r.phase='write' then
  select count(*) into n from mortplash_private.answers where matchup_id=mid;
  if n>=2 or r.deadline<=now_ms then perform mortplash_private.flow_open_vote(_code);end if;
 elsif r.phase='vote' then
  select count(*)-2 into eligible from mortplash_private.players where room_code=_code;
  select count(*) into n from mortplash_private.votes where matchup_id=mid;
  if n>=eligible or r.deadline<=now_ms then perform mortplash_private.flow_reveal(_code,'question');end if;
 elsif r.phase='results' and r.deadline<=now_ms then
  if r.result_kind='question' then
   select min(position) into pos from mortplash_private.matchups where room_code=_code and round=r.round and position>r.active_matchup;
   if pos is null then perform mortplash_private.flow_reveal(_code,'round');
   else update mortplash_private.rooms set phase='write',active_matchup=pos,result_kind=null,results_started_at=null,deadline=now_ms+90000 where code=_code;end if;
  elsif r.round>=r.max_rounds then update mortplash_private.rooms set phase='finished',deadline=null where code=_code;
  else perform mortplash_private.flow_begin_round(_code,r.round+1);end if;
 end if;
end;
$fn$;

create or replace function mortplash_private.flow_state(_code text,_host text,_token text,_screen boolean default false)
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
  prompt integer; max_points integer; vip_id uuid;
begin
  select * into r from mortplash_private.rooms where code=_code;
  select * into me from mortplash_private.players where room_code=_code
    and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
  vip_id:=r.vip_player_id;
  revealed:=r.phase in ('results','finished');
  select count(*) into n_players from mortplash_private.players where room_code=_code;
  select count(*) into n_answers from mortplash_private.answers where room_code=_code and round=r.round;
  select count(*) into n_matchups from mortplash_private.matchups where room_code=_code and round=r.round;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.slot),'[]'::jsonb) into players_json from (
    select p.id,p.slot,p.nickname,p.is_bot as "isBot",coalesce(p.avatar_id,p.slot%10) as "avatarId",count(v.id)*100+(select coalesce(sum(cp.points),0) from mortplash_private.cat_points cp where cp.player_id=p.id and cp.round<=r.round) as score,
      p.is_auto_bot as "isAutoBot",p.id=vip_id as "isVip",
      (select coalesce(sum(cp.points),0) from mortplash_private.cat_points cp where cp.player_id=p.id and cp.round<=r.round) as "catPoints",
      case when revealed then count(v.id) filter(where a.round=r.round and (r.result_kind='round' or m.position=r.active_matchup))*100
       +case when r.result_kind='round' then (select coalesce(sum(cp.points),0) from mortplash_private.cat_points cp where cp.player_id=p.id and cp.round=r.round) else 0 end else 0 end as "resultGain"
    from mortplash_private.players p
    left join mortplash_private.answers a on a.player_id=p.id and a.round<=r.round
    left join mortplash_private.matchups m on m.id=a.matchup_id
    left join mortplash_private.votes v on v.answer_id=a.id and (a.round<r.round or r.phase='finished' or r.result_kind='round' or m.position<r.active_matchup or (revealed and m.position=r.active_matchup))
    where p.room_code=_code group by p.id
  ) x;
  select matchup_id into own_matchup from mortplash_private.matchup_players where room_code=_code and round=r.round and player_id=me.id;
  select * into active from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
  shown_id:=active.id;
  select count(*) into n_contestants from mortplash_private.matchup_players where matchup_id=active.id;
  eligible:=n_players-n_contestants;
  select count(*) into n_answers from mortplash_private.answers where matchup_id=active.id;
  if r.phase='vote' then select count(*) into n_votes from mortplash_private.votes where matchup_id=active.id;end if;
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
      'answer',mine_answer,'vote',mine_vote,'matchupId',own_matchup,
      'canAnswer',r.phase='write' and own_matchup=active.id,
      'canPet',r.phase='write' and mine_answer is not null,
      'catPoints',(select coalesce(sum(cp.points),0) from mortplash_private.cat_points cp where cp.player_id=me.id and cp.round=r.round));
  end if;
  if r.phase in ('lobby','write') then answers_json:='[]'::jsonb;
  else
    select coalesce(jsonb_agg(
      jsonb_build_object('id',a.id,'text',a.body,'isOwn',coalesce(a.player_id=me.id,false),'matchupId',a.matchup_id) ||
      case when revealed then jsonb_build_object('playerId',p.id,'slot',p.slot,'avatarId',coalesce(p.avatar_id,p.slot%10),'nickname',p.nickname,'isBot',p.is_bot,
        'votes',(select count(*) from mortplash_private.votes v where v.answer_id=a.id)) else '{}'::jsonb end order by a.sort_key
    ),'[]'::jsonb) into answers_json
    from mortplash_private.answers a join mortplash_private.players p on p.id=a.player_id
    where a.room_code=_code and a.round=r.round and ((revealed and r.result_kind is distinct from 'question') or a.matchup_id=shown_id);
  end if;
  matchups_json:='[]'::jsonb;
  if revealed or r.phase='write' then
    select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'index',m.position,'prompt',mortplash_private.prompt_text_for_language(m.prompt_id,r.question_language),
      'size',(select count(*) from mortplash_private.matchup_players mp where mp.matchup_id=m.id),
      'skipped',revealed and (select count(*) from mortplash_private.answers a where a.matchup_id=m.id)<2) order by m.position),'[]'::jsonb)
    into matchups_json from mortplash_private.matchups m where m.room_code=_code and m.round=r.round and ((revealed and r.result_kind is distinct from 'question') or m.id=active.id);
  end if;
  winners_json:='[]'::jsonb;
  if revealed then
    select max(x.points) into max_points from (
      select count(v.id)*100 as points from mortplash_private.answers a
      left join mortplash_private.votes v on v.answer_id=a.id
      where a.room_code=_code and a.round=r.round and (r.result_kind is distinct from 'question' or a.matchup_id=active.id) group by a.player_id
    ) x;
    if max_points>0 then
      select coalesce(jsonb_agg(to_jsonb(x) order by x.slot),'[]'::jsonb) into winners_json from (
        select p.id,p.slot,p.nickname,p.is_bot as "isBot",coalesce(p.avatar_id,p.slot%10) as "avatarId",count(v.id)*100 as score
        from mortplash_private.players p join mortplash_private.answers a on a.player_id=p.id and a.round=r.round
        left join mortplash_private.votes v on v.answer_id=a.id
        where p.room_code=_code and (r.result_kind is distinct from 'question' or a.matchup_id=active.id) group by p.id having count(v.id)*100=max_points
      ) x;
    end if;
  end if;
  return jsonb_build_object(
    'room',jsonb_build_object('code',r.code,'phase',r.phase,'round',r.round,'maxRounds',r.max_rounds,'deadline',r.deadline,'promptId',prompt,'matchupMode',true,
      'questionLanguage',r.question_language,'questionText',mortplash_private.prompt_text_for_language(prompt,r.question_language),
      'flowMode',true,'resultKind',r.result_kind,'questionNumber',coalesce(r.active_matchup,n_matchups),'questionCount',n_matchups,
      'questionOrdinal',case when r.round>0 then (r.round-1)*n_matchups+coalesce(r.active_matchup,n_matchups) else 0 end,
      'resultsStartedAt',case when revealed then r.results_started_at else null end,
      'resultsRevealUntil',case when r.phase='results' then r.results_started_at+10000 else null end),
    'canStart',r.phase='lobby' and n_players>=4 and (_screen or coalesce(_host=r.host_user,false) or me.id=vip_id),'players',players_json,'isHost',coalesce(_host=r.host_user,false) and not _screen,'me',me_json,'answers',answers_json,
    'matchup',matchup_json,'matchups',matchups_json,'roundWinners',winners_json,
    'stats',jsonb_build_object('players',n_players,'writers',n_contestants,'manualBots',(select count(*) from mortplash_private.players p where p.room_code=_code and p.is_bot and not p.is_auto_bot),'autoBots',(select count(*) from mortplash_private.players p where p.room_code=_code and p.is_auto_bot),'bots',(select count(*) from mortplash_private.players p where p.room_code=_code and p.is_bot),'humans',(select count(*) from mortplash_private.players p where p.room_code=_code and not p.is_bot),'answers',n_answers,'votes',n_votes,'eligibleVoters',eligible,'matchups',n_matchups,
      'pairs',case when n_players>=4 then (n_players-case when n_players%2=1 then 3 else 0 end)/2 else 0 end,
      'trios',case when n_players>=4 and n_players%2=1 then 1 else 0 end),
    'serverTime',floor(extract(epoch from clock_timestamp())*1000)::bigint
  );
end;
$fn$;

create or replace function mortplash_private.question_flow_api(_request jsonb,_gateway_key text)
returns jsonb language plpgsql security invoker set search_path='' as $api$
#variable_conflict use_variable
declare
 action text:=_request->>'action';code text:=upper(coalesce(_request->>'code',''));
 host_name text:=nullif(_request->>'host','');token text:=coalesce(_request->>'playerToken','');
 r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;
 is_host boolean;screen_ok boolean;vip uuid;mid uuid;own_mid uuid;answer_id uuid;
 response jsonb;body text;n integer;requested integer;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 if _gateway_key is null or length(_gateway_key)<>64 or not exists(select 1 from mortplash_private.settings where key='gateway_sha256' and value=encode(extensions.digest(_gateway_key,'sha256'),'hex')) then return mortplash_private.error_response(401,'Unauthorized request.');end if;
 if action in ('session','create') then
  response:=mortplash_private.classic_matchup_api(_request,_gateway_key);
  if action='create' and response->>'status'='200' then
   code:=response->'data'->>'code';update mortplash_private.rooms set question_flow=true where rooms.code=code;
   perform mortplash_private.flow_sync_bot(code);
  end if;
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
  response:=mortplash_private.classic_matchup_api(_request,_gateway_key);
  perform mortplash_private.flow_sync_bot(code);return response;
 end if;
 if action in ('screen_state','screen_start') then
  if not screen_ok then return mortplash_private.error_response(401,'This TV link is invalid. Ask the host to share a new TV link.');end if;
 elsif not is_host and me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
 if r.phase='lobby' then update mortplash_private.rooms room set question_flow=true where room.code=code;end if;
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
 perform mortplash_private.flow_advance(code);select * into r from mortplash_private.rooms room where room.code=code;
 vip:=r.vip_player_id;
 select m.id into mid from mortplash_private.matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
 select mp.matchup_id into own_mid from mortplash_private.matchup_players mp where mp.room_code=code and mp.round=r.round and mp.player_id=me.id;
 if action='state' then return jsonb_build_object('status',200,'data',mortplash_private.flow_state(code,host_name,token,false));end if;
 if action='screen_state' then return jsonb_build_object('status',200,'data',mortplash_private.flow_state(code,null,'',true));end if;
 if action in ('start','screen_start') then
  if not (is_host or me.id=vip or (action='screen_start' and screen_ok)) then return mortplash_private.error_response(403,'Only the first human player or host can start.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has already started.');end if;
  select count(*) into n from mortplash_private.players p where p.room_code=code;
  if n<4 then return mortplash_private.error_response(400,'You need at least four players so every matchup has voters.');end if;
  perform mortplash_private.flow_begin_round(code,1);
 elsif action='answer' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if mid is null or r.phase<>'write' or mid is distinct from own_mid or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','')<>mid::text then return mortplash_private.error_response(409,'That question has ended. Refresh the game and try again.');end if;
  body:=btrim(coalesce(_request->>'answer',''));
  if char_length(body) not between 1 and 180 then return mortplash_private.error_response(400,'Write an answer between 1 and 180 characters.');end if;
  insert into mortplash_private.answers(room_code,round,player_id,body,matchup_id) values(code,r.round,me.id,body,mid) on conflict(room_code,round,player_id) do nothing;
  get diagnostics n=row_count;
  if n=0 then return mortplash_private.error_response(409,'Your answer was already submitted.');end if;
  perform mortplash_private.flow_advance(code);
 elsif action='vote' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if mid is null or r.phase<>'vote' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','')<>mid::text then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');end if;
  if own_mid=mid then return mortplash_private.error_response(403,'Only players outside this matchup can vote.');end if;
  begin answer_id:=(_request->>'answerId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'That answer does not belong to this round.');end;
  if not exists(select 1 from mortplash_private.answers a where a.id=answer_id and a.matchup_id=mid) then return mortplash_private.error_response(400,'That answer does not belong to this round.');end if;
  insert into mortplash_private.votes(room_code,round,voter_id,answer_id,matchup_id) values(code,r.round,me.id,answer_id,mid) on conflict(matchup_id,voter_id) do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Your vote was already submitted.');end if;
  perform mortplash_private.flow_advance(code);
 elsif action='pet' then
  if me.id is null or r.phase<>'write' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','')<>mid::text or not exists(select 1 from mortplash_private.answers a where a.player_id=me.id and a.room_code=code and a.round=r.round) then return mortplash_private.error_response(409,'The cat is resting. Answer first and wait for writing time.');end if;
  insert into mortplash_private.cat_points as cp(room_code,round,player_id,points,last_pet_at) values(code,r.round,me.id,1,now_ms)
  on conflict(room_code,round,player_id) do update set points=cp.points+1,last_pet_at=now_ms where cp.points<20 and cp.last_pet_at<=now_ms-350 returning points into n;
  if n is null then select points into n from mortplash_private.cat_points cp where cp.room_code=code and cp.round=r.round and cp.player_id=me.id;end if;
  return jsonb_build_object('status',200,'data',jsonb_build_object('points',n));
 elsif action in ('open_vote','reveal','finish','next') then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  if r.phase='results' then return mortplash_private.error_response(409,'Round results are shown for at least 10 seconds.');end if;
  if action='finish' then update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
  elsif coalesce(_request->>'expectedRound','')<>r.round::text or (action in ('open_vote','reveal') and coalesce(_request->>'matchupId','')<>mid::text) then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
  elsif action='open_vote' and r.phase='write' then perform mortplash_private.flow_open_vote(code);
  elsif action='reveal' and r.phase='vote' then perform mortplash_private.flow_reveal(code,'question');
  else return mortplash_private.error_response(409,'The game advances automatically.');end if;
 else return mortplash_private.error_response(400,'Unknown action.');end if;
 perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
 return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
end;
$api$;

create or replace function public.mortplash_api(_request jsonb,_gateway_key text)
returns jsonb language plpgsql security invoker set search_path='' as $route$
declare r mortplash_private.rooms%rowtype;
begin
 if _request->>'action' in ('create','session') then
  if _request->>'flowVersion'='2' then return mortplash_private.question_flow_api(_request,_gateway_key);else return mortplash_private.classic_matchup_api(_request,_gateway_key);end if;
 end if;
 select * into r from mortplash_private.rooms where code=upper(coalesce(_request->>'code',''));
 if r.question_flow or (r.phase='lobby' and _request->>'flowVersion'='2') then return mortplash_private.question_flow_api(_request,_gateway_key);end if;
 return mortplash_private.classic_matchup_api(_request,_gateway_key);
end;
$route$;

revoke all on all functions in schema mortplash_private from public,anon,authenticated;
grant execute on all functions in schema mortplash_private to service_role;
revoke all on function public.mortplash_api(jsonb,text) from public,anon,authenticated;
grant execute on function public.mortplash_api(jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
