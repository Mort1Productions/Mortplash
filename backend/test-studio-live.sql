begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare hn text:='StudioRelease_'||replace(gen_random_uuid()::text,'-','');ht text:=encode(extensions.gen_random_bytes(32),'hex');c text;codes text[]:='{}';r jsonb;w jsonb;wid text;i integer;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into mortplash_private.web_hosts values(hn,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),hn,now_ms+600000);
 r:=public.mortplash_web_api('{"action":"session","flowVersion":4}',ht,'','studio-release');assert r->'data'->'capabilities'->>'studio'='1';assert r->'data'->>'maxActiveRooms'='3';
 for i in 1..3 loop
  r:=public.mortplash_web_api('{"action":"create","flowVersion":4,"botCount":4}',ht,'','studio-release');assert r->>'status'='200',r::text;codes:=array_append(codes,r->'data'->>'code');
 end loop;
 r:=public.mortplash_web_api('{"action":"create","flowVersion":4}',ht,'','studio-release');assert r->>'status'='409',r::text;
 r:=public.mortplash_web_api(jsonb_build_object('action','start','code',codes[1]),ht,'','studio-release');assert r->>'status'='200';
 r:=public.mortplash_web_api(jsonb_build_object('action','delete_room','code',codes[1]),ht,'','studio-release');assert r->>'status'='409';
 r:=public.mortplash_web_api(jsonb_build_object('action','finish','code',codes[1]),ht,'','studio-release');assert r->>'status'='200';
 r:=public.mortplash_web_api(jsonb_build_object('action','delete_room','code',codes[1]),ht,'','studio-release');assert r->>'status'='200';
 r:=public.mortplash_web_api(jsonb_build_object('action','delete_room','code',codes[2]),ht,'','studio-release');assert r->>'status'='200';
 update mortplash_private.rooms set created_at=0 where code=codes[3];
 r:=public.mortplash_web_api('{"action":"session","flowVersion":4}',ht,'','studio-release');assert r->'data'->>'activeRooms'='0';
 r:=public.mortplash_web_api(jsonb_build_object('action','delete_room','code',codes[3]),ht,'','studio-release');assert r->>'status'='200';
 r:=public.mortplash_web_api(jsonb_build_object('action','public_word_suggest','nickname','StudioGuest','category','noun','language','nb','content','rollback-'||hn),'','','studio-release');assert r->>'status'='200',r::text;
 r:=public.mortplash_web_api('{"action":"word_admin"}','','','studio-release');assert r->>'status'='403';
 r:=public.mortplash_web_api('{"action":"word_admin"}',ht,'','studio-release');select value into w from jsonb_array_elements(r->'data'->'words') where value->>'content'='rollback-'||hn;wid:=w->>'id';assert wid is not null;
 r:=public.mortplash_web_api(jsonb_build_object('action','word_moderate','ids',jsonb_build_array(wid),'status','accepted'),ht,'','studio-release');assert r->>'status'='200';
 assert exists(select 1 from mortplash_private.remix_words where id=wid::uuid and owner=hn and status='accepted');
 assert not has_function_privilege('anon','mortplash_private.studio_api(jsonb,text)','execute');
 assert not has_table_privilege('authenticated','mortplash_private.remix_words','select');
end;$test$;
rollback;
select 'PASS: three-game limit, safe finished/lobby/expired deletion, public suggestions without room or account, private host moderation and private grants. All fixtures rolled back.' as verification;
