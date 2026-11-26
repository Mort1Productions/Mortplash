-- Runs against an isolated fixture or the authorized production backend.
-- Every test row is rolled back.
begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare
  host_name text:='BotQA_'||replace(gen_random_uuid()::text,'-','');
  ht text:=encode(extensions.gen_random_bytes(32),'hex');
  pt text; code text; english_code text; human_id uuid; mid uuid;
  r jsonb; s jsonb; bad jsonb; body text; k integer; now_ms bigint;
begin
  now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
  insert into mortplash_private.web_hosts values(host_name,'rollback-only');
  insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),host_name,now_ms+600000);
  assert not has_function_privilege('anon','mortplash_private.tick_bots(text)','execute'),'Bot scheduler is private';
  assert not has_function_privilege('anon','mortplash_private.configure_bots(text,integer)','execute'),'Bot control is private';
  for bad in select value from jsonb_array_elements('[null,-1,13,1.5,"3",{}]'::jsonb) loop
    r:=public.mortplash_web_api(jsonb_build_object('action','create','botCount',bad),ht,'','bot-qa');
    assert r->>'status'='400','Invalid initial bot count';
  end loop;
  r:=public.mortplash_web_api('{"action":"create","rounds":3,"botCount":3}'::jsonb,ht,'','bot-qa');
  assert r->>'status'='200','Create bots';code:=r->'data'->>'code';
  r:=public.mortplash_web_api(jsonb_build_object('action','join','code',code,'nickname','HumanPlayer','avatarId',4),'','','bot-qa');
  assert r->>'status'='200','Join with a human';pt:=r->'data'->>'token';
  r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',pt,'bot-qa');s:=r->'data';human_id:=(s->'me'->>'id')::uuid;
  assert s->'room'->>'questionLanguage'='nb','New rooms default to Norwegian';
  assert s->'stats'->>'players'='4' and s->'stats'->>'bots'='3' and s->'stats'->>'humans'='1','Bot and human counts';
  assert (select count(*) from jsonb_array_elements(s->'players') p where p->>'isBot'='true')=3,'Bots are identified in lobby';
  r:=public.mortplash_web_api(jsonb_build_object('action','bots','code',code,'count',0),'',pt,'bot-qa');assert r->>'status'='401','Only the host may change bots';
  r:=public.mortplash_web_api(jsonb_build_object('action','bots','code',code,'count',2),ht,'','bot-qa');assert r->>'status'='200','Remove a bot';
  assert exists(select 1 from mortplash_private.players p where p.id=human_id and not p.is_bot),'A human is never removed';
  for bad in select value from jsonb_array_elements('[null,-1,13,1.5,"3",{}]'::jsonb) loop
    r:=public.mortplash_web_api(jsonb_build_object('action','bots','code',code,'count',bad),ht,'','bot-qa');assert r->>'status'='400','Invalid lobby bot count';
  end loop;
  r:=public.mortplash_web_api(jsonb_build_object('action','bots','code',code,'count',12),ht,'','bot-qa');assert r->>'status'='409','Capacity includes humans';
  r:=public.mortplash_web_api(jsonb_build_object('action','bots','code',code,'count',3),ht,'','bot-qa');assert r->>'status'='200','Add a bot';
  r:=public.mortplash_web_api(jsonb_build_object('action','start','code',code,'expectedRound',0),ht,'','bot-qa');assert r->>'status'='200','Start solo plus bots';
  r:=public.mortplash_web_api(jsonb_build_object('action','bots','code',code,'count',0),ht,'','bot-qa');assert r->>'status'='409','Bots locked during game';
  r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',pt,'bot-qa');
  assert r->'data'->'stats'->>'answers'='0','Bots wait briefly before answering';
  update mortplash_private.rooms set deadline=now_ms+80000 where rooms.code=code;
  r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',pt,'bot-qa');s:=r->'data';
  assert s->'room'->>'phase'='write' and s->'stats'->>'answers'='3','Bots answer automatically while waiting for human';
  assert jsonb_array_length(s->'answers')=0,'Bot authors are hidden during writing';
  assert not exists(select 1 from mortplash_private.answers a where a.room_code=code and char_length(a.body)>70),'Short Norwegian bot answers';
  r:=public.mortplash_web_api(jsonb_build_object('action','answer','code',code,'expectedRound',1,'matchupId',s->'me'->>'matchupId','answer','Vafler fra månen'),'',pt,'bot-qa');assert r->>'status'='200','Human answers normally';
  for k in 1..2 loop
    select m.id into mid from mortplash_private.matchups m join mortplash_private.rooms rm on rm.code=m.room_code and rm.round=m.round and rm.active_matchup=m.position where m.room_code=code;
    update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+35000 where rooms.code=code;
    r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',pt,'bot-qa');s:=r->'data';
    assert not exists(select 1 from mortplash_private.votes v join mortplash_private.matchup_players mp on mp.matchup_id=v.matchup_id and mp.player_id=v.voter_id where v.room_code=code),'No bot votes in its own matchup';
    if s->'room'->>'phase'='vote' and s->'matchup'->>'id'=mid::text then
      assert s->'matchup'->>'canVote'='true','Only human vote remains';
      assert not exists(select 1 from jsonb_array_elements(s->'answers') a where a ? 'isBot' or a ? 'nickname' or a ? 'avatarId'),'Bot answers stay anonymous during voting';
      r:=public.mortplash_web_api(jsonb_build_object('action','vote','code',code,'expectedRound',1,'matchupId',mid,'answerId',s->'answers'->0->>'id'),'',pt,'bot-qa');assert r->>'status'='200','Human outside a matchup may vote';
    end if;
  end loop;
  r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',pt,'bot-qa');s:=r->'data';
  assert s->'room'->>'phase'='results','Mixed game reaches results';
  assert (select sum((p->>'score')::integer) from jsonb_array_elements(s->'players') p)=400,'Bot votes count normally';
  assert (select count(*) from jsonb_array_elements(s->'answers') a where a->>'isBot'='true')=3,'Reveal bot authors only with results';
  assert (select count(*) from mortplash_private.answers a where a.room_code=code)=4,'No duplicate bot answers';
  assert (select count(*) from mortplash_private.votes v where v.room_code=code)=4,'No duplicate bot votes';
  r:=public.mortplash_web_api('{"action":"create","rounds":3,"questionLanguage":"en","botCount":12}'::jsonb,ht,'','bot-qa');assert r->>'status'='200','All-bot game supported';english_code:=r->'data'->>'code';
  r:=public.mortplash_web_api(jsonb_build_object('action','join','code',english_code,'nickname','NoRoom'),'','','bot-qa');assert r->>'status'='409','Full room rejects another player';
  r:=public.mortplash_web_api(jsonb_build_object('action','bots','code',english_code,'count',5),ht,'','bot-qa');assert r->>'status'='200','Reduce bot count';
  r:=public.mortplash_web_api(jsonb_build_object('action','start','code',english_code,'expectedRound',0),ht,'','bot-qa');assert r->>'status'='200','Start English bots';
  update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+80000 where rooms.code=english_code;
  r:=public.mortplash_web_api(jsonb_build_object('action','state','code',english_code),ht,'','bot-qa');assert r->'data'->'room'->>'phase'='vote','All bots answer';
  assert not exists(select 1 from mortplash_private.answers a where a.room_code=english_code and char_length(a.body)>70),'Short English bot answers';
  for k in 1..2 loop
    update mortplash_private.rooms set deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+35000 where rooms.code=english_code;
    r:=public.mortplash_web_api(jsonb_build_object('action','state','code',english_code),ht,'','bot-qa');
  end loop;
  assert r->'data'->'room'->>'phase'='results','All bots vote and reach results';
  for k in 1..30 loop
    body:=mortplash_private.bot_answer(case when k%2=0 then 'nb' else 'en' end);assert char_length(body) between 1 and 70,'Short bot answer length';
  end loop;
end;
$test$;
do $phrases$
declare
  words text[]:=array['renzo','sploshy','opel corsa','barten til Ole','Mortens venstre hånd','I can haz cheezburger?','Polish Fudge Pilots','Chubba','Chubb','humlepung','Susanne-style','sploshmallows','short shorts','verneforhud','rød melk','brohammad','brodo baggins','brozart','brohannes døperen','haribo sploshybears','pregante?','fillefrans'];
  seen text[]:='{}'; word text; body text; k integer; hits integer:=0; multi integer:=0;
  saw_nb boolean:=false; saw_en boolean:=false; matched boolean;
begin
  for k in 1..2000 loop
    body:=mortplash_private.bot_answer(case when k%2=0 then 'nb' else 'en' end);
    assert char_length(body) between 1 and 70,'Every bot reply is short';
    matched:=false;
    foreach word in array words loop
      if position(word in body)>0 then matched:=true; if not word=any(seen) then seen:=array_append(seen,word); end if; end if;
    end loop;
    if matched then hits:=hits+1; end if;
    if position(' + ' in body)>0 then multi:=multi+1; end if;
    saw_nb:=saw_nb or (k%2=0 and body='Usynlig majones.');
    saw_en:=saw_en or (k%2=1 and body='Invisible mayonnaise.');
  end loop;
  assert hits between 1200 and 1800,'Requested phrases appear often, not always';
  assert array_length(seen,1)=22,'All 22 exact phrases are available';
  assert multi>100,'Some answers contain more than one requested phrase';
  assert saw_nb and saw_en,'Non-meme replies follow the selected language';
end;
$phrases$;
select 'PASS: Norwegian default, host-only optional bots, limits, short unrelated answers with all 22 phrases, both languages, automatic outsider votes, anonymity, bot results and solo/all-bot play. Fixtures rolled back.' as verification;
rollback;
