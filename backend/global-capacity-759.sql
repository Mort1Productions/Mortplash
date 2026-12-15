-- Global room admission and Mort1-only capacity controls.
-- No existing room is interrupted by admission limits.
do $patch$
declare d text; marker text;
begin
 d:=pg_get_functiondef('mortplash_private.studio_api(jsonb,text)'::regprocedure);
 if position('-- global-capacity-759' in d)>0 then return;end if;
 marker:='  -- Serialize per host so concurrent creation requests cannot exceed the cap.';
 if position(marker in d)=0 then raise exception 'Room admission patch point missing';end if;
 d:=replace(d,marker,$admission$
  -- global-capacity-759: serialize admission across every host, including Mort1.
  perform pg_advisory_xact_lock(hashtextextended('mortplash:global-room-admission',0));
  if (select count(*) from mortplash_private.rooms where phase<>'finished')>=10
     or (host_name<>'Mort1' and (select count(*) from mortplash_private.rooms where phase<>'finished' and host_user<>'Mort1')>=9) then
    return mortplash_private.error_response(409,'Mortplash is at capacity. Please try again when a game ends.');
  end if;
$admission$||marker);
 marker:=' if action=''delete_room'' then';
 if position(marker in d)=0 then raise exception 'Admin capacity patch point missing';end if;
 d:=replace(d,marker,$admin$
 if action in ('admin_capacity','admin_close_abandoned') then
  if host_name is distinct from 'Mort1' then return mortplash_private.error_response(403,'Only Mort1 can manage server capacity.');end if;
  if action='admin_capacity' then
   select coalesce(jsonb_agg(to_jsonb(x) order by x."lastActivityAt" desc),'[]'::jsonb) into rows from (
    select rm.code,rm.host_user as host,rm.phase,rm.game_mode as "gameMode",rm.round,rm.last_activity_at as "lastActivityAt",
      rm.last_activity_at<=now_ms-900000 as abandoned,
      (select count(*) from mortplash_private.players p where p.room_code=rm.code and not p.is_bot) as humans
    from mortplash_private.rooms rm where rm.phase<>'finished'
   ) x;
   n:=jsonb_array_length(rows);
   return jsonb_build_object('status',200,'data',jsonb_build_object('rooms',rows,'activeRooms',n,'limit',10,'reservedForMort1',1,
    'estimatedConnections',coalesce((select sum((v->>'humans')::integer+2) from jsonb_array_elements(rows) v),0),
    'connectionLimit',200,'warning',n>=8 or coalesce((select sum((v->>'humans')::integer+2) from jsonb_array_elements(rows) v),0)>=150));
  end if;
  select * into r from mortplash_private.rooms where rooms.code=code for update;
  if not found then return mortplash_private.error_response(404,'Room not found.');end if;
  if r.phase='finished' or r.last_activity_at>now_ms-900000 then return mortplash_private.error_response(409,'Only rooms without gameplay activity for 15 minutes can be closed here.');end if;
  delete from mortplash_private.rooms where rooms.code=code;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
$admin$||marker);
 execute d;
end;$patch$;
