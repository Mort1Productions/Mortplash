-- All fixtures are rolled back, including sessions, games, answers and votes.
begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare host_name text:='PartyRelease_'||replace(gen_random_uuid()::text,'-','');ht text:=encode(extensions.gen_random_bytes(32),'hex');
 code text;bot_code text;tokens text[]:='{}';response jsonb;s jsonb;own jsonb;task jsonb;mid uuid;screen text;mini text;
 k integer;rn integer;q integer;duels integer;total integer:=0;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into mortplash_private.web_hosts values(host_name,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),host_name,now_ms+600000);
 response:=public.mortplash_web_api('{"action":"create","rounds":3,"flowVersion":3}',ht,'','party-release');assert response->>'status'='200';code:=response->'data'->>'code';
 for k in 1..3 loop
  response:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',3,'code',code,'nickname','PartyHuman'||k),'','','party-release');assert response->>'status'='200';tokens:=array_append(tokens,response->'data'->>'token');
 end loop;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[1],'party-release');assert response->'data'->'stats'->>'autoBots'='1';
 response:=public.mortplash_web_api(jsonb_build_object('action','start','code',code),'',tokens[2],'party-release');assert response->>'status'='403';
 response:=public.mortplash_web_api(jsonb_build_object('action','join','code',code,'nickname','PartyHuman4'),'','','party-release');tokens:=array_append(tokens,response->'data'->>'token');
 response:=public.mortplash_web_api(jsonb_build_object('action','screen_link','code',code),ht,'','party-release');screen:=response->'data'->>'screenToken';
 response:=public.mortplash_web_api(jsonb_build_object('action','screen_start','code',code,'screenToken',screen),'','','party-release');assert response->>'status'='200';
 response:=public.mortplash_web_api(jsonb_build_object('action','finish','code',code,'screenToken',screen),'','','party-release');assert response->>'status'='401';
 for rn in 1..3 loop
  duels:=case when rn=3 then 2 else 4 end;
  response:=public.mortplash_web_api(jsonb_build_object('action','screen_state','code',code,'screenToken',screen),'','','party-release');s:=response->'data';
  assert s->'room'->>'phase'='write' and s->'room'->>'partyMode'='true';assert s->'room'->'questionText'='null'::jsonb;assert jsonb_array_length(s->'matchups')=0;
  for k in 1..4 loop
   response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[k],'party-release');own:=response->'data';
   assert jsonb_array_length(own->'me'->'tasks')=case when rn=3 then 1 else 2 end;
   for task in select value from jsonb_array_elements(own->'me'->'tasks') loop
    response:=public.mortplash_web_api(jsonb_build_object('action','answer','code',code,'expectedRound',rn,'matchupId',task->>'id','lines',case when rn=3 then '["Første svar","Andre svar","Tredje svar"]'::jsonb else '["Et kort svar"]'::jsonb end),'',tokens[k],'party-release');assert response->>'status'='200';
   end loop;
   if k=1 then
    mini:=own->'me'->>'minigame';
    response:=public.mortplash_web_api(jsonb_build_object('action','bonus','code',code,'expectedRound',rn,'minigame',mini,'points',99999),'',tokens[k],'party-release');assert response->'data'->>'points'='1';total:=total+1;
   end if;
  end loop;
  for q in 1..duels loop
   response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','party-release');s:=response->'data';mid:=(s->'matchup'->>'id')::uuid;
   assert s->'room'->>'phase'='vote';assert jsonb_array_length(s->'answers')=2;
   assert not exists(select 1 from jsonb_array_elements(s->'answers') a where a ? 'nickname' or a ? 'playerId' or a ? 'votes');
   assert jsonb_array_length(s->'answers'->0->'lines')=case when rn=3 then 3 else 1 end;
   for k in 1..4 loop
    response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[k],'party-release');own:=response->'data';
    if own->'room'->>'phase'='vote' and own->'matchup'->>'canVote'='true' then
     response:=public.mortplash_web_api(jsonb_build_object('action','vote','code',code,'expectedRound',rn,'matchupId',mid,'answerId',s->'answers'->0->>'id'),' ',tokens[k],'party-release');assert response->>'status'='200';
    end if;
   end loop;
   total:=total+case when rn=3 then 400 else 200 end;
   response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','party-release');s:=response->'data';assert s->'room'->>'resultKind'='question';
   assert (s->'room'->>'resultsRevealUntil')::bigint-(s->'room'->>'resultsStartedAt')::bigint=10000;
   assert (select sum((p->>'score')::integer) from jsonb_array_elements(s->'players') p)=total;
   update mortplash_private.rooms set deadline=0 where rooms.code=code;
   response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','party-release');
  end loop;
  assert response->'data'->'room'->>'resultKind'='round';
  update mortplash_private.rooms set deadline=0 where rooms.code=code;
  response:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','party-release');
 end loop;
 assert response->'data'->'room'->>'phase'='finished';
 response:=public.mortplash_web_api('{"action":"create","flowVersion":3,"botCount":4}',ht,'','party-release');bot_code:=response->'data'->>'code';
 response:=public.mortplash_web_api(jsonb_build_object('action','start','code',bot_code),ht,'','party-release');assert response->>'status'='200';
 update mortplash_private.rooms set deadline=now_ms+80000 where rooms.code=bot_code;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','code',bot_code),ht,'','party-release');assert response->'data'->'room'->>'phase'='vote';
 assert (select count(*) from mortplash_private.party_answers a where a.room_code=bot_code)=8;
 assert not has_function_privilege('anon','mortplash_private.party_api(jsonb,text)','execute');
 assert not has_table_privilege('authenticated','mortplash_private.party_answers','select');
end;$test$;
rollback;
select 'PASS: full three-round party game, private simultaneous prompts, triple finale, correct scores, bonuses, limited TV start, automatic transitions, bot answers and private grants; all fixtures rolled back.' as verification;
