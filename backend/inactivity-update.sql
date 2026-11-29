begin;
alter table mortplash_private.rooms add column if not exists last_activity_at bigint;
update mortplash_private.rooms r set last_activity_at=greatest(created_at,coalesce((select max(joined_at) from mortplash_private.players p where p.room_code=r.code and not p.is_bot),created_at)) where last_activity_at is null;
alter table mortplash_private.rooms alter column last_activity_at set default (floor(extract(epoch from clock_timestamp())*1000)::bigint);
alter table mortplash_private.rooms alter column last_activity_at set not null;
create index if not exists mortplash_room_activity on mortplash_private.rooms(last_activity_at);
create or replace function mortplash_private.cleanup_finished_rooms() returns void language sql security invoker set search_path='' as $$
 delete from mortplash_private.rooms where code in (
  select code from mortplash_private.rooms where last_activity_at<=floor(extract(epoch from clock_timestamp())*1000)::bigint-1800000 for update skip locked
 );
$$;
do $patch$
declare definition text;
begin
 definition:=pg_get_functiondef('public.mortplash_web_api(jsonb,text,text,text)'::regprocedure);
 if position('-- real-gameplay-activity' in definition)=0 then
  if position('verified_request jsonb;' in definition)=0 or position('return public.mortplash_api(verified_request,gateway_key);' in definition)=0 then raise exception 'Activity insertion point missing';end if;
  definition:=replace(definition,'verified_request jsonb;','verified_request jsonb; response jsonb;');
  definition:=replace(definition,'  verified_request:=','  perform mortplash_private.cleanup_finished_rooms();'||chr(10)||'  verified_request:=');
  definition:=replace(definition,'return public.mortplash_api(verified_request,gateway_key);',$activity$
  -- real-gameplay-activity: successful user actions count; state/session polling does not.
  response:=public.mortplash_api(verified_request,gateway_key);
  if response->>'status'='200' and action in ('join','start','screen_start','answer','vote','bonus','mini_attempt','setup','shortlist','bots','language','avatar','open_vote','reveal','next','finish') then
   update mortplash_private.rooms set last_activity_at=now_ms where code=upper(coalesce(_request->>'code',''));
  end if;
  return response;
  $activity$);
  execute definition;
 end if;
end;
$patch$;
revoke all on function mortplash_private.cleanup_finished_rooms() from public,anon,authenticated;
grant execute on function mortplash_private.cleanup_finished_rooms() to service_role;
commit;
