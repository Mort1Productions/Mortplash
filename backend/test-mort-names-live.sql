begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
declare h text:='MortRelease_'||replace(gen_random_uuid()::text,'-','');ht text:=encode(extensions.gen_random_bytes(32),'hex');code text;r jsonb;s jsonb;token text;
begin
 insert into mortplash_private.web_hosts values(h,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),h,floor(extract(epoch from clock_timestamp())*1000)::bigint+600000);
 r:=public.mortplash_web_api('{"action":"create","flowVersion":3,"botCount":4}',ht,'','mort-release');assert r->>'status'='200';code:=r->'data'->>'code';
 r:=public.mortplash_web_api(jsonb_build_object('action','join','code',code,'nickname','Habibi'),'','','mort-release');assert r->>'status'='200';token:=r->'data'->>'token';
 r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','mort-release');s:=r->'data';assert s->'stats'->>'bots'='5';
 assert not exists(select 1 from jsonb_array_elements(s->'players') p where p->>'isBot'='true' and p->>'nickname'!~*'mort');
 assert exists(select 1 from jsonb_array_elements(s->'players') p where p->>'isBot'='false' and p->>'nickname'='Habibi');
 assert (select count(distinct lower(p->>'nickname')) from jsonb_array_elements(s->'players') p)=6;
 r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',token,'mort-release');assert r->'data'->'me'->>'nickname'='Habibi';
 assert not has_function_privilege('anon','mortplash_private.flow_bot_name(text)','execute');
end;$test$;
rollback;
select 'PASS: manual and automatic Mort bots, unique names, human names and tokens preserved, protected functions; fixtures rolled back.' as verification;
