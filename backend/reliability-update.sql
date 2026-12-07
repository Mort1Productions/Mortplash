-- 6.1.2: phase-independent owner cancellation and scheduled bot progression.
-- No table data is rewritten; only Mortplash private functions are changed.
begin;
create or replace function mortplash_private.next_bot_at(_code text) returns bigint
language plpgsql security invoker set search_path='' as $$
declare r mortplash_private.rooms%rowtype;due bigint;
begin
 select * into r from mortplash_private.rooms where code=_code;
 if r.phase='write' then
  select max(r.deadline-case when m.final then 120000 else 90000 end+2500+(p.slot*1379+m.position*997)%5000) into due
  from mortplash_private.party_writers w join mortplash_private.players p on p.id=w.player_id join mortplash_private.party_matchups m on m.id=w.matchup_id
  where w.room_code=_code and w.round=r.round and p.is_bot and not exists(select 1 from mortplash_private.party_answers a where a.matchup_id=w.matchup_id and a.player_id=w.player_id);
 elsif r.phase='vote' then
  select max(r.deadline-45000+2200+(p.slot*1297)%3500) into due
  from mortplash_private.players p join mortplash_private.party_matchups m on m.room_code=p.room_code and m.round=r.round and m.position=r.active_matchup
  where p.room_code=_code and p.is_bot
  and (r.remix_data->>'kind' in ('all','reverse','partners') or (r.remix_data->>'kind'='comeback' and p.id::text is distinct from r.remix_data->>'trailer') or not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=m.id and w.player_id=p.id))
  and (select count(*) from mortplash_private.remix_votes v where v.matchup_id=m.id and v.voter_id=p.id)<least(case when r.remix_data->>'kind' in ('all','reverse') then 2 else 1 end,
   (select count(*) from mortplash_private.party_answers a where a.matchup_id=m.id and a.player_id<>p.id and not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=m.id and w.player_id=a.player_id and w.partner=p.id) and (not(m.context?'finalists') or m.context->'finalists'?a.id::text)));
 end if;
 return due;
end;$$;
revoke all on function mortplash_private.next_bot_at(text) from public,anon,authenticated;
grant execute on function mortplash_private.next_bot_at(text) to service_role;
do $patch$ declare d text;marker text;begin
 d:=pg_get_functiondef('mortplash_private.remix_api(jsonb,text)'::regprocedure);
 if position('-- owner-cancel' in d)=0 then
  marker:=' if action in (''language'',''avatar'',''screen_link'') then';
  if position(marker in d)=0 then raise exception 'Cancellation patch point missing';end if;
  d:=replace(d,marker,$cancel$
 -- owner-cancel: do not advance a due final or apply the normal reveal lock.
 if action='finish' then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  update mortplash_private.rooms room set phase='finished',deadline=null,remix_data=remix_data||jsonb_build_object('aborted',true) where room.code=code;
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action in ('language','avatar','screen_link') then$cancel$);execute d;
 end if;
 d:=pg_get_functiondef('mortplash_private.record_game_highscores()'::regprocedure);
 if position('-- exclude-explicit-abort' in d)=0 then
  d:=replace(d,' if new.phase=''finished''',$score$
 -- exclude-explicit-abort, including an abort just after the natural deadline.
 if not coalesce((new.remix_data->>'aborted')::boolean,false) and new.phase='finished'$score$);execute d;
 end if;
 d:=pg_get_functiondef('mortplash_private.remix_state(text,text,text,boolean)'::regprocedure);
 if position('-- bot-wake-state' in d)=0 then
  if position(' return s;' in d)=0 then raise exception 'Bot state patch point missing';end if;
  d:=replace(d,' return s;',$state$
 -- bot-wake-state: only timing and an abort flag, no private bot text.
 s:=s||jsonb_build_object('nextBotAt',mortplash_private.next_bot_at(_code));
 s:=jsonb_set(s,'{room}',s->'room'||jsonb_build_object('aborted',coalesce((r.remix_data->>'aborted')::boolean,false)));
 return s;$state$);execute d;
 end if;
 d:=pg_get_functiondef('mortplash_private.remix_tick(text)'::regprocedure);
 if position('-- bot-invalidation' in d)=0 then
  d:=replace(d,'lim integer;','lim integer;changed integer:=0;affected integer;');
  if position('changed integer' in d)=0 then raise exception 'Bot declaration patch point missing';end if;
  -- Both inserts end in ON CONFLICT DO NOTHING; one invalidation per batch.
  d:=replace(d,'on conflict do nothing;', 'on conflict do nothing;get diagnostics affected=row_count;changed:=changed+affected;');
  d:=replace(d,chr(10)||'end;',$tick$
 -- bot-invalidation: never notify on a no-op read.
 if changed>0 then perform realtime.send('{}'::jsonb,'updated','mortplash:'||_code,false);end if;
end;$tick$);execute d;
 end if;
end;$patch$;
notify pgrst,'reload schema';
commit;
