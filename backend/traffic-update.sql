begin;
alter table mortplash_private.rooms add column if not exists sync_driver text;
alter table mortplash_private.rooms add column if not exists sync_tv boolean not null default false;
alter table mortplash_private.rooms add column if not exists sync_until bigint not null default 0;
-- Timestamp-only writes and no-op writes are not gameplay changes.
create or replace function mortplash_private.broadcast_update() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if TG_OP='UPDATE' and TG_TABLE_NAME='rooms' and
 (to_jsonb(new)-array['last_activity_at','sync_driver','sync_tv','sync_until']) is not distinct from (to_jsonb(old)-array['last_activity_at','sync_driver','sync_tv','sync_until']) then return new;end if;
 perform realtime.send('{}'::jsonb,'updated','mortplash:'||coalesce(to_jsonb(new)->>'room_code',to_jsonb(new)->>'code'),false);
 return new;
end;$$;
do $patch$ declare d text;old text;begin
 d:=pg_get_functiondef('mortplash_private.remix_api(jsonb,text)'::regprocedure);
 old:='where room.code=code;end if;';
 if position('traffic-noop' in d)=0 then
 if position('if r.phase=''lobby'' then update mortplash_private.rooms room set question_flow=true,party_flow=true,remix_flow=true where room.code=code;end if;' in d)=0 then raise exception 'Lobby patch point missing';end if;
 d:=replace(d,'if r.phase=''lobby'' then update mortplash_private.rooms room set question_flow=true,party_flow=true,remix_flow=true where room.code=code;end if;',
 '-- traffic-noop'||chr(10)||'if r.phase=''lobby'' and not (r.question_flow and r.party_flow and r.remix_flow) then update mortplash_private.rooms room set question_flow=true,party_flow=true,remix_flow=true where room.code=code;end if;');execute d;
 end if;
d:=pg_get_functiondef('mortplash_private.remix_api(jsonb,text)'::regprocedure);
 if position('-- traffic-mini' in d)=0 then
 old:='perform mortplash_private.remix_advance(code);select * into r from mortplash_private.rooms room where room.code=code;';
 if position(old in d)=0 then raise exception 'Mini insertion point missing';end if;
 d:=replace(d,old,$mini$
 -- traffic-mini: lease is advisory; scoring/authentication remains authoritative.
 if action in ('state','screen_state') and r.phase='mini' and _request->>'miniOnly'='true' then
  if r.sync_until<now_ms or r.sync_driver=left(coalesce(_request->>'syncClient',''),64) or (action='screen_state' and not r.sync_tv) then
   update mortplash_private.rooms room set sync_driver=left(coalesce(_request->>'syncClient',''),64),sync_tv=(action='screen_state'),sync_until=now_ms+4500 where room.code=code;
   perform mortplash_private.remix_advance(code);
  end if;
  select * into r from mortplash_private.rooms room where room.code=code;
  if r.phase='mini' then
   return jsonb_build_object('status',200,'data',jsonb_build_object('miniDelta',true,'round',r.round,'serverTime',now_ms,
    'syncDriver',r.sync_driver=left(coalesce(_request->>'syncClient',''),64),
    'mini',jsonb_build_object('kind',r.remix_data->>'mini','start',r.remix_data->'miniStart','seed',r.remix_data->'miniSeed','cap',300,'winner',r.remix_data->'miniWinner',
    'scores',(select coalesce(jsonb_agg(jsonb_build_object('id',player_id,'points',points,'step',step,'streak',streak)),'[]') from mortplash_private.remix_mini_scores where room_code=code))));
  end if;
 else
  perform mortplash_private.remix_advance(code);select * into r from mortplash_private.rooms room where room.code=code;
 end if;
 $mini$);execute d;
 end if;
end;$patch$;
drop trigger if exists mortplash_mini_score_updated on mortplash_private.remix_mini_scores;
create trigger mortplash_mini_score_updated after update on mortplash_private.remix_mini_scores
for each row when (old.points is distinct from new.points or old.step is distinct from new.step)
execute function mortplash_private.broadcast_update();
do $patch$ declare d text;begin
 d:=pg_get_functiondef('public.mortplash_web_api(jsonb,text,text,text)'::regprocedure);
 if position('-- traffic-action-state' in d)=0 then
 if position('  return response;' in d)=0 then raise exception 'Action response patch point missing';end if;
 d:=replace(d,'  return response;',$response$
  -- traffic-action-state: authorised state only, never in a broadcast.
  if response->>'status'='200' and action in ('answer','vote','setup','shortlist','start','screen_start','avatar','language') then
   response:=jsonb_set(response,'{data}',response->'data'||jsonb_build_object('state',mortplash_private.remix_state(upper(_request->>'code'),host_name,coalesce(_player_token,''),action='screen_start')));
  end if;
  return response;
 $response$);execute d;
 end if;
end;$patch$;
commit;
