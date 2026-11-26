begin;
alter table mortplash_private.rooms add column if not exists finished_at bigint;
create or replace function mortplash_private.mark_room_finished() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.phase='finished' and (old.phase is distinct from 'finished' or new.finished_at is null) then new.finished_at:=floor(extract(epoch from clock_timestamp())*1000)::bigint;end if;
 return new;
end;$$;
drop trigger if exists mortplash_room_finished on mortplash_private.rooms;
create trigger mortplash_room_finished before update of phase on mortplash_private.rooms for each row execute function mortplash_private.mark_room_finished();
-- Existing final screens receive the same one-hour grace period.
update mortplash_private.rooms set finished_at=floor(extract(epoch from clock_timestamp())*1000)::bigint where phase='finished' and finished_at is null;
create or replace function mortplash_private.cleanup_finished_rooms() returns void language sql security invoker set search_path='' as $$
 delete from mortplash_private.rooms where code in (select code from mortplash_private.rooms where phase='finished' and finished_at < floor(extract(epoch from clock_timestamp())*1000)::bigint-3600000 for update skip locked);
$$;
-- Hide finals immediately; preserve the bank independently of rooms.
do $patch$ declare definition text;begin
 definition:=pg_get_functiondef('mortplash_private.studio_api(jsonb,text)'::regprocedure);
 definition:=replace(definition,'where rm.host_user=host_name order by','where rm.host_user=host_name and rm.phase<>''finished'' order by');
 if position('perform mortplash_private.cleanup_finished_rooms();' in definition)=0 then
 definition:=replace(definition,'if action=''session'' then','if action=''session'' then perform mortplash_private.cleanup_finished_rooms();');
 end if;
 execute definition;
end;$patch$;
revoke all on function mortplash_private.mark_room_finished(),mortplash_private.cleanup_finished_rooms() from public,anon,authenticated;
grant execute on function mortplash_private.mark_room_finished(),mortplash_private.cleanup_finished_rooms() to service_role;
notify pgrst,'reload schema';
commit;
