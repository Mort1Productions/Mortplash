begin;
grant delete on mortplash_private.question_history to service_role; -- rollback-only fixture reset
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare hn text:='RotationTest_'||replace(gen_random_uuid()::text,'-','');ht text:=encode(extensions.gen_random_bytes(32),'hex');c text;resp jsonb;i integer;j integer;first_key text;old_theme text;new_theme text;prior_keys text[];n integer;g integer;used_keys text[]:='{}';ct text;theme_keys text[];now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into mortplash_private.web_hosts(username,password_hash) values(hn,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),hn,now_ms+600000);
 resp:=public.mortplash_web_api('{"action":"create","flowVersion":4,"gameMode":"quiz","questionLanguage":"en","botCount":2}',ht,'','rotation-test');assert resp->>'status'='200',resp::text;c:=resp->'data'->>'code';
 perform mortplash_private.quiz_start(c);
 assert not exists(select 1 from mortplash_private.question_history where host_user=hn),'Scheduled is not shown';
 select mortplash_private.rotation_key(b.en->>'question') into first_key from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=c and s.ordinal=1;
 update mortplash_private.rooms set phase='write' where code=c;
 assert (select count(*) from mortplash_private.question_history where host_user=hn and pool='quiz')=1;
 update mortplash_private.rooms set phase='finished',question_language='nb',game_theme='none' where code=c;
 perform mortplash_private.quiz_start(c);
 assert not exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=c and mortplash_private.rotation_key(b.en->>'question')=first_key),'Language change repeated shown question';
 assert (select count(*) from mortplash_private.question_history where host_user=hn and pool='quiz')=1,'Early exit consumed questions';
 for i in 1..15 loop update mortplash_private.rooms set phase='write',active_matchup=i where code=c;end loop;
 select remix_data->>'quizTheme' into old_theme from mortplash_private.rooms where code=c;
 assert (select count(*) from mortplash_private.question_history where host_user=hn and pool='quiz')=16;
 assert exists(select 1 from mortplash_private.question_history where host_user=hn and pool='quiz_theme' and item_key=old_theme);
 update mortplash_private.rooms set phase='finished',game_theme='none' where code=c;perform mortplash_private.quiz_start(c);
 select remix_data->>'quizTheme' into new_theme from mortplash_private.rooms where code=c;
 assert old_theme<>new_theme,'Repeated theme';
 -- An explicitly requested valid theme overrides rotation; unseen entries must lead.
 update mortplash_private.rooms set phase='finished',game_theme=old_theme where code=c;perform mortplash_private.quiz_start(c);
 assert (select remix_data->>'quizTheme' from mortplash_private.rooms where code=c)=old_theme;
 assert exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=c and s.ordinal=6 and not exists(select 1 from mortplash_private.question_history h where h.host_user=hn and h.pool='quiz' and h.item_key=mortplash_private.rotation_key(b.en->>'question'))),'Unseen themed question must come first';
 -- Complete a full rotation of general knowledge using clean test history, then check LRU.
 delete from mortplash_private.question_history where host_user=hn and pool='quiz';
 select count(distinct mortplash_private.rotation_key(en->>'question')) into n from mortplash_private.quiz_questions where category='general';
 for g in 1..(n/5) loop
  update mortplash_private.rooms set phase='finished',game_theme='none' where code=c;perform mortplash_private.quiz_start(c);
  select array_agg(mortplash_private.rotation_key(b.en->>'question')) into prior_keys from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=c and s.ordinal<=5;
  assert not (prior_keys&&used_keys),'General repeated before pool exhausted';
  used_keys:=used_keys||prior_keys;
  for i in 1..5 loop update mortplash_private.rooms set phase='write',active_matchup=i where code=c;end loop;
 end loop;
 -- Force clean timestamps to make least-recent ordering deterministic.
 update mortplash_private.question_history h set last_seen_at=to_timestamp(array_position(used_keys,h.item_key)) where host_user=hn and pool='quiz' and h.item_key=any(used_keys);
 update mortplash_private.rooms set phase='finished',game_theme='none' where code=c;perform mortplash_private.quiz_start(c);
 select array_agg(mortplash_private.rotation_key(b.en->>'question') order by s.ordinal) into prior_keys from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=c and s.ordinal<=5;
 if n%5=0 then assert prior_keys=used_keys[1:5],'Oldest questions should return first';end if;
 -- New Classic room; same host and manually selected theme in both languages.
 update mortplash_private.rooms set phase='finished' where code=c;
 resp:=public.mortplash_web_api('{"action":"create","flowVersion":4,"gameMode":"classic","questionLanguage":"en","botCount":3}',ht,'','rotation-test');assert resp->>'status'='200',resp::text;ct:=resp->'data'->>'code';
 resp:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',4,'code',ct,'nickname','RotationGuest'),'','','rotation-test');assert resp->>'status'='200',resp::text;
 update mortplash_private.rooms set game_theme='t0' where code=ct;
 perform mortplash_private.remix_begin(ct,1);
 select array_agg(context->>'rotationKey' order by position) into theme_keys from mortplash_private.party_matchups where room_code=ct and round=1;
 assert cardinality(theme_keys)=4 and array_position(theme_keys,null) is null, 'Classic theme assignments missing';
 assert (select count(*) from mortplash_private.question_history where host_user=hn and pool='classic_theme:t0')=4;
 delete from mortplash_private.party_matchups where room_code=ct and round=1;
 update mortplash_private.rooms set phase='lobby',question_language='nb' where code=ct;
 perform mortplash_private.remix_begin(ct,1);
 assert not exists(select 1 from mortplash_private.party_matchups where room_code=ct and round=1 and context->>'rotationKey'=any(theme_keys)), 'Classic repeated after language change';
 assert not has_table_privilege('anon','mortplash_private.question_history','select');
 assert not has_table_privilege('authenticated','mortplash_private.question_history','select');
end;$test$;
reset role;
rollback;
select 'PASS unseen-first, LRU, early exit, language pairing, theme rotation and private history' as verification;