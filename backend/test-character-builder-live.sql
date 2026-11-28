begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare hn text:='FigureVerify_'||replace(gen_random_uuid()::text,'-','');ht text:=encode(extensions.gen_random_bytes(32),'hex');c text;r jsonb;pt text;st text;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into mortplash_private.web_hosts values(hn,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),hn,now_ms+600000);
 r:=public.mortplash_web_api('{"action":"create","flowVersion":4,"botCount":4}',ht,'','figure-verify');assert r->>'status'='200',r::text;c:=r->'data'->>'code';
 r:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',4,'code',c,'nickname','FigureGuest','avatarId',32778),'','','figure-verify');assert r->>'status'='400',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',4,'code',c,'nickname','FigureGuest','avatarId',21392),'','','figure-verify');assert r->>'status'='200',r::text;pt:=r->'data'->>'token';
 r:=public.mortplash_web_api(jsonb_build_object('action','avatar','flowVersion',4,'code',c,'avatarId',32777),'',pt,'figure-verify');assert r->>'status'='200',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',4,'code',c),'',pt,'figure-verify');assert r->'data'->'me'->>'avatarId'='32777',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','screen_link','flowVersion',4,'code',c),ht,'','figure-verify');assert r->>'status'='200',r::text;st:=r->'data'->>'screenToken';
 r:=public.mortplash_web_api(jsonb_build_object('action','screen_state','flowVersion',4,'code',c,'screenToken',st),'','','figure-verify');assert exists(select 1 from jsonb_array_elements(r->'data'->'players') p where p->>'nickname'='FigureGuest' and p->>'avatarId'='32777'),r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','avatar','flowVersion',4,'code',c,'avatarId',9),'',pt,'figure-verify');assert r->>'status'='200',r::text;
 assert not has_function_privilege('anon','mortplash_private.classic_matchup_api(jsonb,text)','execute');
end;$test$;
rollback;
select 'PASS: character join/edit, valid maximum, invalid rejection, TV sync, legacy avatar and private permissions; fixtures rolled back.' as verification;
