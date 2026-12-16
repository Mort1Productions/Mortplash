-- Protected API verification. Every fixture and setting is rolled back.
begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare host_name text:='RemixRelease_'||replace(gen_random_uuid()::text,'-','');ht text:=encode(extensions.gen_random_bytes(32),'hex');
 code text;tokens text[]:='{}';player_ids uuid[]:='{}';response jsonb;s jsonb;own jsonb;task jsonb;a jsonb;mid uuid;screen text;kind text;ids jsonb;
 k integer;q integer;step integer;zone integer;elapsed bigint;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into mortplash_private.web_hosts values(host_name,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),host_name,now_ms+600000);
 response:=public.mortplash_web_api('{"action":"create","rounds":3,"flowVersion":4}',ht,'','remix-release');assert response->>'status'='200',response::text;code:=response->'data'->>'code';
 for k in 1..4 loop
  response:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',4,'code',code,'nickname','RemixHuman'||k||case when k=1 then ' 🍆🍆' else '' end),'','','remix-release');assert response->>'status'='200',response::text;assert response->'data'->>'nickname'='RemixHuman'||k;tokens:=array_append(tokens,response->'data'->>'token');
  response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',4,'code',code),'',tokens[k],'remix-release');player_ids:=array_append(player_ids,(response->'data'->'me'->>'id')::uuid);
  assert (select (p->>'isPremium')::boolean from jsonb_array_elements(response->'data'->'players') p where p->>'id'=player_ids[k]::text)=(k=1);
 end loop;
 response:=public.mortplash_web_api(jsonb_build_object('action','suggest_word','code',code,'content','ostekomet','category','noun','language','nb'),'',tokens[1],'remix-release');assert response->>'status'='200',response::text;
 response:=public.mortplash_web_api(jsonb_build_object('action','word_admin','code',code),'',tokens[1],'remix-release');assert response->>'status'='403';
 response:=public.mortplash_web_api(jsonb_build_object('action','word_admin','code',code),ht,'','remix-release');ids:=jsonb_build_array(response->'data'->'words'->0->>'id');
 response:=public.mortplash_web_api(jsonb_build_object('action','word_moderate','code',code,'ids',ids,'status','accepted'),ht,'','remix-release');assert response->>'status'='200';
 response:=public.mortplash_web_api(jsonb_build_object('action','screen_link','code',code),ht,'','remix-release');screen:=response->'data'->>'screenToken';
 response:=public.mortplash_web_api(jsonb_build_object('action','screen_start','code',code,'screenToken',screen),'','','remix-release');assert response->>'status'='200',response::text;
 foreach kind in array array['all','rewrite','partners','smuggle','comeback','reverse'] loop
  delete from mortplash_private.party_matchups where room_code=code and round=2;
  update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('special',kind,'specialRound',2) where rooms.code=code;
  perform mortplash_private.remix_begin(code,2);
  for k in 1..4 loop
   response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[k],'remix-release');own:=response->'data';
   if own->'me'->>'canSetup'='true' then response:=public.mortplash_web_api(jsonb_build_object('action','setup','code',code,'expectedRound',2,'content','Det verste ved å være en ost'),'',tokens[k],'remix-release');assert response->>'status'='200',response::text;end if;
  end loop;
  for k in 1..4 loop
   response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[k],'remix-release');own:=response->'data';assert own->'room'->>'roundKind'=kind;
   for task in select value from jsonb_array_elements(own->'me'->'tasks') loop
    response:=public.mortplash_web_api(jsonb_build_object('action','answer','code',code,'expectedRound',2,'matchupId',task->>'id','lines',jsonb_build_array(coalesce(task->>'secret','')||'! Et kort svar')),'',tokens[k],'remix-release');assert response->>'status'='200',response::text;
   end loop;
  end loop;
  response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','remix-release');s:=response->'data';
  if s->'room'->>'phase'='shortlist' then
   for k in 1..4 loop
    response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[k],'remix-release');own:=response->'data';
    if own->'me'->>'canShortlist'='true' then response:=public.mortplash_web_api(jsonb_build_object('action','shortlist','code',code,'expectedRound',2,'ids',jsonb_build_array(s->'answers'->0->>'id',s->'answers'->1->>'id')),'',tokens[k],'remix-release');assert response->>'status'='200',response::text;end if;
   end loop;
  end if;
  q:=0;
  loop
   q:=q+1;assert q<30,'Round stalled';
   response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','remix-release');s:=response->'data';
   exit when s->'room'->>'resultKind'='round';
   if s->'room'->>'phase'='vote' then
    assert not exists(select 1 from jsonb_array_elements(s->'answers') x where x?'nickname' or x?'secret');
    for k in 1..4 loop
     for step in 1..2 loop
      response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[k],'remix-release');own:=response->'data';
      if own->'room'->>'phase'='vote' and own->'matchup'->>'canVote'='true' and own->'me'->>'vote' is null then
       select value into a from jsonb_array_elements(own->'answers') where value->>'isOwn'='false' and not(coalesce(own->'me'->'chosenAnswers','[]')?(value->>'id')) limit 1;
       if a is not null then response:=public.mortplash_web_api(jsonb_build_object('action','vote','code',code,'expectedRound',2,'matchupId',own->'matchup'->>'id','answerId',a->>'id'),'',tokens[k],'remix-release');assert response->>'status'='200',response::text;end if;
      end if;
     end loop;
    end loop;
   else
    assert s->'room'->>'phase'='results',s::text;
    assert (s->'room'->>'resultsRevealUntil')::bigint-(s->'room'->>'resultsStartedAt')::bigint=10000;
    update mortplash_private.rooms set deadline=0 where rooms.code=code;
   end if;
  end loop;
  assert (select max((p->>'score')::integer) from jsonb_array_elements(s->'players') p)>0;
 end loop;
 perform mortplash_private.remix_mini_begin(code);
 update mortplash_private.rooms set round=1,remix_data=remix_data||jsonb_build_object('mini','cat','miniStart',floor(extract(epoch from clock_timestamp())*1000)::bigint-3000) where rooms.code=code;
 for step in 0..9 loop
  update mortplash_private.remix_mini_scores set last_at=0 where room_code=code;
  select ((remix_data->>'miniSeed')::integer+step*7)%3,floor(extract(epoch from clock_timestamp())*1000)::bigint-(remix_data->>'miniStart')::bigint into zone,elapsed from mortplash_private.rooms where rooms.code=code;
  response:=public.mortplash_web_api(jsonb_build_object('action','mini_attempt','code',code,'expectedRound',1,'minigame','cat','step',step,'elapsed',elapsed,'zone',zone,'points',999999),'',tokens[1],'remix-release');assert response->>'status'='200',response::text;assert (response->'data'->>'points')::integer=(step+1)*30;
 end loop;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[1],'remix-release');s:=response->'data';assert s->'room'->>'phase'='mini_results';assert s->'mini'->>'winner'=player_ids[1]::text;
 assert (select (p->>'resultGain')::integer from jsonb_array_elements(s->'players') p where p->>'id'=player_ids[1]::text)=315;
 assert (select points from mortplash_private.remix_mini_scores where room_code=code and player_id=player_ids[1])=300;
 assert mortplash_private.premium_award(100,true)=105 and mortplash_private.premium_award(50,true)=53 and mortplash_private.premium_award(200,true)=210 and mortplash_private.premium_award(300,false)=300;
 assert (s->'room'->>'deadline')::bigint-(s->'room'->>'resultsStartedAt')::bigint=10000;
 assert mortplash_private.remix_contains('MORT!','mort');assert not mortplash_private.remix_contains('Voldemort','mort');
 assert not has_function_privilege('anon','mortplash_private.remix_api(jsonb,text)','execute');
 assert not has_table_privilege('authenticated','mortplash_private.remix_words','select');
end;$test$;
rollback;
select 'PASS: premium join, clean nickname, ordinary players unchanged, v4 special rounds, raw 300-point minigame limit and premium 315-point reward. Fixtures rolled back.' as verification;
