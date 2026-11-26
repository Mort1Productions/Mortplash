begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare hn text:='LobbyThemeVerify_'||replace(gen_random_uuid()::text,'-',''); ht text:=encode(extensions.gen_random_bytes(32),'hex');c text;r jsonb;pt text;pid text;st text;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into mortplash_private.web_hosts values(hn,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),hn,now_ms+600000);
 r:=public.mortplash_web_api('{"action":"create","flowVersion":4,"botCount":3}',ht,'','lobby-theme-verify');assert r->>'status'='200',r::text;c:=r->'data'->>'code';
 r:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',4,'code',c,'nickname','ThemeGuest','avatarId',0),'','','lobby-theme-verify');assert r->>'status'='200',r::text;pt:=r->'data'->>'token';
 r:=public.mortplash_web_api(jsonb_build_object('action','set_theme','code',c,'theme','t20'),'',pt,'lobby-theme-verify');assert r->>'status'='403',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','set_theme','code',c,'theme','unknown'),ht,'','lobby-theme-verify');assert r->>'status'='400',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','set_theme','code',c,'theme','t20'),ht,'','lobby-theme-verify');assert r->>'status'='200',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','state','code',c),'',pt,'lobby-theme-verify');assert r->'data'->'room'->>'theme'='t20',r::text;assert jsonb_array_length(r->'data'->'players')=4;pid:=r->'data'->'me'->>'id';assert pid is not null;
 r:=public.mortplash_web_api(jsonb_build_object('action','screen_link','code',c),ht,'','lobby-theme-verify');assert r->>'status'='200',r::text;st:=r->'data'->>'screenToken';
 r:=public.mortplash_web_api(jsonb_build_object('action','screen_state','code',c,'screenToken',st),'','','lobby-theme-verify');assert r->'data'->'room'->>'theme'='t20',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','set_theme','code',c,'theme','none'),ht,'','lobby-theme-verify');assert r->>'status'='200',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','set_theme','code',c,'theme','t0'),ht,'','lobby-theme-verify');assert r->>'status'='200',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','start','code',c),ht,'','lobby-theme-verify');assert r->>'status'='200',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','set_theme','code',c,'theme','t20'),ht,'','lobby-theme-verify');assert r->>'status'='409',r::text;
 assert exists(select 1 from mortplash_private.party_matchups m join mortplash_private.themes t on t.id='t0' where m.room_code=c and t.prompts->'nb'?m.custom_prompt);
 assert not has_function_privilege('anon','mortplash_private.studio_api(jsonb,text)','execute');
end;$test$;
rollback;
select 'PASS: protected host-only theme changes, joined player retained, invalid theme rejected, default reset, TV sync, start uses selected questions and mid-game edits denied. All fixtures rolled back.' as verification;
