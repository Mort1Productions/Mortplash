-- 7.4.1: numeric guess type fix, independent bot wagers, faster synchronized bot wake scheduling.
CREATE OR REPLACE FUNCTION mortplash_private.quiz_advance(_code text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r mortplash_private.rooms%rowtype;q record;bot record;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 duration bigint;elapsed bigint;choice integer;right_choice integer;next_ordinal integer;bot_delay bigint;k text;target numeric;estimate numeric;doubling boolean;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if not found or r.game_mode<>'quiz' or r.phase in ('lobby','finished') then return;end if;
 k:=mortplash_private.quiz_kind(r.remix_data,r.active_matchup);
 duration:=case when r.round=3 then 10000 else 20000 end;
 if r.phase='theme_roll' then
  if r.deadline<=now_ms then update mortplash_private.rooms set phase='write',deadline=now_ms+duration,results_started_at=null,result_kind=null where code=_code;end if;
  return;
 elsif r.phase='setup' and k='gamble' then
  for bot in select p.* from mortplash_private.players p where p.room_code=_code and p.is_bot and not coalesce(r.remix_data->'wagers','{}')?p.id::text loop
   if now_ms>=r.deadline-15000+1000+(bot.slot*1379+997)%3000 or now_ms>=r.deadline then
    update mortplash_private.rooms set remix_data=jsonb_set(remix_data,array['wagers',bot.id::text],to_jsonb(floor(mortplash_private.quiz_prior(_code,bot.id,15)*(.05+random()*.25))::integer)) where code=_code returning * into r;
   end if;
  end loop;
  if r.deadline<=now_ms or not exists(select 1 from mortplash_private.players p where p.room_code=_code and not coalesce(r.remix_data->'wagers','{}')?p.id::text) then
   update mortplash_private.rooms set phase='write',deadline=now_ms+duration where code=_code;
  end if;
  return;
 elsif r.phase='write' then
  select s.option_order,b.correct,b.en->>'target' as target into q from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=_code and s.ordinal=r.active_matchup;
  right_choice:=array_position(q.option_order,q.correct)-1;
  for bot in select player.* from mortplash_private.players player where player.room_code=_code and player.is_bot and not exists(select 1 from mortplash_private.quiz_answers a where a.room_code=_code and a.ordinal=r.active_matchup and a.player_id=player.id) loop
   bot_delay:=1200+ (bot.slot*1379+r.active_matchup*997)%4800;
   if now_ms>=r.deadline-duration+bot_delay then
    if k='closest' then
     target:=q.target::numeric;estimate:=greatest(0,round((target*(.45+random()*1.1))::numeric,2));perform mortplash_private.quiz_record(_code,r.active_matchup,bot.id,0,estimate,false,false,0);
    else
     if random()<(.38+(bot.slot%5)*.11) then choice:=right_choice;
     else select v into choice from generate_series(0,cardinality(q.option_order)-1) v where v<>right_choice order by random() limit 1;end if;
     doubling:=k='normal' and coalesce(r.remix_data->'quizMods','[]')?'double' and random()<.11 and not exists(select 1 from mortplash_private.quiz_answers where room_code=_code and player_id=bot.id and doubled);
     perform mortplash_private.quiz_record(_code,r.active_matchup,bot.id,choice,null,doubling,choice=right_choice,mortplash_private.quiz_award(true,bot_delay,duration,false));
    end if;
   end if;
  end loop;
  if now_ms>=r.deadline or (select count(*) from mortplash_private.quiz_answers where room_code=_code and ordinal=r.active_matchup)>=(select count(*) from mortplash_private.players where room_code=_code) then
   perform mortplash_private.quiz_settle(_code,r.active_matchup);
   update mortplash_private.rooms set phase='results',result_kind='question',results_started_at=now_ms,deadline=now_ms+10000 where code=_code;
  end if;
 elsif r.phase='results' and now_ms>=r.deadline then
  if r.active_matchup=15 then
   insert into mortplash_private.quiz_highscores as h(profile,nickname,avatar_id,score,participants,achieved_at)
   select distinct on (p.highscore_profile) p.highscore_profile,p.nickname,p.avatar_id,tot.score,(select count(*) from mortplash_private.players where room_code=_code),now_ms
   from mortplash_private.players p join lateral (select coalesce(sum(a.points),0)::integer score from mortplash_private.quiz_answers a where a.room_code=_code and a.player_id=p.id) tot on true
   where p.room_code=_code and not p.is_bot and p.highscore_profile is not null and tot.score>0
   order by p.highscore_profile,tot.score desc,p.slot
   on conflict(profile) do update set nickname=excluded.nickname,avatar_id=excluded.avatar_id,score=excluded.score,participants=excluded.participants,achieved_at=excluded.achieved_at where excluded.score>h.score;
   update mortplash_private.rooms set phase='finished',deadline=null where code=_code;
  else
   next_ordinal:=r.active_matchup+1;
   if next_ordinal in (6,11) then
    update mortplash_private.rooms set round=case when next_ordinal=6 then 2 else 3 end,active_matchup=next_ordinal,phase='theme_roll',deadline=now_ms+case when next_ordinal=6 then 9000 else 4000 end,game_theme=case when next_ordinal=6 then r.remix_data->>'quizTheme' else 'none' end,result_kind=null,results_started_at=null where code=_code;
   elsif next_ordinal=15 and mortplash_private.quiz_kind(r.remix_data,15)='gamble' then
    update mortplash_private.rooms set active_matchup=15,phase='setup',deadline=now_ms+15000,result_kind=null,results_started_at=null where code=_code;
   else update mortplash_private.rooms set active_matchup=next_ordinal,phase='write',deadline=now_ms+duration,result_kind=null,results_started_at=null where code=_code;end if;
  end if;
 end if;
end;$function$;
CREATE OR REPLACE FUNCTION mortplash_private.quiz_state(_code text, _host text, _token text, _screen boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;q record;ps jsonb;my_choice integer;data jsonb;revealed boolean;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;duration bigint;n integer;wake bigint;k text;mods jsonb;my_guess numeric;my_streak integer;my_wager integer;used_double boolean;my_correct boolean;
begin
 select * into r from mortplash_private.rooms where code=_code;
 select * into me from mortplash_private.players where room_code=_code and not is_bot and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
 revealed:=r.phase in ('results','finished') and not coalesce((r.remix_data->>'aborted')::boolean,false);k:=mortplash_private.quiz_kind(r.remix_data,r.active_matchup);mods:=mortplash_private.quiz_mods(r.remix_data->'quizMods');
 duration:=case when r.round=3 then 10000 else 20000 end;
 select s.option_order,b.correct,case when r.question_language='nb' then b.nb else b.en end as content into q from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=_code and s.ordinal=r.active_matchup;
 select case when timed_out then null else choice end,guess,correct_answer into my_choice,my_guess,my_correct from mortplash_private.quiz_answers where room_code=_code and ordinal=r.active_matchup and player_id=me.id;
 my_streak:=mortplash_private.quiz_streak(_code,me.id,case when revealed then coalesce(r.active_matchup,0)+1 else coalesce(r.active_matchup,0) end);
 my_wager:=(r.remix_data->'wagers'->>me.id::text)::integer;
 used_double:=exists(select 1 from mortplash_private.quiz_answers where room_code=_code and player_id=me.id and doubled);
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'slot',p.slot,'nickname',p.nickname,'avatarId',p.avatar_id,'isBot',p.is_bot,'isPremium',p.is_premium,'isAutoBot',p.is_auto_bot,'score',tot.score,'resultGain',case when revealed then tot.gain else 0 end) order by p.slot),'[]') into ps
 from mortplash_private.players p cross join lateral (select coalesce(sum(a.points) filter(where a.ordinal<r.active_matchup or revealed),0) as score,coalesce(sum(a.points) filter(where a.ordinal=r.active_matchup),0) as gain from mortplash_private.quiz_answers a where a.room_code=_code and a.player_id=p.id) tot where p.room_code=_code;
 select count(*) into n from mortplash_private.quiz_answers where room_code=_code and ordinal=r.active_matchup and not timed_out;
 if r.phase='write' then
  select min(r.deadline-duration+1200+(p.slot*1379+r.active_matchup*997)%4800) into wake from mortplash_private.players p where p.room_code=_code and p.is_bot and not exists(select 1 from mortplash_private.quiz_answers a where a.room_code=_code and a.ordinal=r.active_matchup and a.player_id=p.id);
 elsif r.phase='setup' and k='gamble' then
  select min(r.deadline-15000+1000+(p.slot*1379+997)%3000) into wake from mortplash_private.players p where p.room_code=_code and p.is_bot and not coalesce(r.remix_data->'wagers','{}')?p.id::text;
 end if;
 data:=jsonb_build_object('room',jsonb_build_object('code',r.code,'gameMode','quiz','quizMods',mods,'phase',r.phase,'round',r.round,'maxRounds',3,'deadline',r.deadline,'theme',r.game_theme,'questionLanguage',r.question_language,'questionNumber',case when r.active_matchup is null then 0 else ((r.active_matchup-1)%5)+1 end,'questionCount',5,'questionOrdinal',coalesce(r.active_matchup,0),'flowMode',true,'remixMode',true,'resultKind',r.result_kind,'resultsStartedAt',r.results_started_at,'resultsRevealUntil',case when r.phase='results' then r.deadline else null end,'writeSeconds',duration/1000,'prompt',case when r.phase in ('write','results') then q.content->>'question' else null end,'aborted',coalesce((r.remix_data->>'aborted')::boolean,false)),
 'players',ps,'answers','[]'::jsonb,'matchups','[]'::jsonb,'roundWinners','[]'::jsonb,'serverTime',now_ms,'nextBotAt',wake,'isHost',coalesce(_host=r.host_user,false),'canStart',jsonb_array_length(ps)>=1,
 'me',case when me.id is null then null else jsonb_build_object('id',me.id,'nickname',me.nickname,'slot',me.slot,'avatarId',me.avatar_id,'answer',null,'vote',null,'canAnswer',r.phase='write' and my_choice is null) end,
 'stats',jsonb_build_object('players',jsonb_array_length(ps),'answers',n,'votes',0,'writers',jsonb_array_length(ps),'humans',(select count(*) from mortplash_private.players where room_code=_code and not is_bot),'bots',(select count(*) from mortplash_private.players where room_code=_code and is_bot),'manualBots',(select count(*) from mortplash_private.players where room_code=_code and is_bot and not is_auto_bot),'autoBots',0));
 if r.phase='setup' and k='gamble' then
  data:=data||jsonb_build_object('quiz',jsonb_build_object('ordinal',15,'kind','gamble','options','[]'::jsonb,'selected',null,'duration',15,'wagerMax',floor(mortplash_private.quiz_prior(_code,me.id,15)*.30),'wager',my_wager,'wagersReady',(select count(*) from jsonb_object_keys(coalesce(r.remix_data->'wagers','{}')))));
 elsif r.phase in ('write','results') then
  data:=data||jsonb_build_object('quiz',jsonb_build_object('ordinal',r.active_matchup,'kind',k,'doubleAvailable',mods?'double' and k='normal' and not used_double and my_choice is null,'doubleUsed',used_double,'streak',my_streak,'streakEnabled',mods?'streak','underdogEligible',k='underdog' and mortplash_private.quiz_under(_code,me.id,r.active_matchup),'wager',my_wager,'guess',my_guess,'options',(select jsonb_agg(q.content->'options'->v order by ord) from unnest(q.option_order) with ordinality as x(v,ord)),'selected',my_choice,'duration',duration/1000)||case when revealed then jsonb_build_object('correct',array_position(q.option_order,q.correct)-1,'isCorrect',case when jsonb_array_length(mods)=0 then my_choice=(array_position(q.option_order,q.correct)-1) else my_correct end,'explanation',q.content->>'explanation','counts',(select jsonb_agg((select count(*) from mortplash_private.quiz_answers a where a.room_code=_code and a.ordinal=r.active_matchup and a.choice=v and not a.timed_out) order by v) from generate_series(0,cardinality(q.option_order)-1) v)) else '{}'::jsonb end||case when k='closest' then jsonb_build_object('options','[]'::jsonb)||case when revealed then jsonb_build_object('target',(q.content->>'target')::numeric,'guesses',(select coalesce(jsonb_agg(jsonb_build_object('name',p.nickname,'guess',a.guess,'points',a.points) order by a.points desc,p.slot),'[]') from mortplash_private.quiz_answers a join mortplash_private.players p on p.id=a.player_id where a.room_code=_code and a.ordinal=r.active_matchup and a.guess is not null)) else '{}'::jsonb end else '{}'::jsonb end);
 end if;
 if r.phase='finished' then data:=data||jsonb_build_object('highscores',(select coalesce(jsonb_agg(jsonb_build_object('nickname',nickname,'avatarId',avatar_id,'score',score,'rounds',3,'players',participants,'achievedAt',achieved_at) order by score desc,achieved_at,profile),'[]') from (select * from mortplash_private.quiz_highscores order by score desc,achieved_at,profile limit 3) h));end if;
 return data;
end;$function$;
