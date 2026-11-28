-- Reserve the full start cue before any writing task or writing timer exists.
-- Only the Mortplash start transition is changed; existing rooms are untouched.
begin;
do $patch$ declare d text; old text; replacement text;begin
 d:=pg_get_functiondef('mortplash_private.remix_api(jsonb,text)'::regprocedure);
 old:='phase=''theme_roll'',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+9000';
 replacement:='phase=''theme_roll'',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+18000';
 if position(replacement in d)=0 then
  if position(old in d)=0 then raise exception 'Expected Mortplash start transition not found';end if;
  d:=replace(d,old,replacement);execute d;
 end if;
end;$patch$;
notify pgrst,'reload schema';
commit;
