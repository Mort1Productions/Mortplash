-- Repeatable integration checks. All test data and clock adjustments roll back.
begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $reveal$
#variable_conflict use_variable
declare
  host_name text:='RevealQA_'||replace(gen_random_uuid()::text,'-','');
  ht text:=encode(extensions.gen_random_bytes(32),'hex');
  tokens text[]:='{}'; ids uuid[]:='{}'; code text; mid uuid; answer_id uuid;
  r jsonb; s jsonb; screen_token text; started bigint; k integer;
begin
  insert into mortplash_private.web_hosts values(host_name,'rollback-only');
  insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),host_name,floor(extract(epoch from clock_timestamp())*1000)::bigint+600000);
  r:=public.mortplash_web_api('{"action":"create","rounds":3}',ht,'','reveal-qa');
  assert r->>'status'='200';code:=r->'data'->>'code';
  for k in 1..4 loop
    r:=public.mortplash_web_api(jsonb_build_object('action','join','code',code,'nickname','RevealPlayer'||k),'','','reveal-qa');
    assert r->>'status'='200';tokens:=array_append(tokens,r->'data'->>'token');
    r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[k],'reveal-qa');ids:=array_append(ids,(r->'data'->'me'->>'id')::uuid);
  end loop;
  r:=public.mortplash_web_api(jsonb_build_object('action','screen_link','code',code),ht,'','reveal-qa');screen_token:=r->'data'->>'screenToken';
  r:=public.mortplash_web_api(jsonb_build_object('action','start','code',code,'expectedRound',0),ht,'','reveal-qa');assert r->>'status'='200';
  for k in 1..4 loop
    r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[k],'reveal-qa');s:=r->'data';
    assert s->'room'->>'resultsStartedAt' is null,'No result metadata during writing';
    r:=public.mortplash_web_api(jsonb_build_object('action','answer','code',code,'expectedRound',1,'matchupId',s->'me'->>'matchupId','answer','Vinnersvar '||k),'',tokens[k],'reveal-qa');assert r->>'status'='200';
  end loop;
  for mid in select m.id from mortplash_private.matchups m where m.room_code=code order by m.position loop
    select a.id into answer_id from mortplash_private.answers a where a.matchup_id=mid order by a.id limit 1;
    for k in 1..4 loop
      if not exists(select 1 from mortplash_private.matchup_players mp where mp.matchup_id=mid and mp.player_id=ids[k]) then
        r:=public.mortplash_web_api(jsonb_build_object('action','vote','code',code,'expectedRound',1,'matchupId',mid,'answerId',answer_id),'',tokens[k],'reveal-qa');assert r->>'status'='200';
      end if;
    end loop;
  end loop;
  r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','reveal-qa');s:=r->'data';
  assert s->'room'->>'phase'='results';started:=(s->'room'->>'resultsStartedAt')::bigint;
  assert (s->'room'->>'resultsRevealUntil')::bigint-started=10000,'Ten-second server reveal';
  assert (select sum((p->>'score')::integer) from jsonb_array_elements(s->'players') p)=400,'Votes award points exactly once';
  assert jsonb_array_length(s->'roundWinners')=2,'Tied winning answers are retained';
  assert not exists(select 1 from jsonb_array_elements(s->'roundWinners') w where not exists(select 1 from jsonb_array_elements(s->'answers') a where a->>'playerId'=w->>'id' and (a->>'votes')::integer*100=(w->>'score')::integer)),'Every winner maps to the actual winning answer';
  r:=public.mortplash_web_api(jsonb_build_object('action','screen_state','code',code,'screenToken',screen_token),'','','reveal-qa');
  assert r->'data'->'room'->>'resultsStartedAt'=started::text,'TV uses the same reveal';
  r:=public.mortplash_web_api(jsonb_build_object('action','next','code',code,'expectedRound',1),ht,'','reveal-qa');assert r->>'status'='409','Cannot skip results';
  r:=public.mortplash_web_api(jsonb_build_object('action','finish','code',code),ht,'','reveal-qa');assert r->>'status'='409','Finish cannot bypass results';
  r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','reveal-qa');
  assert r->'data'->'room'->>'resultsStartedAt'=started::text,'Polling never restarts the timer';
  update mortplash_private.rooms set results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-9000 where rooms.code=code;
  r:=public.mortplash_web_api(jsonb_build_object('action','next','code',code,'expectedRound',1),ht,'','reveal-qa');assert r->>'status'='409','Nine seconds is too early';
  update mortplash_private.rooms set results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-10001 where rooms.code=code;
  r:=public.mortplash_web_api(jsonb_build_object('action','next','code',code,'expectedRound',1),ht,'','reveal-qa');assert r->>'status'='200';
  r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','reveal-qa');
  assert r->'data'->'room'->>'phase'='write' and r->'data'->'room'->>'round'='2','Next round starts after reveal';
  assert r->'data'->'room'->>'resultsStartedAt' is null,'New round clears reveal timestamp';
  assert (select sum((p->>'score')::integer) from jsonb_array_elements(r->'data'->'players') p)=400,'Scores are not awarded twice';
  -- The final round must also complete its reveal before showing the final table.
  update mortplash_private.rooms set phase='results',round=3,results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint where rooms.code=code;
  r:=public.mortplash_web_api(jsonb_build_object('action','next','code',code,'expectedRound',3),ht,'','reveal-qa');assert r->>'status'='409','Final round also holds';
  update mortplash_private.rooms set results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-10001 where rooms.code=code;
  r:=public.mortplash_web_api(jsonb_build_object('action','next','code',code,'expectedRound',3),ht,'','reveal-qa');assert r->>'status'='200';
  r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','reveal-qa');assert r->'data'->'room'->>'phase'='finished';
end;
$reveal$;
select 'PASS: ten-second results enforced for next/finish/final round; stable phone/TV timestamps, exact winning answers, ties and nonduplicated scores. Fixtures rolled back.' as verification;
rollback;
