 if action='suggest_word' then
  if me.id is null then return mortplash_private.error_response(403,'Join as a player to suggest a word.');end if;
  body:=btrim(coalesce(_request->>'content',''));
  if char_length(body) not between 1 and 80 or coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') then return mortplash_private.error_response(400,'Choose a category, language and a word or phrase of up to 80 characters.');end if;
  if (select count(*) from mortplash_private.remix_words where submitter=me.id and created_at>now_ms-3600000)>=20 or (select count(*) from mortplash_private.remix_words where room_code=code and status='pending')>=200 then return mortplash_private.error_response(429,'The suggestion box is full for now.');end if;
  if exists(select 1 from mortplash_private.remix_words where owner=r.host_user and language=_request->>'language' and lower(content)=lower(body) and status<>'dismissed') then return mortplash_private.error_response(409,'That suggestion is already in the box.');end if;
  insert into mortplash_private.remix_words(owner,room_code,submitter,nickname,category,language,content) values(r.host_user,code,me.id,me.nickname,_request->>'category',_request->>'language',body);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action in ('word_admin','word_import','word_moderate','word_delete','remix_config') then
  if not is_host then return mortplash_private.error_response(403,'Only the host can edit the word bank.');end if;
  insert into mortplash_private.remix_settings(owner) values(r.host_user) on conflict do nothing;
  if action='word_admin' then
   return jsonb_build_object('status',200,'data',jsonb_build_object('config',(select config from mortplash_private.remix_settings where owner=r.host_user),'words',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'content',content,'category',category,'language',language,'nickname',nickname,'status',status) order by created_at desc),'[]') from mortplash_private.remix_words where owner=r.host_user and status<>'dismissed')));
  elsif action='word_import' then
   if coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') or char_length(coalesce(_request->>'content',''))>20000 then return mortplash_private.error_response(400,'Invalid word list.');end if;
   for body in select distinct btrim(v) from regexp_split_to_table(coalesce(_request->>'content',''),E'\n') v where char_length(btrim(v)) between 1 and 80 limit 200 loop
    if not exists(select 1 from mortplash_private.remix_words where owner=r.host_user and language=_request->>'language' and lower(content)=lower(body) and status='accepted') then insert into mortplash_private.remix_words(owner,nickname,category,language,content,status) values(r.host_user,r.host_user,_request->>'category',_request->>'language',body,'accepted');end if;
   end loop;
  elsif action='word_moderate' then
   ids:=_request->'ids';
   if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids)>200 or coalesce(_request->>'status','') not in ('accepted','dismissed') then return mortplash_private.error_response(400,'Invalid selection.');end if;
   body:=nullif(btrim(_request->>'content'),'');
   if body is not null and (jsonb_array_length(ids)<>1 or char_length(body)>80) then return mortplash_private.error_response(400,'Edit one suggestion at a time.');end if;
   update mortplash_private.remix_words set status=_request->>'status',content=coalesce(body,content) where owner=r.host_user and ids?id::text;
  elsif action='word_delete' then
   delete from mortplash_private.remix_words where owner=r.host_user and coalesce(_request->'ids','[]')?id::text;
  else
   cfg:=_request->'config';
   if jsonb_typeof(cfg) is distinct from 'object' or jsonb_typeof(cfg->'bots') is distinct from 'boolean' or jsonb_typeof(cfg->'questions') is distinct from 'boolean' or coalesce(cfg->>'frequency','') not in ('occasional','often') or jsonb_typeof(cfg->'specials') is distinct from 'array' then return mortplash_private.error_response(400,'Invalid settings.');end if;
   if exists(select 1 from jsonb_array_elements_text(cfg->'specials') v where v not in ('all','rewrite','partners','smuggle','comeback','reverse')) then return mortplash_private.error_response(400,'Invalid special round.');end if;
   update mortplash_private.remix_settings set config=config||jsonb_build_object('bots',cfg->'bots','questions',cfg->'questions','frequency',cfg->'frequency','specials',cfg->'specials') where owner=r.host_user;
  end if;
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='setup' then
  if me.id is null or r.phase<>'setup' or coalesce(_request->>'expectedRound','')<>r.round::text or (k='comeback' and me.id::text is distinct from r.remix_data->>'trailer') then return mortplash_private.error_response(409,'This setup is not available.');end if;
  body:=btrim(coalesce(_request->>'content',''));
  if char_length(body) not between 1 and 180 then return mortplash_private.error_response(400,'Write up to 180 characters.');end if;
  if coalesce(r.remix_data->'setups','{}')?me.id::text then return mortplash_private.error_response(409,'Already submitted.');end if;
  update mortplash_private.rooms set remix_data=jsonb_set(remix_data,array['setups',me.id::text],to_jsonb(body)) where rooms.code=code;
  perform mortplash_private.remix_advance(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='shortlist' then
  if me.id is null or r.phase<>'shortlist' or me.id::text is distinct from r.remix_data->>'trailer' or coalesce(_request->>'expectedRound','')<>r.round::text then return mortplash_private.error_response(409,'Only the comeback player picks the finalists.');end if;
  ids:=_request->'ids';
  if jsonb_typeof(ids) is distinct from 'array' then return mortplash_private.error_response(400,'Pick two different answers.');end if;
  if jsonb_array_length(ids)<>2 or ids->>0=ids->>1 or (select count(*) from mortplash_private.party_answers where matchup_id=mid and ids?id::text)<>2 then return mortplash_private.error_response(400,'Pick two different answers.');end if;
  update mortplash_private.party_matchups set context=context||jsonb_build_object('finalists',ids) where id=mid;
  perform mortplash_private.remix_open(code,1);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='mini_attempt' then
  if me.id is null or r.phase<>'mini' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'minigame','') is distinct from r.remix_data->>'mini' then return mortplash_private.error_response(409,'The minigame has ended.');end if;
  select * into sc from mortplash_private.remix_mini_scores where room_code=code and player_id=me.id for update;
  if coalesce(_request->>'step','')<>sc.step::text or now_ms-sc.last_at<700 then return mortplash_private.error_response(409,'Wait for the next attempt.');end if;
  if jsonb_typeof(_request->'elapsed') is distinct from 'number' or abs((_request->>'elapsed')::numeric-(now_ms-(r.remix_data->>'miniStart')::bigint))>600 then return mortplash_private.error_response(400,'Refresh your game clock.');end if;
  elapsed:=(_request->>'elapsed')::numeric::bigint;
  if elapsed<0 or now_ms<(r.remix_data->>'miniStart')::bigint then return mortplash_private.error_response(409,'Get ready! The race starts after the countdown.');end if;
  target:=25+((r.remix_data->>'miniSeed')::integer+sc.step*17)%51;
  if r.remix_data->>'mini'='cat' then quality:=case when coalesce(_request->>'zone','')=(((r.remix_data->>'miniSeed')::integer+sc.step*7)%3)::text then 0 else 100 end;
  elsif r.remix_data->>'mini'='milk' then
   if jsonb_typeof(_request->'hold') is distinct from 'number' or (_request->>'hold')::numeric not between 0 and least(4000,now_ms-greatest(sc.last_at,(r.remix_data->>'miniStart')::bigint)+600) then return mortplash_private.error_response(400,'Invalid pour.');end if;
   pos:=least(115,(_request->>'hold')::numeric/(14+((r.remix_data->>'miniSeed')::integer+sc.step)%9));quality:=abs(pos-target);
  else pos:=50+48*sin((elapsed+(r.remix_data->>'miniSeed')::integer*13)::numeric/(360+((r.remix_data->>'miniSeed')::integer+sc.step*31)%360));quality:=abs(pos-target);end if;
  award:=case when quality<=5 then 30 when quality<=12 then 20 when quality<=20 then 10 else 0 end;
  if award>0 and sc.streak>=3 then award:=least(30,award+10);end if;
  update mortplash_private.remix_mini_scores set points=least(300,points+award),step=step+1,streak=case when award>0 then streak+1 else 0 end,last_at=now_ms where room_code=code and player_id=me.id returning * into sc;
  if sc.points=300 then update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('miniWinner',me.id) where rooms.code=code;perform mortplash_private.remix_mini_end(code);end if;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
  return jsonb_build_object('status',200,'data',jsonb_build_object('points',sc.points,'step',sc.step,'streak',sc.streak,'award',award));
 end if;
