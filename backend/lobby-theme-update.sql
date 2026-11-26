-- Host-owned lobby theme changes, serialized with room start.
begin;
do $patch$
declare d text; marker text:=' if action=''public_word_suggest'' then';
begin
 d:=pg_get_functiondef('mortplash_private.studio_api(jsonb,text)'::regprocedure);
 if position('action=''set_theme''' in d)=0 then
  if position(marker in d)=0 then raise exception 'Missing studio route insertion point';end if;
  d:=replace(d,marker,$branch$
 if action='set_theme' then
  if host_name is null then return mortplash_private.error_response(403,'Only the host can change the theme.');end if;
  select * into r from mortplash_private.rooms where rooms.code=code for update;
  if not found or r.host_user<>host_name then return mortplash_private.error_response(403,'Only the host can change the theme.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'The theme can only be changed in the lobby.');end if;
  if _request->>'theme' is null or (_request->>'theme'<>'none' and not exists(select 1 from mortplash_private.themes where id=_request->>'theme')) then return mortplash_private.error_response(400,'Invalid theme.');end if;
  update mortplash_private.rooms set game_theme=_request->>'theme' where rooms.code=code;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
$branch$||marker);
  execute d;
 end if;
end;$patch$;
notify pgrst,'reload schema';
commit;
