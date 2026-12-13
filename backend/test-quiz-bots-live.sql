begin;
set local role service_role;
set local plpgsql.check_asserts=on;
do $test$
#variable_conflict use_variable
declare hn text:='BotAudit_'||replace(gen_random_uuid()::text,'-','');ht text:=encode(extensions.gen_random_bytes(32),'hex');c text;pt text;res jsonb;s jsonb;mods jsonb:='["double","mystery","closest","streak","underdog","gamble"]';n integer;i integer;g integer;k text;dur bigint;rc integer;target numeric;wake bigint;now_ms bigint;bc integer;answers integer:=0;guesses integer:=0;wagers integer:=0;max_delay bigint:=0;
begin
 insert into mortplash_private.web_hosts(username,password_hash) values(hn,'rollback-only');
 insert into mortplash_private.web_sessions values(encode(extensions.digest(ht,'sha256'),'hex'),hn,floor(extract(epoch from clock_timestamp())*1000)::bigint+600000);
 foreach n in array array[1,3,11,12] loop
  res:=public.mortplash_web_api(jsonb_build_object('action','create','flowVersion',4,'gameMode','quiz','quizMods',mods,'questionLanguage',case when n=3 then 'nb' else 'en' end,'botCount',n),ht,'','bot-audit');assert res->>'status'='200',res::text;c:=res->'data'->>'code';pt:='';
  if n<12 then res:=public.mortplash_web_api(jsonb_build_object('action','join','code',c,'nickname','HumanAudit','flowVersion',4),'','','bot-audit');assert res->>'status'='200',res::text;pt:=res->'data'->>'token';end if;
  assert (select count(*) from mortplash_private.players where room_code=c and is_bot)=n;
  res:=public.mortplash_web_api(jsonb_build_object('action','start','code',c),ht,'','bot-audit');assert res->>'status'='200',res::text;
  for i in 1..15 loop
   if i in (1,6,11) then update mortplash_private.rooms set deadline=0 where code=c;end if;
   res:=public.mortplash_web_api(jsonb_build_object('action','state','code',c),ht,'','bot-audit');s:=res->'data';
   if i=15 then
    assert s->'room'->>'phase'='setup',s::text;
    for g in 1..n+2 loop
     exit when s->'room'->>'phase'='write' or (s->'quiz'->>'wagersReady')::int=n;
     wake:=(s->>'nextBotAt')::bigint;assert wake is not null,'Missing wager wake';
     now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
     assert wake-((s->'room'->>'deadline')::bigint-15000) between 1000 and 3999;
     update mortplash_private.rooms set deadline=deadline-greatest(0,wake-now_ms+5) where code=c;
     res:=public.mortplash_web_api(jsonb_build_object('action','state','code',c),ht,'','bot-audit');assert res->>'status'='200',res::text;s:=res->'data';
    end loop;
    assert (select count(*) from mortplash_private.players p join mortplash_private.rooms r on r.code=p.room_code where p.room_code=c and p.is_bot and (r.remix_data->'wagers')?p.id::text)=n,'bot wager missing';
    assert not exists(select 1 from mortplash_private.players p join mortplash_private.rooms r on r.code=p.room_code where p.room_code=c and p.is_bot and ((r.remix_data->'wagers'->>p.id::text)::integer not between 0 and floor(mortplash_private.quiz_prior(c,p.id,15)*.30)));
    wagers:=wagers+n;
    if n<12 then assert s->'room'->>'phase'='setup';res:=public.mortplash_web_api(jsonb_build_object('action','quiz_wager','code',c,'ordinal',15,'wager',0),'',pt,'bot-audit');assert res->>'status'='200',res::text;s:=res->'data'->'state';end if;
   end if;
   assert s->'room'->>'phase'='write',s::text;
   k:=s->'quiz'->>'kind';dur:=(s->'quiz'->>'duration')::bigint*1000;
   select array_position(q.option_order,b.correct)-1,(b.en->>'target')::numeric into rc,target from mortplash_private.quiz_schedule q join mortplash_private.quiz_questions b on b.id=q.question_id where q.room_code=c and q.ordinal=i;
   if n<12 then res:=public.mortplash_web_api(jsonb_build_object('action','quiz_answer','code',c,'ordinal',i)||case when k='closest' then jsonb_build_object('guess',target) else jsonb_build_object('choice',rc) end,'',pt,'bot-audit');assert res->>'status'='200',res::text;s:=res->'data'->'state';end if;
   for g in 1..n+2 loop
    exit when s->'room'->>'phase'='results';
    wake:=(s->>'nextBotAt')::bigint;assert wake is not null,'Missing bot wake';
    max_delay:=greatest(max_delay,wake-((s->'room'->>'deadline')::bigint-dur));
    now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
    update mortplash_private.rooms set deadline=deadline-greatest(0,wake-now_ms+5) where code=c;
    res:=public.mortplash_web_api(jsonb_build_object('action','state','code',c),ht,'','bot-audit');assert res->>'status'='200',res::text;s:=res->'data';
   end loop;
   assert s->'room'->>'phase'='results','Bots did not finish: '||s::text;
   select count(*) into bc from mortplash_private.quiz_answers a join mortplash_private.players p on p.id=a.player_id where a.room_code=c and a.ordinal=i and p.is_bot and not a.timed_out;
   assert bc=n,'Missing bot answers';answers:=answers+bc;
   if k='closest' then select count(*) into bc from mortplash_private.quiz_answers a join mortplash_private.players p on p.id=a.player_id where a.room_code=c and a.ordinal=i and p.is_bot and a.guess is not null;assert bc=n;guesses:=guesses+bc;end if;
   update mortplash_private.rooms set deadline=0 where code=c;perform mortplash_private.quiz_advance(c);
  end loop;
  assert (select phase from mortplash_private.rooms where code=c)='finished';
  assert not exists(select 1 from mortplash_private.quiz_answers where room_code=c and doubled group by player_id having count(*)>1);
  delete from mortplash_private.rooms where code=c;
 end loop;
 assert answers=405 and guesses=27 and wagers=27 and max_delay<=5999;
end;$test$;
reset role;
rollback;
select 'PASS 405 bot answers, 27 numerical guesses and 27 wagers in four full games; 1/3/11/12 bots, English/Norwegian, independent wager and answer wakes' as verification;
