begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare hn text:='ModsTest_'||replace(gen_random_uuid()::text,'-',''); ht text:=encode(extensions.gen_random_bytes(32),'hex');c text;tokens text[]:='{}';ids uuid[]:='{}';res jsonb;s jsonb;mods jsonb:='["double","mystery","closest","streak","underdog","gamble"]';k integer;i integer;right_choice integer;wrong integer;kind text;v numeric;prior integer;wager integer;pts integer;eligible boolean;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into mortplash_private.web_hosts(username,password_hash) values(hn,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),hn,now_ms+600000);
 res:=public.mortplash_web_api(jsonb_build_object('action','create','flowVersion',4,'gameMode','quiz','quizMods',mods,'questionLanguage','en'),ht,'','mods-test');assert res->>'status'='200',res::text;c:=res->'data'->>'code';
 for k in 1..3 loop
  res:=public.mortplash_web_api(jsonb_build_object('action','join','flowVersion',4,'code',c,'nickname','ModsPlayer'||k),'','','mods-test');assert res->>'status'='200',res::text;tokens:=array_append(tokens,res->'data'->>'token');
  res:=public.mortplash_web_api(jsonb_build_object('action','state','code',c),'',tokens[k],'mods-test');ids:=array_append(ids,(res->'data'->'me'->>'id')::uuid);
 end loop;
 assert jsonb_array_length(res->'data'->'room'->'quizMods')=6;
 res:=public.mortplash_web_api(jsonb_build_object('action','quiz_modifiers','code',c,'modifiers','[]'::jsonb),'',tokens[1],'mods-test');assert res->>'status'='403',res::text;
 res:=public.mortplash_web_api(jsonb_build_object('action','quiz_modifiers','code',c,'modifiers',mods),ht,'','mods-test');assert res->>'status'='200',res::text;
 res:=public.mortplash_web_api(jsonb_build_object('action','start','code',c),ht,'','mods-test');assert res->>'status'='200',res::text;
 for i in 1..15 loop
  if i in (1,6,11) then update mortplash_private.rooms set deadline=0 where code=c;end if;
  res:=public.mortplash_web_api(jsonb_build_object('action','state','code',c),ht,'','mods-test');s:=res->'data';
  if i=15 then
   assert s->'room'->>'phase'='setup',s::text;assert s->'room'->>'prompt' is null;assert not(s->'quiz'?'correct');
   prior:=mortplash_private.quiz_prior(c,ids[1],15);wager:=floor(prior*.3);
   res:=public.mortplash_web_api(jsonb_build_object('action','quiz_wager','code',c,'ordinal',15,'wager',wager+1),'',tokens[1],'mods-test');assert res->>'status'='400',res::text;
   res:=public.mortplash_web_api(jsonb_build_object('action','quiz_wager','code',c,'ordinal',15,'wager',wager),'',tokens[1],'mods-test');assert res->>'status'='200',res::text;
   res:=public.mortplash_web_api(jsonb_build_object('action','quiz_wager','code',c,'ordinal',15,'wager',0),'',tokens[1],'mods-test');assert res->>'status'='409',res::text;
   res:=public.mortplash_web_api(jsonb_build_object('action','quiz_wager','code',c,'ordinal',15,'wager',0),'',tokens[2],'mods-test');assert res->>'status'='200',res::text;
   res:=public.mortplash_web_api(jsonb_build_object('action','quiz_wager','code',c,'ordinal',15,'wager',0),'',tokens[3],'mods-test');assert res->>'status'='200',res::text;s:=res->'data'->'state';
  end if;
  assert s->'room'->>'phase'='write',s::text;assert not(s->'quiz'?'correct') and not(s->'quiz'?'target') and not(s->'quiz'?'guesses');
  kind:=s->'quiz'->>'kind';select array_position(q.option_order,b.correct)-1,(b.en->>'target')::numeric into right_choice,v from mortplash_private.quiz_schedule q join mortplash_private.quiz_questions b on b.id=q.question_id where q.room_code=c and q.ordinal=i;
  if kind='closest' then
   for k in 1..3 loop
    res:=public.mortplash_web_api(jsonb_build_object('action','quiz_answer','code',c,'ordinal',i,'guess',v+(k-1)*10),'',tokens[k],'mods-test');assert res->>'status'='200',res::text;
    if k<3 then assert not(res->'data'->'state'->'quiz'?'target');end if;
   end loop;
   assert (res->'data'->'state'->'quiz'->>'target')::numeric=v;
   assert (select points from mortplash_private.quiz_answers where room_code=c and ordinal=i and player_id=ids[1])=300;
   assert (select points from mortplash_private.quiz_answers where room_code=c and ordinal=i and player_id=ids[2])=200;
   assert (select points from mortplash_private.quiz_answers where room_code=c and ordinal=i and player_id=ids[3])=100;
  else
   wrong:=(right_choice+1)%case when i>10 then 2 else 4 end;
   if i=2 then
    res:=public.mortplash_web_api(jsonb_build_object('action','quiz_answer','code',c,'ordinal',i,'choice',right_choice,'double',true),'',tokens[1],'mods-test');assert res->>'status'='409',res::text;
   end if;
   for k in 1..3 loop
    eligible:=mortplash_private.quiz_under(c,ids[k],i);
    res:=public.mortplash_web_api(jsonb_build_object('action','quiz_answer','code',c,'ordinal',i,'choice',case when (k=1 and i<>15) or (k=2 and i=1) or (k=3 and kind='underdog') then right_choice else wrong end,'double',(k=1 and i=1) or (k=2 and i=2)),'',tokens[k],'mods-test');assert res->>'status'='200',res::text;
    select points into pts from mortplash_private.quiz_answers where room_code=c and ordinal=i and player_id=ids[k];
    if i=1 and k=1 then assert pts between 1500 and 2100;end if;
    if i=2 and k=2 then assert pts<0 and mortplash_private.quiz_prior(c,ids[k],i)+pts>=0;end if;
    if i=3 and k=1 then assert pts>=850 and (select streak from mortplash_private.quiz_answers where room_code=c and ordinal=i and player_id=ids[k])=3;end if;
    if kind='mystery' and k=1 then assert pts>=1500;end if;
    if kind='underdog' and k=3 and eligible then assert pts>=1250;end if;
    if i=15 and k=1 then assert pts=-wager;end if;
   end loop;
  end if;
  assert res->'data'->'state'->'room'->>'phase'='results';
  update mortplash_private.rooms set deadline=0 where code=c;perform mortplash_private.quiz_advance(c);
 end loop;
 assert (select phase from mortplash_private.rooms where code=c)='finished';
 assert not has_function_privilege('anon','mortplash_private.quiz_record(text,integer,uuid,integer,numeric,boolean,boolean,integer)','execute');
end;$test$;
reset role;
rollback;
select 'PASS six modifiers, wager cap, negative scores, privacy, duplicate double prevention and fifteen-question flow' as verification;