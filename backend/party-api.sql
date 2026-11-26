create or replace function mortplash_private.party_api(_request jsonb,_gateway_key text)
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
  response:=mortplash_private.question_flow_api(_request,_gateway_key);
  if action='create' and response->>'status'='200' then
   code:=response->'data'->>'code';update mortplash_private.rooms set question_flow=true,party_flow=true where rooms.code=code;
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
  response:=mortplash_private.question_flow_api(_request,_gateway_key);
  perform mortplash_private.flow_sync_bot(code);return response;
 end if;
 if action in ('screen_state','screen_start') then
  if not screen_ok then return mortplash_private.error_response(401,'This TV link is invalid. Ask the host to share a new TV link.');end if;
 elsif not is_host and me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
 if r.phase='lobby' then update mortplash_private.rooms room set question_flow=true,party_flow=true where room.code=code;end if;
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
 perform mortplash_private.party_advance(code);select * into r from mortplash_private.rooms room where room.code=code;
 vip:=r.vip_player_id;
 select m.id into mid from mortplash_private.party_matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
 own_mid:=null;
 if action='state' then return jsonb_build_object('status',200,'data',mortplash_private.party_state(code,host_name,token,false));end if;
 if action='screen_state' then return jsonb_build_object('status',200,'data',mortplash_private.party_state(code,null,'',true));end if;
 if action in ('start','screen_start') then
  if not (is_host or me.id=vip or (action='screen_start' and screen_ok)) then return mortplash_private.error_response(403,'Only the first human player or host can start.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has already started.');end if;
  select count(*) into n from mortplash_private.players p where p.room_code=code;
  if n<4 then return mortplash_private.error_response(400,'You need at least four players so every matchup has voters.');end if;
  perform mortplash_private.party_begin(code,1);
 elsif action='answer' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if r.phase<>'write' or coalesce(_request->>'expectedRound','')<>r.round::text then return mortplash_private.error_response(409,'That question has ended. Refresh the game and try again.');end if;
  begin own_mid:=(_request->>'matchupId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid task.');end;
  if not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=own_mid and w.room_code=code and w.round=r.round and w.player_id=me.id) then return mortplash_private.error_response(403,'That is not your task.');end if;
  if jsonb_typeof(_request->'lines') is distinct from 'array' then return mortplash_private.error_response(400,'Enter every answer.');end if;
  if jsonb_array_length(_request->'lines')<>(case when r.round=r.max_rounds then 3 else 1 end) or exists(select 1 from jsonb_array_elements(_request->'lines') x where jsonb_typeof(x)<>'string' or char_length(btrim(x#>>'{}')) not between 1 and (case when r.round=r.max_rounds then 60 else 180 end)) then return mortplash_private.error_response(400,'Enter every answer within the character limit.');end if;
  insert into mortplash_private.party_answers(room_code,round,player_id,lines,matchup_id) values(code,r.round,me.id,(select jsonb_agg(btrim(x)) from jsonb_array_elements_text(_request->'lines') x),own_mid) on conflict(matchup_id,player_id) do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Your answer was already submitted.');end if;
  perform mortplash_private.party_advance(code);
 elsif action='vote' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if mid is null or r.phase<>'vote' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','')<>mid::text then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');end if;
  if exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=me.id) then return mortplash_private.error_response(403,'Only players outside this matchup can vote.');end if;
  begin answer_id:=(_request->>'answerId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'That answer does not belong to this round.');end;
  if not exists(select 1 from mortplash_private.party_answers a where a.id=answer_id and a.matchup_id=mid) then return mortplash_private.error_response(400,'That answer does not belong to this round.');end if;
  insert into mortplash_private.party_votes(voter_id,answer_id,matchup_id) values(me.id,answer_id,mid) on conflict(matchup_id,voter_id) do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Your vote was already submitted.');end if;
  perform mortplash_private.party_advance(code);
 elsif action='bonus' then
  if me.id is null or coalesce(_request->>'expectedRound','')<>r.round::text
   or coalesce(_request->>'minigame','') is distinct from (array['panser','cat','hand','milk','shorts'])[1+(me.slot+r.round+ascii(substr(code,1,1)))%5]
   or not (r.phase='write' or (r.phase='vote' and (
    exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=me.id)
    or exists(select 1 from mortplash_private.party_votes v where v.matchup_id=mid and v.voter_id=me.id))))
   or (r.phase='write' and exists(select 1 from mortplash_private.party_writers w where w.room_code=code and w.round=r.round and w.player_id=me.id and not exists(select 1 from mortplash_private.party_answers a where a.matchup_id=w.matchup_id and a.player_id=me.id)))
  then return mortplash_private.error_response(409,'Finish your answers or vote before playing.');end if;
  insert into mortplash_private.cat_points as cp(room_code,round,player_id,points,last_pet_at) values(code,r.round,me.id,1,now_ms)
  on conflict(room_code,round,player_id) do update set points=cp.points+1,last_pet_at=now_ms where cp.points<20 and cp.last_pet_at<=now_ms-350 returning points into n;
  if n is null then select points into n from mortplash_private.cat_points cp where cp.room_code=code and cp.round=r.round and cp.player_id=me.id;end if;
  return jsonb_build_object('status',200,'data',jsonb_build_object('points',n));
 elsif action in ('open_vote','reveal','finish','next') then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  if r.phase='results' then return mortplash_private.error_response(409,'Round results are shown for at least 10 seconds.');end if;
  if action='finish' then update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
  elsif coalesce(_request->>'expectedRound','')<>r.round::text or (action in ('open_vote','reveal') and coalesce(_request->>'matchupId','')<>mid::text) then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
  elsif action='open_vote' and r.phase='write' then perform mortplash_private.party_open(code,1);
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
  if _request->>'flowVersion'='3' then return mortplash_private.party_api(_request,_gateway_key);else return mortplash_private.sequential_route(_request,_gateway_key);end if;
 end if;
 select * into r from mortplash_private.rooms where code=upper(coalesce(_request->>'code',''));
 if r.party_flow or (r.phase='lobby' and _request->>'flowVersion'='3') then return mortplash_private.party_api(_request,_gateway_key);end if;
 return mortplash_private.sequential_route(_request,_gateway_key);
end;$route$;
