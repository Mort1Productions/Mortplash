-- Mortplash studio polish: global suggestions and safe room administration.
begin;
do $backup$ begin
 if to_regprocedure('mortplash_private.pre_studio_route(jsonb,text)') is null then
  execute replace(pg_get_functiondef('public.mortplash_api(jsonb,text)'::regprocedure),'public.mortplash_api(', 'mortplash_private.pre_studio_route(');
 end if;
end;$backup$;
create or replace function mortplash_private.studio_api(_request jsonb,_gateway_key text)
returns jsonb language plpgsql security invoker set search_path='' as $$
#variable_conflict use_variable
declare action text:=_request->>'action';host_name text:=nullif(_request->>'host','');code text:=upper(coalesce(_request->>'code',''));
 now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;r mortplash_private.rooms%rowtype;response jsonb;body text;ids jsonb;cfg jsonb;n integer;rows jsonb;
begin
 if _gateway_key is null or length(_gateway_key)<>64 or not exists(select 1 from mortplash_private.settings where key='gateway_sha256' and value=encode(extensions.digest(_gateway_key,'sha256'),'hex')) then return mortplash_private.error_response(401,'Unauthorized request.');end if;
 if action='public_word_suggest' then
  body:=btrim(coalesce(_request->>'content',''));
  if char_length(body) not between 1 and 80 or coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') or char_length(btrim(coalesce(_request->>'nickname',''))) not between 2 and 18 then return mortplash_private.error_response(400,'Choose a nickname, category, language and a suggestion of up to 80 characters.');end if;
  if (select count(*) from mortplash_private.remix_words where owner='__public__' and status='pending')>=500 then return mortplash_private.error_response(429,'The suggestion box is full for now.');end if;
  if exists(select 1 from mortplash_private.remix_words where owner='__public__' and status='pending' and language=_request->>'language' and lower(content)=lower(body)) then return mortplash_private.error_response(409,'That suggestion is already in the box.');end if;
  insert into mortplash_private.remix_words(owner,nickname,category,language,content) values('__public__',btrim(_request->>'nickname'),_request->>'category',_request->>'language',body);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='session' then
  response:=mortplash_private.pre_studio_route(_request,_gateway_key);
  if response->>'status'='200' then
   select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]') into rows from (select rm.code,rm.phase,rm.round,rm.max_rounds,rm.created_at,rm.created_at<=now_ms-86400000 as expired from mortplash_private.rooms rm where rm.host_user=host_name order by rm.created_at desc limit 100) x;
   select count(*) into n from mortplash_private.rooms where host_user=host_name and phase<>'finished' and created_at>now_ms-86400000;
   response:=jsonb_set(response,'{data}',response->'data'||jsonb_build_object('rooms',rows,'activeRooms',n,'maxActiveRooms',3,'capabilities',coalesce(response->'data'->'capabilities','{}')||jsonb_build_object('studio',1)));
  end if;return response;
 end if;
 if action='create' then
  if host_name is null then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  -- Serialize per host so concurrent creation requests cannot exceed the cap.
  perform pg_advisory_xact_lock(hashtextextended('mortplash:rooms:'||host_name,0));
  select count(*) into n from mortplash_private.rooms where host_user=host_name and phase<>'finished' and created_at>now_ms-86400000;
  if n>=3 then return mortplash_private.error_response(409,'You can have at most three active games. Finish or delete a game first.');end if;
 end if;
 if action='delete_room' then
  if host_name is null then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  perform pg_advisory_xact_lock(hashtextextended('mortplash:rooms:'||host_name,0));
  select * into r from mortplash_private.rooms where rooms.code=code for update;
  if not found then return mortplash_private.error_response(404,'Room not found. Check the code and try again.');end if;
  if r.host_user<>host_name then return mortplash_private.error_response(403,'Only the owner can delete this game.');end if;
  if r.phase not in ('lobby','finished') and r.created_at>now_ms-86400000 then return mortplash_private.error_response(409,'Finish the game before deleting it.');end if;
  -- Keep the approved bank and suggestion attribution when old rooms disappear.
  delete from mortplash_private.rooms where rooms.code=code;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action in ('word_admin','word_import','word_moderate','word_delete','remix_config') then
  if host_name is null then return mortplash_private.error_response(403,'Only the host can edit the word bank.');end if;
  if code<>'' and not exists(select 1 from mortplash_private.rooms where rooms.code=code and host_user=host_name) then return mortplash_private.error_response(403,'Only the host can edit the word bank.');end if;
  insert into mortplash_private.remix_settings(owner) values(host_name) on conflict do nothing;
  if action='word_admin' then
   return jsonb_build_object('status',200,'data',jsonb_build_object('config',(select config from mortplash_private.remix_settings where owner=host_name),'words',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'content',content,'category',category,'language',language,'nickname',nickname,'status',status) order by created_at desc),'[]') from mortplash_private.remix_words where (owner=host_name and status<>'dismissed') or (owner='__public__' and status='pending'))));
  elsif action='word_import' then
   if coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') or char_length(coalesce(_request->>'content',''))>20000 then return mortplash_private.error_response(400,'Invalid word list.');end if;
   for body in select distinct btrim(v) from regexp_split_to_table(coalesce(_request->>'content',''),E'\n') v where char_length(btrim(v)) between 1 and 80 limit 200 loop
    if not exists(select 1 from mortplash_private.remix_words where owner=host_name and language=_request->>'language' and lower(content)=lower(body) and status='accepted') then insert into mortplash_private.remix_words(owner,nickname,category,language,content,status) values(host_name,host_name,_request->>'category',_request->>'language',body,'accepted');end if;
   end loop;
  elsif action='word_moderate' then
   ids:=_request->'ids';
   if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids)>200 or coalesce(_request->>'status','') not in ('accepted','dismissed') then return mortplash_private.error_response(400,'Invalid selection.');end if;
   body:=nullif(btrim(_request->>'content'),'');
   if body is not null and (jsonb_array_length(ids)<>1 or char_length(body)>80) then return mortplash_private.error_response(400,'Edit one suggestion at a time.');end if;
   update mortplash_private.remix_words set status=_request->>'status',content=coalesce(body,content),owner=case when _request->>'status'='accepted' then host_name else owner end where (owner=host_name or (owner='__public__' and status='pending')) and ids?id::text;
  elsif action='word_delete' then
   delete from mortplash_private.remix_words where owner=host_name and coalesce(_request->'ids','[]')?id::text;
  else
   cfg:=_request->'config';
   if jsonb_typeof(cfg) is distinct from 'object' or jsonb_typeof(cfg->'bots') is distinct from 'boolean' or jsonb_typeof(cfg->'questions') is distinct from 'boolean' or coalesce(cfg->>'frequency','') not in ('occasional','often') or jsonb_typeof(cfg->'specials') is distinct from 'array' then return mortplash_private.error_response(400,'Invalid settings.');end if;
   if exists(select 1 from jsonb_array_elements_text(cfg->'specials') v where v not in ('all','rewrite','partners','smuggle','comeback','reverse')) then return mortplash_private.error_response(400,'Invalid special round.');end if;
   update mortplash_private.remix_settings set config=config||jsonb_build_object('bots',cfg->'bots','questions',cfg->'questions','frequency',cfg->'frequency','specials',cfg->'specials') where owner=host_name;
  end if;
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 return mortplash_private.pre_studio_route(_request,_gateway_key);
end;$$;
create or replace function public.mortplash_api(_request jsonb,_gateway_key text) returns jsonb language sql security invoker set search_path='' as $$
 select mortplash_private.studio_api(_request,_gateway_key);
$$;
-- Public submission throttling uses the trusted address supplied by the edge gateway.
do $gateway$ declare definition text;begin
 definition:=pg_get_functiondef('public.mortplash_web_api(jsonb,text,text,text)'::regprocedure);
 if position('studio-public-word-rate' in definition)=0 then
  definition:=replace(definition,'  if action=''logout'' then', E'  -- studio-public-word-rate\n  if action=''public_word_suggest'' then\n    if not mortplash_private.web_login_limit(''words:''||encode(extensions.digest(left(coalesce(_client_ip,''unknown''),256),''sha256''),''hex''),120) then return mortplash_private.error_response(429,''Too many suggestions. Try again in ten minutes.'');end if;\n  end if;\n  if action=''logout'' then');
  execute definition;
 end if;
end;$gateway$;
revoke all on all functions in schema mortplash_private from public,anon,authenticated;
grant execute on all functions in schema mortplash_private to service_role;
revoke all on function public.mortplash_api(jsonb,text) from public,anon,authenticated;
grant execute on function public.mortplash_api(jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
