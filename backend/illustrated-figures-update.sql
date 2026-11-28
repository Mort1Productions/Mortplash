begin;
-- Eight illustrated head bases extend the same versioned encoding. Old IDs are unchanged.
alter table mortplash_private.players drop constraint players_avatar_id_check;
do $widen$ declare t text;begin
 select pg_get_triggerdef(oid) into strict t from pg_trigger where tgrelid='mortplash_private.players'::regclass and tgname='mortplash_player_avatar_changed';
 drop trigger mortplash_player_avatar_changed on mortplash_private.players;
 alter table mortplash_private.players alter column avatar_id type integer;
 execute t;
end;$widen$;
alter table mortplash_private.players add constraint players_avatar_id_check check(avatar_id between 0 and 32777);
do $patch$ declare d text;old text;begin
 d:=pg_get_functiondef('mortplash_private.classic_matchup_api(jsonb,text)'::regprocedure);old:=d;
 d:=replace(d,'not between 0 and 24585 or','not between 0 and 32777 or');
 if d=old then raise exception 'Illustrated character validator patch did not match';end if;execute d;
end;$patch$;
notify pgrst,'reload schema';commit;
