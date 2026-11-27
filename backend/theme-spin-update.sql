begin;
alter table mortplash_private.rooms drop constraint if exists rooms_phase_check;
alter table mortplash_private.rooms add constraint rooms_phase_check check(phase in ('lobby','theme_roll','write','vote','results','finished','mini','mini_results','setup','shortlist'));
do $patch$ declare d text;begin
 d:=pg_get_functiondef('mortplash_private.remix_api(jsonb,text)'::regprocedure);
 if position('theme_roll' in d)=0 then
 d:=replace(d,'  perform mortplash_private.remix_begin(code,1);',$new$
  update mortplash_private.rooms set game_theme=(select id from mortplash_private.themes order by random() limit 1),phase='theme_roll',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+9000 where rooms.code=code;
$new$);execute d;end if;
 d:=pg_get_functiondef('mortplash_private.remix_advance(text)'::regprocedure);
 if position('theme_roll' in d)=0 then
 d:=replace(d,' if r.phase=''lobby'' then',$new$
 if r.phase='theme_roll' then
  if r.deadline<=now_ms then perform mortplash_private.remix_begin(_code,1);end if;
  return;
 end if;
 if r.phase='lobby' then$new$);execute d;end if;
end;$patch$;
notify pgrst,'reload schema';commit;
