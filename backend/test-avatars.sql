set local role service_role;
do $$
declare
  gateway text;
  r jsonb; state jsonb; code text;
  tokens text[]:='{}'; answer_ids text[]:='{}';
  bad jsonb; i integer;
begin
  select value into gateway from mortplash_private.settings where key='web_gateway_key';
  r:=public.mortplash_api('{"action":"create","host":"Avatar-QA","rounds":3}',gateway);
  assert r->>'status'='200','Create room';code:=r->'data'->>'code';
  for bad in select value from jsonb_array_elements('[null,-1,10,1.5,"3"]'::jsonb) loop
    r:=public.mortplash_api(jsonb_build_object('action','join','code',code,'nickname','BadAvatar','avatarId',bad),gateway);
    assert r->>'status'='400','Invalid avatar rejected';
  end loop;
  for i in 1..3 loop
    r:=public.mortplash_api(jsonb_build_object('action','join','code',code,'nickname','AvatarTest'||i)||case when i<3 then jsonb_build_object('avatarId',9) else '{}'::jsonb end,gateway);
    assert r->>'status'='200','Join';
    assert (r->'data'->>'avatarId')::integer=case when i<3 then 9 else 2 end,'Selected avatar and legacy default';
    tokens:=array_append(tokens,r->'data'->>'token');
  end loop;
  r:=public.mortplash_api(jsonb_build_object('action','avatar','code',code,'host','Avatar-QA','avatarId',1),gateway);
  assert r->>'status'='401','Host cannot change an arbitrary player';
  r:=public.mortplash_api(jsonb_build_object('action','avatar','code',code,'playerToken',tokens[1],'avatarId',3),gateway);
  assert r->>'status'='200','Change own avatar';
  r:=public.mortplash_api(jsonb_build_object('action','state','code',code,'playerToken',tokens[1]),gateway);state:=r->'data';
  assert state->'me'->>'avatarId'='3','Avatar in own state';
  assert state->'players'->0->>'avatarId'='3','Avatar in lobby';
  assert state->'players'->1->>'avatarId'='9','Other player unchanged';
  r:=public.mortplash_api(jsonb_build_object('action','join','code',code,'playerToken',tokens[1],'avatarId',7),gateway);
  assert r->'data'->>'avatarId'='7','Rejoin may update own avatar in lobby';
  update mortplash_private.players set avatar_id=null where room_code=code and slot=2;
  r:=public.mortplash_api(jsonb_build_object('action','state','code',code,'playerToken',tokens[3]),gateway);
  assert r->'data'->'me'->>'avatarId'='2','Existing player fallback';
  r:=public.mortplash_api(jsonb_build_object('action','start','code',code,'host','Avatar-QA'),gateway);
  assert r->>'status'='200','Start';
  r:=public.mortplash_api(jsonb_build_object('action','avatar','code',code,'playerToken',tokens[1],'avatarId',1),gateway);
  assert r->>'status'='409','Avatar changes end when game starts';
  r:=public.mortplash_api(jsonb_build_object('action','join','code',code,'playerToken',tokens[1],'avatarId',4),gateway);
  assert r->'data'->>'avatarId'='7','Rejoining during game preserves avatar';
  for i in 1..3 loop
    r:=public.mortplash_api(jsonb_build_object('action','answer','code',code,'playerToken',tokens[i],'answer','Avatar verification answer '||i),gateway);
    assert r->>'status'='200','Answer';
  end loop;
  for i in 1..3 loop
    r:=public.mortplash_api(jsonb_build_object('action','state','code',code,'playerToken',tokens[i]),gateway);state:=r->'data';
    assert state->'room'->>'phase'='vote','Voting';
    assert not exists(select 1 from jsonb_array_elements(state->'answers') a where a ? 'avatarId' or a ? 'nickname'),'Avatars do not reveal voting authors';
    answer_ids:=array_append(answer_ids,(select a->>'id' from jsonb_array_elements(state->'answers') a where a->>'isOwn'='true'));
  end loop;
  for i in 1..3 loop
    r:=public.mortplash_api(jsonb_build_object('action','vote','code',code,'playerToken',tokens[i],'answerId',answer_ids[case when i=1 then 2 else 1 end]),gateway);
    assert r->>'status'='200','Vote';
  end loop;
  r:=public.mortplash_api(jsonb_build_object('action','state','code',code,'playerToken',tokens[1]),gateway);state:=r->'data';
  assert state->'room'->>'phase'='results','Results';
  assert (state->'players'->0->>'score')::integer=200,'Score unchanged';
  assert not exists(select 1 from jsonb_array_elements(state->'answers') a where not a ? 'avatarId'),'Results show avatars';
  assert not has_function_privilege('anon','public.mortplash_api(jsonb,text)','execute'),'Private RPC stays protected';
end;
$$;
reset role;
select 'PASS: avatar selection, validation, duplicate choices, own-avatar changes, legacy fallback, private voting, results and scores' as verification;
