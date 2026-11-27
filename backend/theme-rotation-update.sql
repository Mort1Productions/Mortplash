begin;
create or replace function mortplash_private.draw_theme(_owner text) returns text language plpgsql security invoker set search_path='' as $$
declare cfg jsonb;played jsonb;chosen text;last_theme text;recent jsonb;
begin
 insert into mortplash_private.remix_settings(owner) values(_owner) on conflict do nothing;
 select config into cfg from mortplash_private.remix_settings where owner=_owner for update;
 played:=coalesce(cfg->'playedThemes','[]');last_theme:=cfg->>'lastTheme';recent:=coalesce(cfg->'recentThemes','[]');
 select id into chosen from mortplash_private.themes where not played?id and not recent?id order by random() limit 1;
 if chosen is null then
  played:='[]';select id into chosen from mortplash_private.themes where id is distinct from last_theme and not recent?id order by random() limit 1;
 end if;
 update mortplash_private.remix_settings set config=config||jsonb_build_object('playedThemes',played||to_jsonb(chosen),'lastTheme',chosen,'recentThemes',(select jsonb_agg(value order by ord) from jsonb_array_elements(recent||to_jsonb(chosen)) with ordinality as x(value,ord) where ord>greatest(0,jsonb_array_length(recent)+1-10))) where owner=_owner;
 return chosen;
end;$$;
revoke all on function mortplash_private.draw_theme(text) from public,anon,authenticated;
grant execute on function mortplash_private.draw_theme(text) to service_role;
do $patch$ declare d text;begin
 d:=pg_get_functiondef('mortplash_private.remix_api(jsonb,text)'::regprocedure);
 d:=replace(d,'(select id from mortplash_private.themes order by random() limit 1)','mortplash_private.draw_theme(r.host_user)');execute d;
end;$patch$;
notify pgrst,'reload schema';commit;
