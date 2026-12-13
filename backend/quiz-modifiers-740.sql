-- Mortplash Quiz modifiers, opt-in per room. Old clients and existing games remain unchanged.
alter table mortplash_private.quiz_answers add column if not exists doubled boolean not null default false;
alter table mortplash_private.quiz_answers add column if not exists guess numeric;
alter table mortplash_private.quiz_answers add column if not exists correct_answer boolean not null default false;
alter table mortplash_private.quiz_answers add column if not exists streak integer not null default 0;
alter table mortplash_private.quiz_answers add column if not exists timed_out boolean not null default false;
alter table mortplash_private.quiz_answers drop constraint if exists quiz_answers_points_check;
alter table mortplash_private.quiz_answers add constraint quiz_answers_points_check check(points between -100000 and 100000);
create or replace function mortplash_private.quiz_mods(_v jsonb) returns jsonb language sql immutable set search_path='' as $$
 select coalesce(jsonb_agg(x order by x),'[]'::jsonb) from (select distinct x from jsonb_array_elements_text(case when jsonb_typeof(_v)='array' then _v else '[]'::jsonb end) x where x in ('double','mystery','closest','streak','underdog','gamble')) v;
$$;
create or replace function mortplash_private.quiz_kind(_data jsonb,_ordinal integer) returns text language sql immutable set search_path='' as $$
 select coalesce(_data->'specials'->>_ordinal::text,'normal');
$$;
create or replace function mortplash_private.quiz_prior(_code text,_player uuid,_ordinal integer) returns integer language sql stable set search_path='' as $$
 select coalesce(sum(points),0)::integer from mortplash_private.quiz_answers where room_code=_code and player_id=_player and ordinal<_ordinal;
$$;
create or replace function mortplash_private.quiz_streak(_code text,_player uuid,_ordinal integer) returns integer language sql stable set search_path='' as $$
 select coalesce((select streak from mortplash_private.quiz_answers where room_code=_code and player_id=_player and ordinal=_ordinal-1),0);
$$;
create or replace function mortplash_private.quiz_under(_code text,_player uuid,_ordinal integer) returns boolean language sql stable set search_path='' as $$
 select count(*)>1 and max(score)-min(score)>=1000 and min(score)=mortplash_private.quiz_prior(_code,_player,_ordinal) from (select mortplash_private.quiz_prior(_code,p.id,_ordinal) score from mortplash_private.players p where room_code=_code) s;
$$;
create or replace function mortplash_private.quiz_record(_code text,_ordinal integer,_player uuid,_choice integer,_guess numeric,_double boolean,_correct boolean,_base integer) returns boolean language plpgsql set search_path='' as $$
 declare r mortplash_private.rooms%rowtype;k text;mods jsonb;prior integer;run integer;gain integer;wager integer;inserted integer;
 begin
 select * into r from mortplash_private.rooms where code=_code;
 k:=mortplash_private.quiz_kind(r.remix_data,_ordinal);mods:=coalesce(r.remix_data->'quizMods','[]'::jsonb);
 prior:=mortplash_private.quiz_prior(_code,_player,_ordinal);
 run:=case when _correct then mortplash_private.quiz_streak(_code,_player,_ordinal)+1 else 0 end;
 gain:=case when _correct then _base else 0 end;
 if _double then gain:=case when _correct then _base*2 else -_base end;end if;
 if k='mystery' and _correct then gain:=gain*2;end if;
 if k='underdog' and _correct and mortplash_private.quiz_under(_code,_player,_ordinal) then gain:=gain+500;end if;
 if mods?'streak' and _correct then gain:=gain+case run when 3 then 100 when 5 then 250 else 0 end;end if;
 if k='gamble' then wager:=coalesce((r.remix_data->'wagers'->>_player::text)::integer,0);gain:=gain+case when _correct then wager else -wager end;end if;
 insert into mortplash_private.quiz_answers(room_code,ordinal,player_id,choice,points,doubled,guess,correct_answer,streak)
 values(_code,_ordinal,_player,_choice,greatest(-prior,gain),_double,_guess,_correct,run) on conflict do nothing;
 get diagnostics inserted=row_count;return inserted=1;
 end;$$;
create or replace function mortplash_private.quiz_settle(_code text,_ordinal integer) returns void language plpgsql set search_path='' as $$
 declare r mortplash_private.rooms%rowtype;k text;target numeric;p record;
 begin
 select * into r from mortplash_private.rooms where code=_code;
 k:=mortplash_private.quiz_kind(r.remix_data,_ordinal);
 if k='closest' then
  select (b.en->>'target')::numeric into target from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=_code and s.ordinal=_ordinal;
  update mortplash_private.quiz_answers a set points=case ranked.place when 1 then 300 when 2 then 200 when 3 then 100 else 0 end
  from (select player_id,rank() over(order by abs(guess-target)) place from mortplash_private.quiz_answers where room_code=_code and ordinal=_ordinal and guess is not null) ranked
  where a.room_code=_code and a.ordinal=_ordinal and a.player_id=ranked.player_id;
 elsif k='gamble' then
  for p in select id from mortplash_private.players where room_code=_code and not exists(select 1 from mortplash_private.quiz_answers a where a.room_code=_code and a.ordinal=_ordinal and a.player_id=players.id) loop
   perform mortplash_private.quiz_record(_code,_ordinal,p.id,0,null,false,false,0);
   update mortplash_private.quiz_answers set timed_out=true where room_code=_code and ordinal=_ordinal and player_id=p.id;
  end loop;
 end if;
 end;$$;

insert into mortplash_private.quiz_questions(id,category,en,nb,correct) values
('closest-740-seconds-day','closest','{"question":"How many seconds are in a 24-hour day?","explanation":"24 × 60 × 60 = 86,400.","options":["Estimate"],"target":86400}'::jsonb,'{"question":"Hvor mange sekunder er det i et døgn på 24 timer?","explanation":"24 × 60 × 60 = 86 400.","options":["Estimate"],"target":86400}'::jsonb,0),
('closest-740-chess','closest','{"question":"How many squares are on a standard chessboard?","explanation":"The board is eight by eight.","options":["Estimate"],"target":64}'::jsonb,'{"question":"Hvor mange ruter er det på et vanlig sjakkbrett?","explanation":"Brettet er åtte ganger åtte.","options":["Estimate"],"target":64}'::jsonb,0),
('closest-740-week-minutes','closest','{"question":"How many minutes are in seven days?","explanation":"7 × 24 × 60 = 10,080.","options":["Estimate"],"target":10080}'::jsonb,'{"question":"Hvor mange minutter er det i sju døgn?","explanation":"7 × 24 × 60 = 10 080.","options":["Estimate"],"target":10080}'::jsonb,0),
('closest-740-cube','closest','{"question":"How many edges does a cube have?","explanation":"A cube has 12 edges.","options":["Estimate"],"target":12}'::jsonb,'{"question":"Hvor mange kanter har en kube?","explanation":"En kube har 12 kanter.","options":["Estimate"],"target":12}'::jsonb,0),
('closest-740-deck','closest','{"question":"How many cards are in a standard deck without jokers?","explanation":"Four suits of thirteen cards make 52.","options":["Estimate"],"target":52}'::jsonb,'{"question":"Hvor mange kort er det i en vanlig kortstokk uten jokere?","explanation":"Fire farger med tretten kort gir 52.","options":["Estimate"],"target":52}'::jsonb,0),
('closest-740-century-hours','closest','{"question":"How many hours are in 100 years of exactly 365 days each?","explanation":"100 × 365 × 24 = 876,000.","options":["Estimate"],"target":876000}'::jsonb,'{"question":"Hvor mange timer er det i 100 år med nøyaktig 365 døgn hver?","explanation":"100 × 365 × 24 = 876 000.","options":["Estimate"],"target":876000}'::jsonb,0),
('closest-740-mara','closest','{"question":"How many metres long is an official marathon?","explanation":"The standard distance is 42.195 kilometres.","options":["Estimate"],"target":42195}'::jsonb,'{"question":"Hvor mange meter er et offisielt maratonløp?","explanation":"Standarddistansen er 42,195 kilometer.","options":["Estimate"],"target":42195}'::jsonb,0),
('closest-740-octagon','closest','{"question":"What is the sum of the interior angles of an octagon, in degrees?","explanation":"(8 − 2) × 180 = 1,080 degrees.","options":["Estimate"],"target":1080}'::jsonb,'{"question":"Hvor mange grader er summen av de indre vinklene i en åttekant?","explanation":"(8 − 2) × 180 = 1 080 grader.","options":["Estimate"],"target":1080}'::jsonb,0),
('closest-740-speedlight','closest','{"question":"What is the speed of light in vacuum, in metres per second?","explanation":"The SI defines it as exactly 299,792,458 m/s.","options":["Estimate"],"target":299792458}'::jsonb,'{"question":"Hva er lyshastigheten i vakuum, målt i meter per sekund?","explanation":"SI definerer den til nøyaktig 299 792 458 m/s.","options":["Estimate"],"target":299792458}'::jsonb,0),
('closest-740-centimetres','closest','{"question":"How many centimetres are in a kilometre?","explanation":"1,000 metres × 100 centimetres = 100,000.","options":["Estimate"],"target":100000}'::jsonb,'{"question":"Hvor mange centimeter er det i en kilometer?","explanation":"1 000 meter × 100 centimeter = 100 000.","options":["Estimate"],"target":100000}'::jsonb,0),
('closest-740-minute-year','closest','{"question":"How many minutes are in a year of exactly 365 days?","explanation":"365 × 24 × 60 = 525,600.","options":["Estimate"],"target":525600}'::jsonb,'{"question":"Hvor mange minutter er det i et år på nøyaktig 365 døgn?","explanation":"365 × 24 × 60 = 525 600.","options":["Estimate"],"target":525600}'::jsonb,0),
('closest-740-dice','closest','{"question":"What is the sum of the dots on all six faces of one ordinary die?","explanation":"1 + 2 + 3 + 4 + 5 + 6 = 21.","options":["Estimate"],"target":21}'::jsonb,'{"question":"Hva er summen av prikkene på alle seks sidene av én vanlig terning?","explanation":"1 + 2 + 3 + 4 + 5 + 6 = 21.","options":["Estimate"],"target":21}'::jsonb,0)
on conflict(id) do nothing;

CREATE OR REPLACE FUNCTION mortplash_private.quiz_start(_code text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare mods jsonb;specials jsonb:='{}';closest_id text;closest_ord integer;host_name text;requested_theme text;theme text;cat text;i integer;idx integer:=0;q record;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select host_user,game_theme,mortplash_private.quiz_mods(remix_data->'quizMods') into host_name,requested_theme,mods from mortplash_private.rooms where code=_code;
 perform pg_advisory_xact_lock(hashtextextended(host_name,731));
 select eligible.category into theme from (select category from mortplash_private.quiz_questions where category~'^t([0-9]|1[0-8]|20)$' group by category having count(distinct mortplash_private.rotation_key(en->>'question'))>=5) eligible
 left join mortplash_private.question_history h on h.host_user=host_name and h.pool='quiz_theme' and h.item_key=eligible.category
 order by (eligible.category=requested_theme) desc,
 exists(select 1 from mortplash_private.rooms r where r.host_user=host_name and r.code<>_code and r.game_mode='quiz' and r.phase not in ('lobby','finished') and r.remix_data->>'quizTheme'=eligible.category),
 h.last_seen_at nulls first,random() limit 1;
 if theme is null then raise exception 'Quiz content is missing';end if;
 delete from mortplash_private.quiz_schedule where room_code=_code;
 foreach cat in array array['general',theme,'truth'] loop
  i:=0;
  for q in
   select candidate.id,candidate.n from (
    select distinct on (mortplash_private.rotation_key(b.en->>'question')) b.id,jsonb_array_length(b.en->'options') as n,mortplash_private.rotation_key(b.en->>'question') as key
    from mortplash_private.quiz_questions b where b.category=cat
    order by mortplash_private.rotation_key(b.en->>'question'),random()
   ) candidate left join mortplash_private.question_history h on h.host_user=host_name and h.pool='quiz' and h.item_key=candidate.key
   order by exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id join mortplash_private.rooms r on r.code=s.room_code
    where r.host_user=host_name and (r.code=_code or (r.game_mode='quiz' and r.phase not in ('lobby','finished'))) and mortplash_private.rotation_key(b.en->>'question')=candidate.key),
    h.last_seen_at nulls first,random() limit 5 loop
   i:=i+1;idx:=idx+1;
   insert into mortplash_private.quiz_schedule values(_code,idx,q.id,case when cat='truth' then array[0,1] else array(select v from generate_series(0,q.n-1) v order by random()) end);
  end loop;
  if i<>5 then raise exception 'Not enough quiz questions';end if;
 end loop;
 if mods?'mystery' then specials:=specials||jsonb_build_object((7+floor(random()*2)::integer)::text,'mystery');end if;
 if mods?'closest' then
  closest_ord:=9+floor(random()*2)::integer;
  select b.id into closest_id from mortplash_private.quiz_questions b left join mortplash_private.question_history h on h.host_user=host_name and h.pool='quiz' and h.item_key=mortplash_private.rotation_key(b.en->>'question') where b.category='closest' order by h.last_seen_at nulls first,random() limit 1;
  if closest_id is not null then update mortplash_private.quiz_schedule set question_id=closest_id,option_order=array[0] where room_code=_code and ordinal=closest_ord;specials:=specials||jsonb_build_object(closest_ord::text,'closest');end if;
 end if;
 if mods?'underdog' then specials:=specials||jsonb_build_object((12+floor(random()*2)::integer)::text,'underdog');end if;
 if mods?'gamble' then specials:=specials||jsonb_build_object('15','gamble');end if;
 update mortplash_private.rooms set round=1,active_matchup=1,game_theme='none',max_rounds=3,phase='theme_roll',deadline=now_ms+5000,result_kind=null,remix_data=jsonb_build_object('quizTheme',theme,'quizMods',mods,'specials',specials,'wagers','{}'::jsonb) where code=_code;
end;$function$;

CREATE OR REPLACE FUNCTION mortplash_private.quiz_action(_request jsonb, _host text, _token text, _screen boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare code text:=upper(_request->>'code');act text:=_request->>'action';r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;q record;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;duration bigint;choice integer;aw integer;inserted integer;k text;mods jsonb;guess_value numeric;doubling boolean;wager integer;is_correct boolean;
begin
 select * into r from mortplash_private.rooms where rooms.code=code for update;
 select * into me from mortplash_private.players where room_code=code and not is_bot and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
 if r.game_mode<>'quiz' then return mortplash_private.error_response(409,'Not a quiz room.');end if;
 if act in ('screen_state','screen_start') then if not _screen then return mortplash_private.error_response(401,'Invalid TV link.');end if;
 elsif not coalesce(_host=r.host_user,false) and me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
 mods:=mortplash_private.quiz_mods(r.remix_data->'quizMods');k:=mortplash_private.quiz_kind(r.remix_data,r.active_matchup);
 if act='quiz_modifiers' then
  if not coalesce(_host=r.host_user,false) then return mortplash_private.error_response(403,'Only the host can change modifiers.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'Modifiers can only change in the lobby.');end if;
  if jsonb_typeof(_request->'modifiers') is distinct from 'array' or jsonb_array_length(_request->'modifiers')>6 then return mortplash_private.error_response(400,'Invalid modifiers.');end if;
  update mortplash_private.rooms set remix_data=coalesce(remix_data,'{}'::jsonb)||jsonb_build_object('quizMods',mortplash_private.quiz_mods(_request->'modifiers')) where rooms.code=code;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
 elsif act='quiz_wager' then
  if me.id is null or r.phase<>'setup' or k<>'gamble' or now_ms>=r.deadline or _request->>'ordinal' is distinct from '15' then return mortplash_private.error_response(409,'The wager window has closed.');end if;
  if coalesce(_request->>'wager','')!~'^[0-9]{1,6}$' then return mortplash_private.error_response(400,'Choose a valid wager.');end if;
  wager:=(_request->>'wager')::integer;
  if wager>floor(mortplash_private.quiz_prior(code,me.id,15)*.30) then return mortplash_private.error_response(400,'Wager exceeds 30% of your score.');end if;
  if coalesce(r.remix_data->'wagers','{}')?me.id::text then return mortplash_private.error_response(409,'Your wager is locked.');end if;
  update mortplash_private.rooms set remix_data=jsonb_set(remix_data,array['wagers',me.id::text],to_jsonb(wager)) where rooms.code=code;
  perform mortplash_private.quiz_advance(code);perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
 elsif act in ('start','screen_start') then
  if not(coalesce(_host=r.host_user,false) or (act='screen_start' and _screen)) then return mortplash_private.error_response(403,'Only the host can start.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has already started.');end if;
  if not exists(select 1 from mortplash_private.players where room_code=code) then return mortplash_private.error_response(400,'Join the room first.');end if;
  perform mortplash_private.quiz_start(code);
 elsif act='quiz_answer' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if r.phase<>'write' or now_ms>=r.deadline or coalesce(_request->>'ordinal','')<>r.active_matchup::text then return mortplash_private.error_response(409,'That question has ended.');end if;
  select s.option_order,b.correct into q from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=code and s.ordinal=r.active_matchup;
  duration:=case when r.round=3 then 10000 else 20000 end;
  doubling:=coalesce(_request->>'double','false')='true';
  if doubling and (not mods?'double' or k<>'normal' or exists(select 1 from mortplash_private.quiz_answers where room_code=code and player_id=me.id and doubled)) then return mortplash_private.error_response(409,'Double or Nothing is unavailable.');end if;
  if k='closest' then
   if coalesce(_request->>'guess','')!~'^[0-9]{1,10}(\.[0-9]{1,3})?$' then return mortplash_private.error_response(400,'Enter a valid non-negative number.');end if;
   guess_value:=(_request->>'guess')::numeric;choice:=0;is_correct:=false;aw:=0;
  else
   if coalesce(_request->>'choice','')!~'^[0-3]$' then return mortplash_private.error_response(400,'Choose an answer.');end if;
   choice:=(_request->>'choice')::integer;
   if choice>=cardinality(q.option_order) then return mortplash_private.error_response(400,'Invalid answer.');end if;
   is_correct:=q.option_order[choice+1]=q.correct;aw:=mortplash_private.quiz_award(true,now_ms-(r.deadline-duration),duration,me.is_premium);
  end if;
  if not mortplash_private.quiz_record(code,r.active_matchup,me.id,choice,guess_value,doubling,is_correct,aw) then return mortplash_private.error_response(409,'Your answer was already submitted.');end if;
  perform mortplash_private.quiz_advance(code);
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
 elsif act in ('state','screen_state') then
  perform mortplash_private.quiz_advance(code);
  return jsonb_build_object('status',200,'data',mortplash_private.quiz_state(code,_host,_token,_screen));
 else return mortplash_private.error_response(400,'This action is not available in Quiz.');end if;
 return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'state',mortplash_private.quiz_state(code,_host,_token,_screen)));
end;$function$;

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
  if r.deadline<=now_ms or not exists(select 1 from mortplash_private.players p where p.room_code=_code and not p.is_bot and not coalesce(r.remix_data->'wagers','{}')?p.id::text) then
   for bot in select p.* from mortplash_private.players p where p.room_code=_code and p.is_bot loop
    update mortplash_private.rooms set remix_data=jsonb_set(remix_data,array['wagers',bot.id::text],to_jsonb(floor(mortplash_private.quiz_prior(_code,bot.id,15)*(.05+random()*.25))::integer)) where code=_code;
   end loop;
   update mortplash_private.rooms set phase='write',deadline=now_ms+duration where code=_code;
  end if;
  return;
 elsif r.phase='write' then
  select s.option_order,b.correct,b.en->>'target' as target into q from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id where s.room_code=_code and s.ordinal=r.active_matchup;
  right_choice:=array_position(q.option_order,q.correct)-1;
  for bot in select player.* from mortplash_private.players player where player.room_code=_code and player.is_bot and not exists(select 1 from mortplash_private.quiz_answers a where a.room_code=_code and a.ordinal=r.active_matchup and a.player_id=player.id) loop
   bot_delay:=1800+(bot.slot*1379+r.active_matchup*997)% (duration-2500);
   if now_ms>=r.deadline-duration+bot_delay then
    if k='closest' then
     target:=q.target::numeric;estimate:=greatest(0,round(target*(.45+random()*1.1),2));perform mortplash_private.quiz_record(_code,r.active_matchup,bot.id,0,estimate,false,false,0);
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
  select min(r.deadline-duration+1800+(p.slot*1379+r.active_matchup*997)%(duration-2500)) into wake from mortplash_private.players p where p.room_code=_code and p.is_bot and not exists(select 1 from mortplash_private.quiz_answers a where a.room_code=_code and a.ordinal=r.active_matchup and a.player_id=p.id);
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

CREATE OR REPLACE FUNCTION mortplash_private.remix_api(_request jsonb, _gateway_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare
 action text:=_request->>'action';code text:=upper(coalesce(_request->>'code',''));
 host_name text:=nullif(_request->>'host','');token text:=coalesce(_request->>'playerToken','');
 r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;
 is_host boolean;screen_ok boolean;vip uuid;mid uuid;own_mid uuid;answer_id uuid;
 response jsonb;cfg jsonb;body text;k text;w text;rowid uuid;ids jsonb;sc mortplash_private.remix_mini_scores%rowtype;elapsed bigint;pos numeric;target numeric;quality numeric;award integer;lim integer;n integer;requested integer;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 if _gateway_key is null or length(_gateway_key)<>64 or not exists(select 1 from mortplash_private.settings where key='gateway_sha256' and value=encode(extensions.digest(_gateway_key,'sha256'),'hex')) then return mortplash_private.error_response(401,'Unauthorized request.');end if;
 if action in ('session','create') then
  response:=mortplash_private.question_flow_api(case when action='create' then _request||jsonb_build_object('rounds',3) else _request end,_gateway_key);
  if action='create' and response->>'status'='200' then
   code:=response->'data'->>'code';update mortplash_private.rooms set question_flow=true,party_flow=true,remix_flow=true,game_mode=case when _request->>'gameMode'='quiz' then 'quiz' else 'classic' end,remix_data=coalesce(remix_data,'{}')||jsonb_build_object('quizMods',mortplash_private.quiz_mods(_request->'quizMods')) where rooms.code=code;
   perform mortplash_private.flow_sync_bot(code);
  end if;
  if action='session' and response->>'status'='200' then response:=jsonb_set(response,'{data}',response->'data'||jsonb_build_object('capabilities',jsonb_build_object('remix',4,'quiz',1)));end if;
  return response;
 end if;
 if code!~'^[A-Z]{4}$' then return mortplash_private.error_response(400,'Enter the four-letter room code.');end if;
 select * into r from mortplash_private.rooms room where room.code=code for update;
 if not found then return mortplash_private.error_response(404,'Room not found. Check the code and try again.');end if;
 if r.created_at<now_ms-86400000 then return mortplash_private.error_response(410,'This room has expired. Ask the host to create a new one.');end if;
 is_host:=coalesce(host_name=r.host_user,false);
 screen_ok:=r.screen_token_hash is not null and r.screen_token_hash=encode(extensions.digest(coalesce(_request->>'screenToken',''),'sha256'),'hex');
 select * into me from mortplash_private.players p where p.room_code=code and p.token_hash=encode(extensions.digest(token,'sha256'),'hex') and not p.is_bot;
 if action='join' then
  if me.id is null and r.phase='lobby' and (select count(*) from mortplash_private.players p where p.room_code=code)>=12 then
   delete from mortplash_private.players p where p.room_code=code and p.is_auto_bot;
  end if;
  response:=mortplash_private.question_flow_api(case when action='create' then _request||jsonb_build_object('rounds',3) else _request end,_gateway_key);
  perform mortplash_private.flow_sync_bot(code);return response;
 end if;
 if action in ('screen_state','screen_start') then
  if not screen_ok then return mortplash_private.error_response(401,'This TV link is invalid. Ask the host to share a new TV link.');end if;
 elsif not is_host and me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;

 -- quiz-mode-routing
 if action='set_game' then
  if not is_host then return mortplash_private.error_response(403,'Only the host can change games.');end if;
  if r.phase<>'lobby' or coalesce(_request->>'gameMode','') not in ('classic','quiz') then return mortplash_private.error_response(409,'Choose a game in the lobby.');end if;
  update mortplash_private.rooms set game_mode=_request->>'gameMode',max_rounds=3,game_theme='none',remix_data=coalesce(remix_data,'{}')||jsonb_build_object('quizMods',mortplash_private.quiz_mods(_request->'quizMods')) where rooms.code=code;
  perform mortplash_private.flow_sync_bot(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if r.game_mode='quiz' and action not in ('bots','language','avatar','screen_link','finish','suggest_word','word_admin','word_import','word_moderate','word_delete','remix_config') then
  return mortplash_private.quiz_action(_request,host_name,token,screen_ok);
 end if;
 -- traffic-noop
if r.phase='lobby' and not (r.question_flow and r.party_flow and r.remix_flow) then update mortplash_private.rooms room set question_flow=true,party_flow=true,remix_flow=true where room.code=code;end if;
 if action='bots' then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'Bots can only be changed in the lobby.');end if;
  if jsonb_typeof(_request->'count') is distinct from 'number' or (_request->>'count')::numeric not between 0 and 12 or (_request->>'count')::numeric<>trunc((_request->>'count')::numeric) then return mortplash_private.error_response(400,'Choose between 0 and 12 bots.');end if;
  requested:=(_request->>'count')::numeric::integer;
  select count(*) into n from mortplash_private.players p where p.room_code=code and not p.is_bot;
  if n+requested>12 then return mortplash_private.error_response(409,'There is not enough room for that many bots.');end if;
  delete from mortplash_private.players p where p.room_code=code and p.is_auto_bot;
  perform mortplash_private.configure_bots(code,requested);perform mortplash_private.flow_sync_bot(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;

 -- owner-cancel: do not advance a due final or apply the normal reveal lock.
 if action='finish' then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  update mortplash_private.rooms room set phase='finished',deadline=null,remix_data=remix_data||jsonb_build_object('aborted',true) where room.code=code;
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action in ('language','avatar','screen_link') then return mortplash_private.classic_matchup_api(_request,_gateway_key);end if;
 
 -- traffic-mini: lease is advisory; scoring/authentication remains authoritative.
 if action in ('state','screen_state') and r.phase='mini' and _request->>'miniOnly'='true' then
  if r.sync_until<now_ms or r.sync_driver=left(coalesce(_request->>'syncClient',''),64) or (action='screen_state' and not r.sync_tv) then
   update mortplash_private.rooms room set sync_driver=left(coalesce(_request->>'syncClient',''),64),sync_tv=(action='screen_state'),sync_until=now_ms+4500 where room.code=code;
   perform mortplash_private.remix_advance(code);
  end if;
  select * into r from mortplash_private.rooms room where room.code=code;
  if r.phase='mini' then
   return jsonb_build_object('status',200,'data',jsonb_build_object('miniDelta',true,'round',r.round,'serverTime',now_ms,
    'syncDriver',r.sync_driver=left(coalesce(_request->>'syncClient',''),64),
    'mini',jsonb_build_object('kind',r.remix_data->>'mini','start',r.remix_data->'miniStart','seed',r.remix_data->'miniSeed','cap',300,'winner',r.remix_data->'miniWinner',
    'scores',(select coalesce(jsonb_agg(jsonb_build_object('id',player_id,'points',points,'step',step,'streak',streak)),'[]') from mortplash_private.remix_mini_scores where room_code=code))));
  end if;
 else
  perform mortplash_private.remix_advance(code);select * into r from mortplash_private.rooms room where room.code=code;
 end if;
 
 vip:=r.vip_player_id;
 select m.id into mid from mortplash_private.party_matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
 own_mid:=null;
 k:=r.remix_data->>'kind';
 if action='suggest_word' then
  if me.id is null then return mortplash_private.error_response(403,'Join as a player to suggest a word.');end if;
  body:=btrim(coalesce(_request->>'content',''));
  if char_length(body) not between 1 and 80 or coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') then return mortplash_private.error_response(400,'Choose a category, language and a word or phrase of up to 80 characters.');end if;
  if (select count(*) from mortplash_private.remix_words where submitter=me.id and created_at>now_ms-3600000)>=20 or (select count(*) from mortplash_private.remix_words where room_code=code and status='pending')>=200 then return mortplash_private.error_response(429,'The suggestion box is full for now.');end if;
  if exists(select 1 from mortplash_private.remix_words where owner=r.host_user and language=_request->>'language' and lower(content)=lower(body) and status<>'dismissed') then return mortplash_private.error_response(409,'That suggestion is already in the box.');end if;
  insert into mortplash_private.remix_words(owner,room_code,submitter,nickname,category,language,content) values(r.host_user,code,me.id,me.nickname,_request->>'category',_request->>'language',body);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action in ('word_admin','word_import','word_moderate','word_delete','remix_config') then
  if not is_host then return mortplash_private.error_response(403,'Only the host can edit the word bank.');end if;
  insert into mortplash_private.remix_settings(owner) values(r.host_user) on conflict do nothing;
  if action='word_admin' then
   return jsonb_build_object('status',200,'data',jsonb_build_object('config',(select config from mortplash_private.remix_settings where owner=r.host_user),'words',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'content',content,'category',category,'language',language,'nickname',nickname,'status',status) order by created_at desc),'[]') from mortplash_private.remix_words where owner=r.host_user and status<>'dismissed')));
  elsif action='word_import' then
   if coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') or char_length(coalesce(_request->>'content',''))>20000 then return mortplash_private.error_response(400,'Invalid word list.');end if;
   for body in select distinct btrim(v) from regexp_split_to_table(coalesce(_request->>'content',''),E'\n') v where char_length(btrim(v)) between 1 and 80 limit 200 loop
    if not exists(select 1 from mortplash_private.remix_words where owner=r.host_user and language=_request->>'language' and lower(content)=lower(body) and status='accepted') then insert into mortplash_private.remix_words(owner,nickname,category,language,content,status) values(r.host_user,r.host_user,_request->>'category',_request->>'language',body,'accepted');end if;
   end loop;
  elsif action='word_moderate' then
   ids:=_request->'ids';
   if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids)>200 or coalesce(_request->>'status','') not in ('accepted','dismissed') then return mortplash_private.error_response(400,'Invalid selection.');end if;
   body:=nullif(btrim(_request->>'content'),'');
   if body is not null and (jsonb_array_length(ids)<>1 or char_length(body)>80) then return mortplash_private.error_response(400,'Edit one suggestion at a time.');end if;
   update mortplash_private.remix_words set status=_request->>'status',content=coalesce(body,content) where owner=r.host_user and ids?id::text;
  elsif action='word_delete' then
   delete from mortplash_private.remix_words where owner=r.host_user and coalesce(_request->'ids','[]')?id::text;
  else
   cfg:=_request->'config';
   if jsonb_typeof(cfg) is distinct from 'object' or jsonb_typeof(cfg->'bots') is distinct from 'boolean' or jsonb_typeof(cfg->'questions') is distinct from 'boolean' or coalesce(cfg->>'frequency','') not in ('occasional','often') or jsonb_typeof(cfg->'specials') is distinct from 'array' then return mortplash_private.error_response(400,'Invalid settings.');end if;
   if exists(select 1 from jsonb_array_elements_text(cfg->'specials') v where v not in ('all','rewrite','partners','smuggle','comeback','reverse')) then return mortplash_private.error_response(400,'Invalid special round.');end if;
   update mortplash_private.remix_settings set config=config||jsonb_build_object('bots',cfg->'bots','questions',cfg->'questions','frequency',cfg->'frequency','specials',cfg->'specials') where owner=r.host_user;
  end if;
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='setup' then
  if me.id is null or r.phase<>'setup' or coalesce(_request->>'expectedRound','')<>r.round::text or (k='comeback' and me.id::text is distinct from r.remix_data->>'trailer') then return mortplash_private.error_response(409,'This setup is not available.');end if;
  body:=btrim(coalesce(_request->>'content',''));
  if char_length(body) not between 1 and 180 then return mortplash_private.error_response(400,'Write up to 180 characters.');end if;
  if coalesce(r.remix_data->'setups','{}')?me.id::text then return mortplash_private.error_response(409,'Already submitted.');end if;
  update mortplash_private.rooms set remix_data=jsonb_set(remix_data,array['setups',me.id::text],to_jsonb(body)) where rooms.code=code;
  perform mortplash_private.remix_advance(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='shortlist' then
  if me.id is null or r.phase<>'shortlist' or me.id::text is distinct from r.remix_data->>'trailer' or coalesce(_request->>'expectedRound','')<>r.round::text then return mortplash_private.error_response(409,'Only the comeback player picks the finalists.');end if;
  ids:=_request->'ids';
  if jsonb_typeof(ids) is distinct from 'array' then return mortplash_private.error_response(400,'Pick two different answers.');end if;
  if jsonb_array_length(ids)<>2 or ids->>0=ids->>1 or (select count(*) from mortplash_private.party_answers where matchup_id=mid and ids?id::text)<>2 then return mortplash_private.error_response(400,'Pick two different answers.');end if;
  update mortplash_private.party_matchups set context=context||jsonb_build_object('finalists',ids) where id=mid;
  perform mortplash_private.remix_open(code,1);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='mini_attempt' then
  if me.id is null or r.phase<>'mini' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'minigame','') is distinct from r.remix_data->>'mini' then return mortplash_private.error_response(409,'The minigame has ended.');end if;
  select * into sc from mortplash_private.remix_mini_scores where room_code=code and player_id=me.id for update;
  if coalesce(_request->>'step','')<>sc.step::text or now_ms-sc.last_at<700 then return mortplash_private.error_response(409,'Wait for the next attempt.');end if;
  if jsonb_typeof(_request->'elapsed') is distinct from 'number' or abs((_request->>'elapsed')::numeric-(now_ms-(r.remix_data->>'miniStart')::bigint))>600 then return mortplash_private.error_response(400,'Refresh your game clock.');end if;
  elapsed:=(_request->>'elapsed')::numeric::bigint;
  if elapsed<0 or now_ms<(r.remix_data->>'miniStart')::bigint then return mortplash_private.error_response(409,'Get ready! The race starts after the countdown.');end if;
  target:=25+((r.remix_data->>'miniSeed')::integer+sc.step*17)%51;
  if r.remix_data->>'mini'='cat' then quality:=case when coalesce(_request->>'zone','')=(((r.remix_data->>'miniSeed')::integer+sc.step*7)%3)::text then 0 else 100 end;
  elsif r.remix_data->>'mini'='milk' then
   if jsonb_typeof(_request->'hold') is distinct from 'number' or (_request->>'hold')::numeric not between 0 and least(4000,now_ms-greatest(sc.last_at,(r.remix_data->>'miniStart')::bigint)+600) then return mortplash_private.error_response(400,'Invalid pour.');end if;
   pos:=least(115,(_request->>'hold')::numeric/(14+((r.remix_data->>'miniSeed')::integer+sc.step)%9));quality:=abs(pos-target);
  else pos:=50+48*sin((elapsed+(r.remix_data->>'miniSeed')::integer*13)::numeric/(360+((r.remix_data->>'miniSeed')::integer+sc.step*31)%360));quality:=abs(pos-target);end if;
  award:=case when quality<=5 then 30 when quality<=12 then 20 when quality<=20 then 10 else 0 end;
  if award>0 and sc.streak>=3 then award:=least(30,award+10);end if;
  update mortplash_private.remix_mini_scores set points=least(300,points+award),step=step+1,streak=case when award>0 then streak+1 else 0 end,last_at=now_ms where room_code=code and player_id=me.id returning * into sc;
  if sc.points=300 then update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('miniWinner',me.id) where rooms.code=code;perform mortplash_private.remix_mini_end(code);end if;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
  return jsonb_build_object('status',200,'data',jsonb_build_object('points',sc.points,'step',sc.step,'streak',sc.streak,'award',award));
 end if;

 if action='state' then return jsonb_build_object('status',200,'data',mortplash_private.remix_state(code,host_name,token,false));end if;
 if action='screen_state' then return jsonb_build_object('status',200,'data',mortplash_private.remix_state(code,null,'',true));end if;
 if action in ('start','screen_start') then
  if not (is_host or me.id=vip or (action='screen_start' and screen_ok)) then return mortplash_private.error_response(403,'Only the first human player or host can start.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has already started.');end if;
  select count(*) into n from mortplash_private.players p where p.room_code=code;
  if n<4 then return mortplash_private.error_response(400,'You need at least four players so every matchup has voters.');end if;

  update mortplash_private.rooms set game_theme=case when r.game_theme<>'none' then r.game_theme else mortplash_private.draw_theme(r.host_user) end,phase='theme_roll',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+18000 where rooms.code=code;

 elsif action='answer' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if r.phase<>'write' or coalesce(_request->>'expectedRound','')<>r.round::text then return mortplash_private.error_response(409,'That question has ended. Refresh the game and try again.');end if;
  begin own_mid:=(_request->>'matchupId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid task.');end;
  if not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=own_mid and w.room_code=code and w.round=r.round and w.player_id=me.id) then return mortplash_private.error_response(403,'That is not your task.');end if;
  if jsonb_typeof(_request->'lines') is distinct from 'array' then return mortplash_private.error_response(400,'Enter every answer.');end if;
  if jsonb_array_length(_request->'lines')<>(case when r.round=r.max_rounds then 3 else 1 end) or exists(select 1 from jsonb_array_elements(_request->'lines') x where jsonb_typeof(x)<>'string' or char_length(btrim(x#>>'{}')) not between 1 and (case when r.round=r.max_rounds then 60 else 180 end)) then return mortplash_private.error_response(400,'Enter every answer within the character limit.');end if;
  select secret into w from mortplash_private.party_writers where matchup_id=own_mid and player_id=me.id;
  if w is not null and not mortplash_private.remix_contains(_request->'lines'->>0,w) then return mortplash_private.error_response(400,case when r.question_language='nb' then 'Husk det hemmelige ordet: ' else 'Include your secret word: ' end||w);end if;
  insert into mortplash_private.party_answers(room_code,round,player_id,lines,matchup_id) values(code,r.round,me.id,(select jsonb_agg(btrim(x)) from jsonb_array_elements_text(_request->'lines') x),own_mid) on conflict(matchup_id,player_id) do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Your answer was already submitted.');end if;
  perform mortplash_private.remix_advance(code);
 elsif action='vote' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if mid is null or r.phase<>'vote' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','')<>mid::text then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');end if;
  if (k not in ('all','reverse','comeback','partners') and exists(select 1 from mortplash_private.party_writers where matchup_id=mid and player_id=me.id)) or (k='comeback' and me.id::text=r.remix_data->>'trailer') then return mortplash_private.error_response(403,'You cannot vote in this matchup.');end if;
  begin answer_id:=(_request->>'answerId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid answer.');end;
  if not exists(select 1 from mortplash_private.party_answers a join mortplash_private.party_matchups m on m.id=a.matchup_id where a.id=answer_id and a.matchup_id=mid and a.player_id<>me.id and not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=a.player_id and w.partner=me.id) and (not(m.context?'finalists') or m.context->'finalists'?a.id::text)) then return mortplash_private.error_response(400,'Choose another player’s answer.');end if;
  lim:=case when k in ('all','reverse') then 2 else 1 end;
  if (select count(*) from mortplash_private.remix_votes where matchup_id=mid and voter_id=me.id)>=lim then return mortplash_private.error_response(409,'Your votes are already in.');end if;
  insert into mortplash_private.remix_votes values(mid,me.id,answer_id) on conflict do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Choose a different favourite.');end if;
  perform mortplash_private.remix_advance(code);
 elsif action='bonus' then return mortplash_private.error_response(409,'Minigames now have their own shared break.');
 elsif action in ('open_vote','reveal','finish','next') then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  if r.phase in ('results','mini_results') then return mortplash_private.error_response(409,'Round results are shown for at least 10 seconds.');end if;
  if action='finish' then update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
  elsif coalesce(_request->>'expectedRound','')<>r.round::text or (action in ('open_vote','reveal') and coalesce(_request->>'matchupId','')<>mid::text) then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
  elsif action='open_vote' and r.phase='write' then perform mortplash_private.remix_open(code,1);
  elsif action='reveal' and r.phase='vote' then perform mortplash_private.flow_reveal(code,'question');
  else return mortplash_private.error_response(409,'The game advances automatically.');end if;
 else return mortplash_private.error_response(400,'Unknown action.');end if;
 perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
 return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
end;
$function$;
revoke all on function mortplash_private.quiz_mods(jsonb),mortplash_private.quiz_kind(jsonb,integer),mortplash_private.quiz_prior(text,uuid,integer),mortplash_private.quiz_streak(text,uuid,integer),mortplash_private.quiz_under(text,uuid,integer),mortplash_private.quiz_record(text,integer,uuid,integer,numeric,boolean,boolean,integer),mortplash_private.quiz_settle(text,integer) from public,anon,authenticated;
grant execute on function mortplash_private.quiz_mods(jsonb),mortplash_private.quiz_kind(jsonb,integer),mortplash_private.quiz_prior(text,uuid,integer),mortplash_private.quiz_streak(text,uuid,integer),mortplash_private.quiz_under(text,uuid,integer),mortplash_private.quiz_record(text,integer,uuid,integer,numeric,boolean,boolean,integer),mortplash_private.quiz_settle(text,integer) to service_role;
