-- Apply after the 7.4.3 backend. Safe to reapply; no passwords or user data included.
do $migration$
declare d text; marker text;
begin
 select pg_get_functiondef('mortplash_private.studio_api(jsonb,text)'::regprocedure) into d;
 if position('-- mort1-private-host-guard' in d)=0 then
  marker:=' if action=''create'' and coalesce(_request->>''theme'',''none'')<>''none''';
  if position(marker in d)=0 then raise exception 'Mortplash studio insertion point missing'; end if;
  d:=replace(d,marker,$guard$
 -- mort1-private-host-guard
 if host_name is not null and host_name <> 'Mort1' then
  if action='create' and coalesce(_request->>'flowVersion','') <> '4' then
   return mortplash_private.error_response(403,'This account requires the current Quiz client.');
  end if;
  if action in ('create','set_game') and coalesce(_request->>'gameMode','classic') <> 'quiz' then
   return mortplash_private.error_response(403,'This account can only host Quiz.');
  end if;
  if action in ('create','set_theme') and coalesce(_request->>'theme','none') !~ '^(none|t([0-9]|1[0-8]|20))$' then
   return mortplash_private.error_response(403,'Private themes are reserved for Mort1.');
  end if;
  if action in ('word_admin','word_import','word_moderate','word_delete','remix_config','suggest_word','public_word_suggest') then
   return mortplash_private.error_response(403,'Private content is reserved for Mort1.');
  end if;
 end if;
$guard$||marker);
  marker:='''wordBank'',coalesce((select can_manage_words from mortplash_private.web_hosts where username=host_name),false)';
  if position(marker in d)=0 then raise exception 'Mortplash capability insertion point missing';end if;
  d:=replace(d,marker,'''wordBank'',coalesce(host_name=''Mort1'',false),''quizOnly'',coalesce(host_name<>''Mort1'',true),''privateThemes'',coalesce(host_name=''Mort1'',false)');
  execute d;
 elsif position('This account requires the current Quiz client.' in d)=0 then
  marker:='  if action in (''create'',''set_game'') and coalesce(_request->>''gameMode'',''classic'') <> ''quiz'' then';
  if position(marker in d)=0 then raise exception 'Mortplash guard missing';end if;
  d:=replace(d,marker,$flow$  if action='create' and coalesce(_request->>'flowVersion','') <> '4' then
   return mortplash_private.error_response(403,'This account requires the current Quiz client.');
  end if;
$flow$||marker);
  execute d;
 end if;
end
$migration$;
update mortplash_private.web_hosts set can_manage_words=false where username<>'Mort1' and can_manage_words;
do $verify$
begin
 if has_function_privilege('anon','public.mortplash_web_api(jsonb,text,text,text)','EXECUTE') or has_function_privilege('authenticated','public.mortplash_web_api(jsonb,text,text,text)','EXECUTE') or has_function_privilege('anon','public.mortplash_api(jsonb,text)','EXECUTE') or has_function_privilege('authenticated','public.mortplash_api(jsonb,text)','EXECUTE') then raise exception 'Mortplash gateway is not private';end if;
 if exists(select 1 from mortplash_private.rooms where host_user<>'Mort1' and game_mode<>'quiz' and phase<>'finished') then raise exception 'Existing restricted Classic room requires review';end if;
end
$verify$;
