-- Mortplash Quiz. Private, server-scored, no new public API or service.
alter table mortplash_private.rooms add column if not exists game_mode text not null default 'classic' check(game_mode in ('classic','quiz'));
create table if not exists mortplash_private.quiz_questions(
 id text primary key, category text not null, en jsonb not null, nb jsonb not null,
 correct integer not null check(correct between 0 and 3),
 check(jsonb_array_length(en->'options')=jsonb_array_length(nb->'options')),
 check(correct<jsonb_array_length(en->'options'))
);
create index if not exists quiz_questions_category on mortplash_private.quiz_questions(category);
create table if not exists mortplash_private.quiz_schedule(
 room_code text not null references mortplash_private.rooms(code) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 15),
 question_id text not null references mortplash_private.quiz_questions(id),
 option_order integer[] not null, primary key(room_code,ordinal), unique(room_code,question_id)
);
create table if not exists mortplash_private.quiz_answers(
 room_code text not null, ordinal integer not null,
 player_id uuid not null references mortplash_private.players(id) on delete cascade,
 choice integer not null check(choice between 0 and 3), points integer not null check(points between 0 and 1050),
 primary key(room_code,ordinal,player_id),
 foreign key(room_code,ordinal) references mortplash_private.quiz_schedule(room_code,ordinal) on delete cascade
);
create table if not exists mortplash_private.quiz_highscores(
 profile text primary key, nickname text not null, avatar_id integer not null,
 score integer not null check(score>0), participants integer not null, achieved_at bigint not null
);
alter table mortplash_private.quiz_questions enable row level security;
alter table mortplash_private.quiz_schedule enable row level security;
alter table mortplash_private.quiz_answers enable row level security;
alter table mortplash_private.quiz_highscores enable row level security;
revoke all on mortplash_private.quiz_questions,mortplash_private.quiz_schedule,mortplash_private.quiz_answers,mortplash_private.quiz_highscores from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.quiz_questions,mortplash_private.quiz_schedule,mortplash_private.quiz_answers,mortplash_private.quiz_highscores to service_role;

create or replace function mortplash_private.quiz_award(correct boolean,elapsed bigint,duration bigint,premium boolean)
returns integer language sql immutable set search_path='' as $$
 select case when correct then mortplash_private.premium_award((750+round(250*(1-least(1,greatest(0,elapsed::numeric/duration)))) )::bigint,premium) else 0 end;
$$;

create or replace function mortplash_private.quiz_start(_code text) returns void language plpgsql set search_path='' as $$
declare theme text;cat text;i integer;idx integer:=0;q record;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select category into theme from (select category from mortplash_private.quiz_questions where category~'^t([0-9]|1[0-8]|20)$' group by category having count(*)>=5) eligible order by random() limit 1;
 if theme is null then raise exception 'Quiz content is missing';end if;
 delete from mortplash_private.quiz_schedule where room_code=_code;
 foreach cat in array array['general',theme,'truth'] loop
  i:=0;
  for q in select id,jsonb_array_length(en->'options') as n from mortplash_private.quiz_questions where category=cat order by random() limit 5 loop
   i:=i+1;idx:=idx+1;
   insert into mortplash_private.quiz_schedule values(_code,idx,q.id,case when cat='truth' then array[0,1] else array(select v from generate_series(0,q.n-1) v order by random()) end);
  end loop;
  if i<>5 then raise exception 'Not enough quiz questions';end if;
 end loop;
 update mortplash_private.rooms set round=1,active_matchup=1,game_theme='none',max_rounds=3,phase='theme_roll',deadline=now_ms+5000,result_kind=null,remix_data=jsonb_build_object('quizTheme',theme) where code=_code;
end;$$;

create or replace function mortplash_private.quiz_advance(_code text) returns void language plpgsql set search_path='' as $$
declare r mortplash_private.rooms%rowtype;q record;bot record;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 duration bigint;elapsed bigint;choice integer;right_choice integer;next_ordinal integer;bot_delay bigint;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if not found or r.game_mode<>'quiz' or r.phase in ('lobby','finished') then return;end if;
 duration:=case when r.round=3 then 10000 else 20000 end;
 if r.phase='theme_roll' then
  if r.deadline<=now_ms then update mortplash_private.rooms set phase='write',deadline=now_ms+duration,results_started_at=null,result_kind=null where code=_code;end if;
  return;
 elsif r.phase='write' then
  select s.option_order,b.correct into q from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=_code and s.ordinal=r.active_matchup;
  right_choice:=array_position(q.option_order,q.correct)-1;
  for bot in select player.* from mortplash_private.players player where player.room_code=_code and player.is_bot and not exists(select 1 from mortplash_private.quiz_answers a where a.room_code=_code and a.ordinal=r.active_matchup and a.player_id=player.id) loop
   bot_delay:=1800+(bot.slot*1379+r.active_matchup*997)% (duration-2500);
   if now_ms>=r.deadline-duration+bot_delay then
    if random()<(.38+(bot.slot%5)*.11) then choice:=right_choice;
    else select v into choice from generate_series(0,cardinality(q.option_order)-1) v where v<>right_choice order by random() limit 1;end if;
    insert into mortplash_private.quiz_answers values(_code,r.active_matchup,bot.id,choice,mortplash_private.quiz_award(choice=right_choice,bot_delay,duration,false)) on conflict do nothing;
   end if;
  end loop;
  if now_ms>=r.deadline or (select count(*) from mortplash_private.quiz_answers where room_code=_code and ordinal=r.active_matchup)>=(select count(*) from mortplash_private.players where room_code=_code) then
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
   else update mortplash_private.rooms set active_matchup=next_ordinal,phase='write',deadline=now_ms+duration,result_kind=null,results_started_at=null where code=_code;end if;
  end if;
 end if;
end;$$;

create or replace function mortplash_private.quiz_state(_code text,_host text,_token text,_screen boolean) returns jsonb language plpgsql set search_path='' as $$
declare r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;q record;ps jsonb;my_choice integer;data jsonb;revealed boolean;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;duration bigint;n integer;wake bigint;
begin
 select * into r from mortplash_private.rooms where code=_code;
 select * into me from mortplash_private.players where room_code=_code and not is_bot and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
 revealed:=r.phase in ('results','finished');
 duration:=case when r.round=3 then 10000 else 20000 end;
 select s.option_order,b.correct,case when r.question_language='nb' then b.nb else b.en end as content into q from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=_code and s.ordinal=r.active_matchup;
 select choice into my_choice from mortplash_private.quiz_answers where room_code=_code and ordinal=r.active_matchup and player_id=me.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'slot',p.slot,'nickname',p.nickname,'avatarId',p.avatar_id,'isBot',p.is_bot,'isPremium',p.is_premium,'isAutoBot',p.is_auto_bot,'score',tot.score,'resultGain',case when revealed then tot.gain else 0 end) order by p.slot),'[]') into ps
 from mortplash_private.players p cross join lateral (select coalesce(sum(a.points) filter(where a.ordinal<r.active_matchup or revealed),0) as score,coalesce(sum(a.points) filter(where a.ordinal=r.active_matchup),0) as gain from mortplash_private.quiz_answers a where a.room_code=_code and a.player_id=p.id) tot where p.room_code=_code;
 select count(*) into n from mortplash_private.quiz_answers where room_code=_code and ordinal=r.active_matchup;
 if r.phase='write' then
  select min(r.deadline-duration+1800+(p.slot*1379+r.active_matchup*997)%(duration-2500)) into wake from mortplash_private.players p where p.room_code=_code and p.is_bot and not exists(select 1 from mortplash_private.quiz_answers a where a.room_code=_code and a.ordinal=r.active_matchup and a.player_id=p.id);
 end if;
 data:=jsonb_build_object('room',jsonb_build_object('code',r.code,'gameMode','quiz','phase',r.phase,'round',r.round,'maxRounds',3,'deadline',r.deadline,'theme',r.game_theme,'questionLanguage',r.question_language,'questionNumber',case when r.active_matchup is null then 0 else ((r.active_matchup-1)%5)+1 end,'questionCount',5,'questionOrdinal',coalesce(r.active_matchup,0),'flowMode',true,'remixMode',true,'resultKind',r.result_kind,'resultsStartedAt',r.results_started_at,'resultsRevealUntil',case when r.phase='results' then r.deadline else null end,'writeSeconds',duration/1000,'prompt',case when r.phase in ('write','results') then q.content->>'question' else null end,'aborted',coalesce((r.remix_data->>'aborted')::boolean,false)),
 'players',ps,'answers','[]'::jsonb,'matchups','[]'::jsonb,'roundWinners','[]'::jsonb,'serverTime',now_ms,'nextBotAt',wake,'isHost',coalesce(_host=r.host_user,false),'canStart',jsonb_array_length(ps)>=1,
 'me',case when me.id is null then null else jsonb_build_object('id',me.id,'nickname',me.nickname,'slot',me.slot,'avatarId',me.avatar_id,'answer',null,'vote',null,'canAnswer',r.phase='write' and my_choice is null) end,
 'stats',jsonb_build_object('players',jsonb_array_length(ps),'answers',n,'votes',0,'writers',jsonb_array_length(ps),'humans',(select count(*) from mortplash_private.players where room_code=_code and not is_bot),'bots',(select count(*) from mortplash_private.players where room_code=_code and is_bot),'manualBots',(select count(*) from mortplash_private.players where room_code=_code and is_bot and not is_auto_bot),'autoBots',0));
 if r.phase in ('write','results') then
  data:=data||jsonb_build_object('quiz',jsonb_build_object('ordinal',r.active_matchup,'options',(select jsonb_agg(q.content->'options'->v order by ord) from unnest(q.option_order) with ordinality as x(v,ord)),'selected',my_choice,'duration',duration/1000)||case when revealed then jsonb_build_object('correct',array_position(q.option_order,q.correct)-1,'explanation',q.content->>'explanation','counts',(select jsonb_agg((select count(*) from mortplash_private.quiz_answers a where a.room_code=_code and a.ordinal=r.active_matchup and a.choice=v) order by v) from generate_series(0,cardinality(q.option_order)-1) v)) else '{}'::jsonb end);
 end if;
 if r.phase='finished' then data:=data||jsonb_build_object('highscores',(select coalesce(jsonb_agg(jsonb_build_object('nickname',nickname,'avatarId',avatar_id,'score',score,'rounds',3,'players',participants,'achievedAt',achieved_at) order by score desc,achieved_at,profile),'[]') from (select * from mortplash_private.quiz_highscores order by score desc,achieved_at,profile limit 3) h));end if;
 return data;
end;$$;

-- Called only after the existing remix API verifies room membership or TV token.
create or replace function mortplash_private.quiz_action(_request jsonb,_host text,_token text,_screen boolean) returns jsonb language plpgsql set search_path='' as $$
#variable_conflict use_variable
declare code text:=upper(_request->>'code');act text:=_request->>'action';r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;q record;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;duration bigint;choice integer;aw integer;inserted integer;
begin
 select * into r from mortplash_private.rooms where rooms.code=code for update;
 select * into me from mortplash_private.players where room_code=code and not is_bot and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
 if r.game_mode<>'quiz' then return mortplash_private.error_response(409,'Not a quiz room.');end if;
 if act in ('screen_state','screen_start') then if not _screen then return mortplash_private.error_response(401,'Invalid TV link.');end if;
 elsif not coalesce(_host=r.host_user,false) and me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
 if act in ('start','screen_start') then
  if not(coalesce(_host=r.host_user,false) or (act='screen_start' and _screen)) then return mortplash_private.error_response(403,'Only the host can start.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has already started.');end if;
  if not exists(select 1 from mortplash_private.players where room_code=code) then return mortplash_private.error_response(400,'Join the room first.');end if;
  perform mortplash_private.quiz_start(code);
 elsif act='quiz_answer' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if r.phase<>'write' or now_ms>=r.deadline or coalesce(_request->>'ordinal','')<>r.active_matchup::text then return mortplash_private.error_response(409,'That question has ended.');end if;
  if coalesce(_request->>'choice','')!~'^[0-3]$' then return mortplash_private.error_response(400,'Choose an answer.');end if;
  choice:=(_request->>'choice')::integer;
  select s.option_order,b.correct into q from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=code and s.ordinal=r.active_matchup;
  if choice>=cardinality(q.option_order) then return mortplash_private.error_response(400,'Invalid answer.');end if;
  duration:=case when r.round=3 then 10000 else 20000 end;
  aw:=mortplash_private.quiz_award(q.option_order[choice+1]=q.correct,now_ms-(r.deadline-duration),duration,me.is_premium);
  insert into mortplash_private.quiz_answers values(code,r.active_matchup,me.id,choice,aw) on conflict do nothing;
  get diagnostics inserted=row_count;
  if inserted=0 then return mortplash_private.error_response(409,'Your answer was already submitted.');end if;
  perform mortplash_private.quiz_advance(code);
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
 elsif act in ('state','screen_state') then
  perform mortplash_private.quiz_advance(code);
  return jsonb_build_object('status',200,'data',mortplash_private.quiz_state(code,_host,_token,_screen));
 else return mortplash_private.error_response(400,'This action is not available in Quiz.');end if;
 return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'state',mortplash_private.quiz_state(code,_host,_token,_screen)));
end;$$;

-- Preserve the existing secured gateway and route only quiz rooms to the new engine.
do $patch$ declare d text;begin
 d:=pg_get_functiondef('mortplash_private.remix_api(jsonb,text)'::regprocedure);
 if strpos(d,'-- quiz-mode-routing')=0 then
  d:=replace(d,'response:=mortplash_private.question_flow_api(_request,_gateway_key);', 'response:=mortplash_private.question_flow_api(case when action=''create'' then _request||jsonb_build_object(''rounds'',3) else _request end,_gateway_key);');
  d:=replace(d,'set question_flow=true,party_flow=true,remix_flow=true where rooms.code=code;', 'set question_flow=true,party_flow=true,remix_flow=true,game_mode=case when _request->>''gameMode''=''quiz'' then ''quiz'' else ''classic'' end where rooms.code=code;');
  d:=replace(d,'''remix'',4)', '''remix'',4,''quiz'',1)');
  d:=replace(d,' -- traffic-noop',$route$
 -- quiz-mode-routing
 if action='set_game' then
  if not is_host then return mortplash_private.error_response(403,'Only the host can change games.');end if;
  if r.phase<>'lobby' or coalesce(_request->>'gameMode','') not in ('classic','quiz') then return mortplash_private.error_response(409,'Choose a game in the lobby.');end if;
  update mortplash_private.rooms set game_mode=_request->>'gameMode',max_rounds=3,game_theme='none' where rooms.code=code;
  perform mortplash_private.flow_sync_bot(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if r.game_mode='quiz' and action not in ('bots','language','avatar','screen_link','finish','suggest_word','word_admin','word_import','word_moderate','word_delete','remix_config') then
  return mortplash_private.quiz_action(_request,host_name,token,screen_ok);
 end if;
 -- traffic-noop$route$);
  if strpos(d,'-- quiz-mode-routing')=0 then raise exception 'Quiz route patch missing';end if;
  execute d;
 end if;
 d:=pg_get_functiondef('mortplash_private.remix_state(text,text,text,boolean)'::regprocedure);
 if strpos(d,'quiz_state(_code')=0 then
  d:=replace(d,'select * into r from mortplash_private.rooms where code=_code;','select * into r from mortplash_private.rooms where code=_code; if r.game_mode=''quiz'' then return mortplash_private.quiz_state(_code,_host,_token,_screen);end if;');
  d:=replace(d,'return s;','return jsonb_set(s,''{room,gameMode}'',''"classic"''::jsonb);');
  execute d;
 end if;
 d:=pg_get_functiondef('mortplash_private.remix_advance(text)'::regprocedure);
 if strpos(d,'quiz_advance(_code')=0 then
  d:=replace(d,'select * into r from mortplash_private.rooms where code=_code for update;','select * into r from mortplash_private.rooms where code=_code for update; if r.game_mode=''quiz'' then perform mortplash_private.quiz_advance(_code);return;end if;');execute d;
 end if;
 d:=pg_get_functiondef('mortplash_private.flow_sync_bot(text)'::regprocedure);
 if strpos(d,'r.game_mode')=0 then
  d:=replace(d,'if r.phase<>''lobby'' then return; end if;','if r.phase<>''lobby'' then return; end if; if r.game_mode=''quiz'' then delete from mortplash_private.players where room_code=_code and is_auto_bot;return;end if;');execute d;
 end if;
 d:=pg_get_functiondef('public.mortplash_web_api(jsonb,text,text,text)'::regprocedure);
 if strpos(d,'''quiz_answer''')=0 then
  d:=replace(d,'''join'',''start'',''screen_start'',''answer''','''join'',''start'',''screen_start'',''quiz_answer'',''set_game'',''answer''');execute d;
 end if;
end;$patch$;
revoke all on function mortplash_private.quiz_award(boolean,bigint,bigint,boolean),mortplash_private.quiz_start(text),mortplash_private.quiz_advance(text),mortplash_private.quiz_state(text,text,text,boolean),mortplash_private.quiz_action(jsonb,text,text,boolean) from public,anon,authenticated;
grant execute on function mortplash_private.quiz_award(boolean,bigint,bigint,boolean),mortplash_private.quiz_start(text),mortplash_private.quiz_advance(text),mortplash_private.quiz_state(text,text,text,boolean),mortplash_private.quiz_action(jsonb,text,text,boolean) to service_role;
