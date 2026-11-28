begin;
-- The old 0..9 values remain valid. New combinations use 10..24585.
-- Same private column, no new tables, keys or privileges; other games are untouched.
alter table mortplash_private.players drop constraint players_avatar_id_check;
alter table mortplash_private.players add constraint players_avatar_id_check check(avatar_id between 0 and 24585);
do $patch$ declare d text;old text;begin
 d:=pg_get_functiondef('mortplash_private.classic_matchup_api(jsonb,text)'::regprocedure);old:=d;
 d:=replace(d,'not between 0 and 9 or','not between 0 and 24585 or');
 d:=replace(d,'Choose one of the ten avatars.','Choose a valid character.');
 if d=old then raise exception 'Character validator patch did not match';end if;
 execute d;
end;$patch$;
notify pgrst,'reload schema';commit;
