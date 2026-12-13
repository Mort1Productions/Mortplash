-- Preserve localized Quiz text through the existing Edge gateway, which replaces room.prompt.
do $patch$ declare d text;begin
 d:=pg_get_functiondef('mortplash_private.quiz_state(text,text,text,boolean)'::regprocedure);
 if strpos(d,'''questionText''')=0 then
  d:=replace(d,'''prompt'',case when r.phase in (''write'',''results'') then q.content->>''question'' else null end,','''prompt'',case when r.phase in (''write'',''results'') then q.content->>''question'' else null end,''questionText'',case when r.phase in (''write'',''results'') then q.content->>''question'' else null end,');
  if strpos(d,'''questionText''')=0 then raise exception 'Missing quiz prompt patch point';end if;
  execute d;
 end if;
 d:=pg_get_functiondef('mortplash_private.classic_matchup_api(jsonb,text)'::regprocedure);
 if strpos(d,'coalesce(_request->>''questionLanguage'',''nb'')')>0 then
  d:=replace(d,'coalesce(_request->>''questionLanguage'',''nb'')','coalesce(_request->>''questionLanguage'',''en'')');execute d;
 end if;
end;$patch$;
alter table mortplash_private.rooms alter column question_language set default 'en';
