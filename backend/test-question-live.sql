-- Rollback-only production verification for the sequential-question release.
begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $flow$
#variable_conflict use_variable
declare
 host_name text:='FlowRelease_'||replace(gen_random_uuid()::text,'-','');
 ht text:=encode(extensions.gen_random_bytes(32),'hex');
 code text; bot_code text; tokens text[]:='{}'; ids uuid[]:='{}';
 response jsonb; s jsonb; token text; mid uuid; first_writer uuid; screen text;
 k integer; points integer; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into mortplash_private.web_hosts values(host_name,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),host_name,now_ms+600000);
 response:=public.mortplash_web_api('{"action":"create","rounds":3,"flowVersion":2}',ht,'','flow-release');assert response->>'status'='200';code:=response->'data'->>'code';
 for k in 1..3 loop
  response:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',2,'code',code,'nickname','FlowHuman'||k),'','','flow-release');assert response->>'status'='200';tokens:=array_append(tokens,response->'data'->>'token');
  response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',code),'',tokens[k],'flow-release');ids:=array_append(ids,(response->'data'->'me'->>'id')::uuid);
 end loop;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',code),'',tokens[1],'flow-release');s:=response->'data';
 assert s->'stats'->>'autoBots'='1' and s->'stats'->>'players'='4','Odd human count adds one automatic bot';
 assert not exists(select 1 from jsonb_array_elements(s->'players') p where p->>'isBot'='true' and p->>'nickname'~'^Bot [0-9]+$'),'New bot names';
 assert s->>'canStart'='true','First human can start';
 response:=public.mortplash_web_api(jsonb_build_object('action','start','flowVersion',2,'code',code,'expectedRound',0),'',tokens[2],'flow-release');assert response->>'status'='403','Second human cannot start';
 response:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',2,'code',code,'nickname','FlowHuman4'),'','','flow-release');assert response->>'status'='200';tokens:=array_append(tokens,response->'data'->>'token');
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',code),'',tokens[4],'flow-release');ids:=array_append(ids,(response->'data'->'me'->>'id')::uuid);
 assert response->'data'->'stats'->>'autoBots'='0','Even count removes automatic bot';
 response:=public.mortplash_web_api(jsonb_build_object('action','screen_link','flowVersion',2,'code',code),ht,'','flow-release');screen:=response->'data'->>'screenToken';
 response:=public.mortplash_web_api(jsonb_build_object('action','screen_start','flowVersion',2,'code',code,'screenToken',screen),'','','flow-release');assert response->>'status'='200','TV link can start only';
 response:=public.mortplash_web_api(jsonb_build_object('action','finish','flowVersion',2,'code',code,'screenToken',screen),'','','flow-release');assert response->>'status'='401','TV link does not become host';
 response:=public.mortplash_web_api(jsonb_build_object('action','screen_state','flowVersion',2,'code',code,'screenToken',screen),'','','flow-release');s:=response->'data';mid:=(s->'matchup'->>'id')::uuid;
 assert jsonb_array_length(s->'matchups')=1 and s->'room'->>'questionNumber'='1','Only active question is public';
 assert s->'me'='null'::jsonb and s->>'isHost'='false','TV does not carry a player or host session';
 first_writer:=null;
 for k in 1..4 loop
  if exists(select 1 from mortplash_private.matchup_players mp where mp.matchup_id=mid and mp.player_id=ids[k]) then
   response:=public.mortplash_web_api(jsonb_build_object('action','answer','flowVersion',2,'code',code,'expectedRound',1,'matchupId',mid,'answer','Et originalt testsvar '||k),'',tokens[k],'flow-release');assert response->>'status'='200';
   if first_writer is null then
    first_writer:=ids[k];token:=tokens[k];
    response:=public.mortplash_web_api(jsonb_build_object('action','pet','flowVersion',2,'code',code,'expectedRound',1,'matchupId',mid),'',token,'flow-release');assert response->'data'->>'points'='1','Cat awards one point after answering';
    response:=public.mortplash_web_api(jsonb_build_object('action','pet','flowVersion',2,'code',code,'expectedRound',1,'matchupId',mid),'',token,'flow-release');assert response->'data'->>'points'='1','Pet rate limit';
    for points in 1..25 loop
     update mortplash_private.cat_points set last_pet_at=0 where player_id=first_writer;
     response:=public.mortplash_web_api(jsonb_build_object('action','pet','flowVersion',2,'code',code,'expectedRound',1,'matchupId',mid,'points',999),'',token,'flow-release');
    end loop;
    assert response->'data'->>'points'='20','Server cap ignores claimed points';
   end if;
  end if;
 end loop;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',code),ht,'','flow-release');s:=response->'data';assert s->'room'->>'phase'='vote';
 assert not exists(select 1 from jsonb_array_elements(s->'answers') a where a ? 'nickname' or a ? 'playerId' or a ? 'votes' or a ? 'isBot'),'Voting is anonymous';
 for k in 1..4 loop
  if not exists(select 1 from mortplash_private.matchup_players mp where mp.matchup_id=mid and mp.player_id=ids[k]) then
   response:=public.mortplash_web_api(jsonb_build_object('action','vote','flowVersion',2,'code',code,'expectedRound',1,'matchupId',mid,'answerId',s->'answers'->0->>'id'),' ',tokens[k],'flow-release');assert response->>'status'='200','All outsiders may vote';
  end if;
 end loop;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',code),ht,'','flow-release');s:=response->'data';assert s->'room'->>'resultKind'='question';
 assert (s->'room'->>'resultsRevealUntil')::bigint-(s->'room'->>'resultsStartedAt')::bigint=10000;
 assert (select sum((p->>'score')::integer) from jsonb_array_elements(s->'players') p)=220,'Votes plus bounded cat bonus';
 response:=public.mortplash_web_api(jsonb_build_object('action','next','flowVersion',2,'code',code,'expectedRound',1),ht,'','flow-release');assert response->>'status'='409','Winner reveal cannot be skipped';
 update mortplash_private.rooms set deadline=0,results_started_at=now_ms-10001 where rooms.code=code;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',code),ht,'','flow-release');s:=response->'data';assert s->'room'->>'phase'='write' and s->'room'->>'questionNumber'='2','Next question is automatic';
 assert s->'room'->>'questionOrdinal'='2';
 update mortplash_private.rooms set deadline=0 where rooms.code=code;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',code),ht,'','flow-release');assert response->'data'->'room'->>'resultKind'='question','Unanswered duel times out safely';
 update mortplash_private.rooms set deadline=0,results_started_at=now_ms-10001 where rooms.code=code;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',code),ht,'','flow-release');assert response->'data'->'room'->>'resultKind'='round','Round summary follows last question';
 update mortplash_private.rooms set deadline=0,results_started_at=now_ms-10001 where rooms.code=code;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',code),ht,'','flow-release');assert response->'data'->'room'->>'round'='2' and response->'data'->'room'->>'phase'='write','Next round is automatic';
 -- Bot-only rooms also answer only the active duel.
 response:=public.mortplash_web_api('{"action":"create","rounds":3,"flowVersion":2,"botCount":4}',ht,'','flow-release');bot_code:=response->'data'->>'code';
 response:=public.mortplash_web_api(jsonb_build_object('action','start','flowVersion',2,'code',bot_code,'expectedRound',0),ht,'','flow-release');assert response->>'status'='200';
 update mortplash_private.rooms set deadline=now_ms+80000 where rooms.code=bot_code;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',bot_code),ht,'','flow-release');assert response->'data'->'room'->>'phase'='vote';
 assert (select count(*) from mortplash_private.answers a where a.room_code=bot_code)=2,'Future bots do not answer early';
 update mortplash_private.rooms set deadline=now_ms+35000 where rooms.code=bot_code;
 response:=public.mortplash_web_api(jsonb_build_object('action','state','flowVersion',2,'code',bot_code),ht,'','flow-release');assert response->'data'->'room'->>'resultKind'='question','Outsider bots vote automatically';
 assert not has_function_privilege('anon','mortplash_private.question_flow_api(jsonb,text)','execute');
 assert not has_table_privilege('authenticated','mortplash_private.cat_points','insert');
end;
$flow$;
rollback;
select 'PASS: automatic bot parity and names, VIP and limited TV start, shared sequential question, anonymous outsider voting, guarded cat points, timed question/round advance and active-duel bots. All fixtures rolled back.' as verification;
