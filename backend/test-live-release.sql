-- Release verification. All fixtures are rolled back; no user game is touched.
begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $release_test$
declare
  n integer; i integer; round_no integer; group_count integer; trio_count integer;
  eligible integer; expected_score integer; own_index integer;
  username text; host_token text; code text; language text;
  tokens text[]; player_ids uuid[];
  r jsonb; s jsonb; personal jsonb; vote_request jsonb;
  active_id uuid; answer_id uuid; contestant_id uuid; outsider_id uuid; wrong_answer uuid;
begin
  assert not has_function_privilege('anon','public.mortplash_api(jsonb,text)','execute'),'Protected API permissions';
  assert not has_function_privilege('anon','mortplash_private.matchup_state(text,text,text,boolean)','execute'),'Private state permissions';
  assert not has_function_privilege('anon','mortplash_private.prompt_text_for_language(integer,text)','execute'),'Private question bank permissions';
  assert mortplash_private.prompt_text_for_language(0,'nb')='Det verste du kan si på et jobbintervju:','Norwegian UTF-8 question';
  assert mortplash_private.prompt_text_for_language(37,'nb')='En uventet bivirkning av for mye taco:','Norwegian question mapping';
  assert mortplash_private.prompt_text_for_language(0,'en')='The worst thing to say in a job interview:','English question compatibility';
  for n in select unnest(array[4,5,12]) loop
    username:='ReleaseQA_'||replace(gen_random_uuid()::text,'-','');
    host_token:=encode(extensions.gen_random_bytes(32),'hex');
    insert into mortplash_private.web_hosts(username,password_hash) values(username,'unused-rollback-only');
    insert into mortplash_private.web_sessions(token_hash,host_user,expires_at)
      values(encode(extensions.digest(host_token,'sha256'),'hex'),username,floor(extract(epoch from clock_timestamp())*1000)::bigint+600000);
    language:=case when n=5 then 'nb' else 'en' end;
    r:=public.mortplash_web_api(jsonb_build_object('action','create','questionLanguage','fr'),host_token,'','release-verification');
    assert r->>'status'='400','Reject unsupported language';
    r:=public.mortplash_web_api(jsonb_build_object('action','create','host',username),'','','release-verification');
    assert r->>'status'='401','Reject browser host impersonation';
    r:=public.mortplash_web_api(jsonb_build_object('action','create','rounds',3,'questionLanguage',language),host_token,'','release-verification');
    assert r->>'status'='200','Create release test room';code:=r->'data'->>'code';
    tokens:='{}';player_ids:='{}';expected_score:=0;
    for i in 1..n loop
      r:=public.mortplash_web_api(jsonb_build_object('action','join','code',code,'nickname','ReleasePlayer'||i,'avatarId',(i-1)%10),'','','release-verification');
      assert r->>'status'='200','Join release room';tokens:=array_append(tokens,r->'data'->>'token');
      r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[i],'release-verification');
      assert r->>'status'='200','Read player state';player_ids:=array_append(player_ids,(r->'data'->'me'->>'id')::uuid);
      assert r->'data'->'room'->>'questionLanguage'=language,'Shared lobby language';
    end loop;
    r:=public.mortplash_web_api(jsonb_build_object('action','language','code',code,'questionLanguage','nb'),'',tokens[1],'release-verification');
    assert r->>'status'='401','Players cannot change language';
    for round_no in 1..3 loop
      -- Advance this rollback-only fixture's clock instead of waiting between rounds.
      if round_no>1 then update mortplash_private.rooms set results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-10001 where rooms.code=code; end if;
      r:=public.mortplash_web_api(jsonb_build_object('action',case when round_no=1 then 'start' else 'next' end,'code',code,'expectedRound',round_no-1),host_token,'','release-verification');
      assert r->>'status'='200','Start next release round';
      select count(*) into group_count from mortplash_private.matchups m where m.room_code=code and m.round=round_no;
      assert group_count=n/2,'Pair and trio count';
      select count(*) into trio_count from (select mp.matchup_id from mortplash_private.matchup_players mp where mp.room_code=code and mp.round=round_no group by mp.matchup_id having count(*)=3) x;
      assert trio_count=n%2,'Exactly one trio for odd player counts';
      r:=public.mortplash_web_api(jsonb_build_object('action','language','code',code,'questionLanguage','en'),host_token,'','release-verification');
      assert r->>'status'='409','Language is locked after start';
      for i in 1..n loop
        r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code,'questionLanguage','fr'),'',tokens[i],'release-verification');s:=r->'data';
        assert r->>'status'='200' and s->'room'->>'phase'='write','Writing state';
        assert s->'room'->>'questionLanguage'=language,'Canonical room language';
        assert char_length(s->'room'->>'questionText')>0,'Localized question is present';
        assert jsonb_array_length(s->'answers')=0,'Answers hidden while writing';
        r:=public.mortplash_web_api(jsonb_build_object('action','answer','code',code,'expectedRound',round_no,'matchupId',s->'me'->>'matchupId','answer','Ærlig talt: blåbærvafler!'),'',tokens[i],'release-verification');
        assert r->>'status'='200','Submit UTF-8 answer';
      end loop;
      loop
        r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[1],'release-verification');s:=r->'data';
        exit when s->'room'->>'phase'<>'vote';
        active_id:=(s->'matchup'->>'id')::uuid;answer_id:=(s->'answers'->0->>'id')::uuid;
        assert not exists(select 1 from jsonb_array_elements(s->'answers') a where a ? 'nickname' or a ? 'avatarId' or a ? 'playerId' or a ? 'votes'),'Anonymous voting payload';
        select mp.player_id into contestant_id from mortplash_private.matchup_players mp where mp.matchup_id=active_id limit 1;
        r:=public.mortplash_web_api(jsonb_build_object('action','vote','code',code,'expectedRound',round_no,'matchupId',active_id,'answerId',answer_id),'',tokens[array_position(player_ids,contestant_id)],'release-verification');
        assert r->>'status'='403','Contestants cannot vote on their matchup';
        eligible:=0;
        for i in 1..n loop
          r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),'',tokens[i],'release-verification');personal:=r->'data';
          if personal->'matchup'->>'id'=active_id::text and (personal->'matchup'->>'canVote')::boolean then
            vote_request:=jsonb_build_object('action','vote','code',code,'expectedRound',round_no,'matchupId',active_id,'answerId',answer_id);
            r:=public.mortplash_web_api(vote_request,'',tokens[i],'release-verification');
            assert r->>'status'='200','Eligible outsider vote';eligible:=eligible+1;
            if eligible=1 then
              r:=public.mortplash_web_api(vote_request,'',tokens[i],'release-verification');assert r->>'status'='409','Duplicate vote rejected';
            end if;
          end if;
        end loop;
        assert eligible=(s->'stats'->>'eligibleVoters')::integer,'Eligible voter count';
        expected_score:=expected_score+eligible*100;
      end loop;
      assert s->'room'->>'phase'='results','Round completed';
      assert (select sum((p->>'score')::integer) from jsonb_array_elements(s->'players') p)=expected_score,'Live vote scoring';
      assert jsonb_array_length(s->'roundWinners')=(n-case when n%2=1 then 3 else 0 end)/2,'Live winner and tie calculation';
      assert not exists(select 1 from jsonb_array_elements(s->'matchups') m where coalesce(m->>'prompt','')=''),'Localized result prompts';
      assert not exists(select 1 from jsonb_array_elements(s->'answers') a where not a ? 'nickname' or not a ? 'avatarId'),'Results reveal authors';
    end loop;
    update mortplash_private.rooms set results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-10001 where rooms.code=code;
    r:=public.mortplash_web_api(jsonb_build_object('action','next','code',code,'expectedRound',3),host_token,'','release-verification');
    assert r->>'status'='200','Finish release game';
    r:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),host_token,'','release-verification');
    assert r->'data'->'room'->>'phase'='finished','Final state';
  end loop;
end;
$release_test$;
select 'PASS: live service-role RPC, English/Norwegian questions, 4/5/12 players, nine rounds, outsider voting, anonymity, ties and scoring. All fixtures rolled back.' as verification;
rollback;
