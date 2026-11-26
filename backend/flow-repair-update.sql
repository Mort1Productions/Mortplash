begin;
do $patch$ declare d text;begin
 d:=pg_get_functiondef('mortplash_private.remix_advance(text)'::regprocedure);
 d:=replace(d,$old$if k='comeback' and n>2 then update mortplash_private.rooms set phase='shortlist',active_matchup=1,deadline=now_ms+20000 where code=_code;
   else perform mortplash_private.remix_open(_code,1);end if;$old$,$new$perform mortplash_private.remix_open(_code,1);$new$);
 execute d;
 d:=pg_get_functiondef('mortplash_private.remix_begin(text,integer)'::regprocedure);
 d:=replace(d,'::bigint+30000 where code=_code','::bigint+15000 where code=_code');execute d;
end;$patch$;
notify pgrst,'reload schema';commit;
