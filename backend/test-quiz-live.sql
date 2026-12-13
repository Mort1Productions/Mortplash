begin;
-- Rollback-only integration test through the same protected API as production.
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare host_name text:='QuizTest_'||replace(gen_random_uuid()::text,'-','');ht text:=encode(extensions.gen_random_bytes(32),'hex');code text;tokens text[]:='{}';ids uuid[]:='{}';res jsonb;s jsonb;screen text;k integer;i integer;correct integer;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into mortplash_private.web_hosts(username,password_hash) values(host_name,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),host_name,now_ms+600000);
 res:=public.mortplash_web_api('{"action":"session","flowVersion":4}',ht,'','quiz-test');assert res->'data'->'capabilities'->>'quiz'='1',res::text;
 res:=public.mortplash_web_api('{"action":"create","rounds":5,"flowVersion":4,"gameMode":"quiz","questionLanguage":"en"}',ht,'','quiz-test');assert res->>'status'='200',res::text;code:=res->'data'->>'code';
 for k in 1..2 loop
  res:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',4,'code',code,'nickname','QuizPlayer'||k||case when k=1 then ' 🍆' else '' end,'highscoreKey',repeat(k::text,64)),'','','quiz-test');
  assert res->>'status'='200',res::text;tokens:=array_append(tokens,res->'data'->>'token');
  res:=public.mortplash_web_api(jsonb_build_object('action','state','code',code,'flowVersion',4),'',tokens[k],'quiz-test');assert res->>'status'='200',res::text;assert res->'data'->'room'->>'gameMode'='quiz';ids:=array_append(ids,(res->'data'->'me'->>'id')::uuid);
 end loop;
 assert (select max_rounds from mortplash_private.rooms r where r.code=code)=3;
 assert not exists(select 1 from mortplash_private.players where room_code=code and is_auto_bot);
 res:=public.mortplash_web_api(jsonb_build_object('action','set_game','code',code,'gameMode','classic'),'',tokens[1],'quiz-test');assert res->>'status'='403',res::text;
 res:=public.mortplash_web_api(jsonb_build_object('action','set_game','code',code,'gameMode','classic'),ht,'','quiz-test');assert res->>'status'='200',res::text;
 res:=public.mortplash_web_api(jsonb_build_object('action','set_game','code',code,'gameMode','quiz'),ht,'','quiz-test');assert res->>'status'='200',res::text;
 res:=public.mortplash_web_api(jsonb_build_object('action','screen_link','code',code),ht,'','quiz-test');screen:=res->'data'->>'screenToken';assert screen is not null,res::text;
 res:=public.mortplash_web_api(jsonb_build_object('action','screen_start','code',code,'screenToken','invalid'),'','','quiz-test');assert res->>'status'='401';
 res:=public.mortplash_web_api(jsonb_build_object('action','screen_start','code',code,'screenToken',screen),'','','quiz-test');assert res->>'status'='200',res::text;
 assert (select count(*) from mortplash_private.quiz_schedule where room_code=code)=15;
 for i in 1..15 loop
  if i in (1,6,11) then update mortplash_private.rooms r set deadline=0 where r.code=code;end if;
  res:=public.mortplash_web_api(jsonb_build_object('action','screen_state','code',code,'screenToken',screen),'','','quiz-test');s:=res->'data';assert s->'room'->>'phase'='write',res::text;
  assert (s->'quiz'->>'ordinal')::integer=i;
  assert char_length(s->'room'->>'questionText')>0 and s->'room'->>'questionText'=s->'room'->>'prompt','missing localized quiz question';
  assert not (s->'quiz'?'correct') and not(s->'quiz'?'explanation') and not(s->'quiz'?'counts');
  select array_position(q.option_order,b.correct)-1 into correct from mortplash_private.quiz_schedule q join mortplash_private.quiz_questions b on b.id=q.question_id where q.room_code=code and q.ordinal=i;
  res:=public.mortplash_web_api(jsonb_build_object('action','quiz_answer','code',code,'ordinal',i,'choice',correct,'points',999999),'',tokens[1],'quiz-test');assert res->>'status'='200',res::text;assert not(res->'data'->'state'->'quiz'?'correct');
  assert (select (p->>'score')::integer from jsonb_array_elements(res->'data'->'state'->'players') p where p->>'id'=ids[1]::text)=(select coalesce(sum(points),0) from mortplash_private.quiz_answers where room_code=code and player_id=ids[1] and ordinal<i);
  res:=public.mortplash_web_api(jsonb_build_object('action','quiz_answer','code',code,'ordinal',i,'choice',correct),'',tokens[1],'quiz-test');assert res->>'status'='409',res::text;
  res:=public.mortplash_web_api(jsonb_build_object('action','quiz_answer','code',code,'ordinal',i,'choice',(correct+1)%case when i>10 then 2 else 4 end),'',tokens[2],'quiz-test');assert res->>'status'='200',res::text;s:=res->'data'->'state';assert s->'room'->>'phase'='results',s::text;assert (s->'quiz'->>'correct')::integer=correct;
  assert (select points from mortplash_private.quiz_answers where room_code=code and ordinal=i and player_id=ids[1]) between 788 and 1050;
  assert (select points from mortplash_private.quiz_answers where room_code=code and ordinal=i and player_id=ids[2])=0;
  update mortplash_private.rooms r set deadline=0 where r.code=code;
  res:=public.mortplash_web_api(jsonb_build_object('action','screen_state','code',code,'screenToken',screen),'','','quiz-test');
 end loop;
 assert res->'data'->'room'->>'phase'='finished',res::text;
 assert (select count(*) from mortplash_private.quiz_highscores where profile=encode(extensions.digest(repeat('1',64),'sha256'),'hex'))=1;
 assert not has_table_privilege('anon','mortplash_private.quiz_questions','select');
 assert not has_function_privilege('anon','mortplash_private.quiz_state(text,text,text,boolean)','execute');
 assert mortplash_private.quiz_award(true,0,20000,false)=1000;
 assert mortplash_private.quiz_award(true,20000,20000,true)=788;
 -- Add bots in a fresh Quiz lobby and exercise their timed answers and language.
 res:=public.mortplash_web_api('{"action":"create","rounds":3,"flowVersion":4,"gameMode":"quiz","questionLanguage":"nb","botCount":2}',ht,'','quiz-test');assert res->>'status'='200',res::text;code:=res->'data'->>'code';
 res:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','quiz-test');assert (res->'data'->'stats'->>'bots')::integer=2,res::text;
 res:=public.mortplash_web_api(jsonb_build_object('action','start','code',code),ht,'','quiz-test');assert res->>'status'='200',res::text;
 update mortplash_private.rooms r set deadline=0 where r.code=code;perform mortplash_private.quiz_advance(code);
 update mortplash_private.rooms r set deadline=0 where r.code=code;perform mortplash_private.quiz_advance(code);
 res:=public.mortplash_web_api(jsonb_build_object('action','state','code',code),ht,'','quiz-test');assert res->'data'->'room'->>'phase'='results',res::text;assert (res->'data'->'stats'->>'answers')::integer=2;assert res->'data'->'room'->>'questionLanguage'='nb';
end;$test$;
reset role;
rollback;
select 'PASS quiz API, privacy, scoring, all 15 questions and separate highscores' as verification;
