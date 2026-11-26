-- Mortplash 1.1 backend update: matchups, TV, optional bots and Norwegian default.
-- Generated locally. Apply only as part of an authorized backend release.
-- Requires the existing Mortplash backend with avatar support.
begin;
create or replace function mortplash_private.prompt_text(_id integer)
returns text language sql immutable security invoker set search_path=''
as $prompt$ select (array[
    'The worst thing to say in a job interview:',
    'The brutally honest slogan for a travel brochure:',
    'The last thing you want to hear from your pilot:',
    'An unexpected use for an air fryer:',
    'A terrible excuse for being late to your own wedding:',
    'The first thing you would ban as ruler for a day:',
    'A message you should never send in the family group chat:',
    'The secret ingredient in Grandma''s waffles:',
    'A really bad name for a daycare:',
    'Something you do not want to find at the bottom of your coffee:',
    'If your life were a reality show, it would be called:',
    'The real reason socks disappear in the laundry:',
    'A brand-new and completely useless Olympic sport:',
    'The least helpful thing to shout in an emergency:',
    'A pickup line that definitely will not work:',
    'The worst superhero name you can imagine:',
    'Something that should never require a subscription:',
    'A new phone feature absolutely nobody asked for:',
    'A surprising detail on Santa''s resume:',
    'What your cat is actually thinking while staring at you:',
    'A terrible thing to put on a gravestone:',
    'The worst thing to hear from your tattoo artist:',
    'The name of a deeply questionable new national dish:',
    'A sentence that ruins the mood in a hot tub:',
    'A poorly thought-out name for a fitness app:',
    'The most honest review of a camping trip:',
    'The first thing an alien would complain about on Earth:',
    'A terrible thing to whisper during a romantic dinner:',
    'The real reason that meeting could have been an email:',
    'An unexpected rule at a very strict hotel:',
    'The strangest thing you could pay someone to do:',
    'A completely honest advertisement for Mondays:',
    'The dumbest wish you could ask a genie to grant:',
    'A bad surprise inside a fortune cookie:',
    'A new word that really belongs in the dictionary:',
    'A very questionable prize for a raffle:',
    'The last thing you want to hear from your hairdresser:',
    'An unexpected side effect of too many tacos:',
    'The worst reason to volunteer for something:',
    'A new motto for people who always put things off:'
]::text[])[_id+1]; $prompt$;
create or replace function mortplash_private.prompt_text_for_language(_id integer,_language text)
returns text language sql immutable security invoker set search_path=''
as $localized$ select case when _language='nb' then (array[
    'Det verste du kan si på et jobbintervju:',
    'Det brutalt ærlige slagordet i en reisebrosjyre:',
    'Det siste du vil høre fra piloten:',
    'Et uventet bruksområde for en airfryer:',
    'En elendig unnskyldning for å komme for sent til ditt eget bryllup:',
    'Det første du ville forbudt som enehersker for en dag:',
    'En melding du aldri bør sende i familiechatten:',
    'Den hemmelige ingrediensen i bestemors vafler:',
    'Et skikkelig dårlig navn på en barnehage:',
    'Noe du ikke vil finne i bunnen av kaffekoppen:',
    'Hvis livet ditt var et realityprogram, ville det hett:',
    'Den egentlige grunnen til at sokker forsvinner i vasken:',
    'En helt ny og fullstendig ubrukelig olympisk idrett:',
    'Det minst hjelpsomme du kan rope i en nødssituasjon:',
    'En sjekkereplikk som garantert ikke virker:',
    'Det verste superheltnavnet du kan tenke deg:',
    'Noe det aldri burde vært abonnement på:',
    'En ny mobilfunksjon absolutt ingen har bedt om:',
    'En overraskende opplysning på julenissens CV:',
    'Det katten din egentlig tenker når den stirrer på deg:',
    'Noe helt forferdelig å skrive på en gravstein:',
    'Det verste du kan høre fra tatovøren din:',
    'Navnet på en svært tvilsom ny nasjonalrett:',
    'En setning som ødelegger stemningen i boblebadet:',
    'Et dårlig gjennomtenkt navn på en treningsapp:',
    'Den mest ærlige anmeldelsen av en campingtur:',
    'Det første et romvesen ville klaget på her på jorda:',
    'Noe helt forferdelig å hviske under en romantisk middag:',
    'Den egentlige grunnen til at det møtet kunne vært en e-post:',
    'En uventet regel på et veldig strengt hotell:',
    'Det rareste du kunne betalt noen for å gjøre:',
    'En fullstendig ærlig reklame for mandager:',
    'Det dummeste ønsket du kunne bedt en ånd om å oppfylle:',
    'En dårlig overraskelse inni en lykkekjeks:',
    'Et nytt ord som virkelig burde stått i ordboka:',
    'En svært tvilsom premie i et lotteri:',
    'Det siste du vil høre fra frisøren din:',
    'En uventet bivirkning av for mye taco:',
    'Den verste grunnen til å melde seg frivillig til noe:',
    'Et nytt motto for folk som alltid utsetter ting:'
]::text[])[_id+1] else mortplash_private.prompt_text(_id) end; $localized$;
-- Source fragment assembled into matchup-update.sql; do not run separately.
alter table mortplash_private.rooms add column if not exists matchup_mode boolean not null default false;
alter table mortplash_private.rooms add column if not exists active_matchup integer;
alter table mortplash_private.rooms add column if not exists screen_token_hash text;
alter table mortplash_private.rooms add column if not exists results_started_at bigint;
alter table mortplash_private.rooms add column if not exists question_language text not null default 'nb' check (question_language in ('en','nb'));
alter table mortplash_private.rooms alter column question_language set default 'nb';
alter table mortplash_private.players add column if not exists is_bot boolean not null default false;

create table if not exists mortplash_private.matchups (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references mortplash_private.rooms(code) on delete cascade,
  round integer not null check (round between 1 and 5),
  position integer not null check (position between 1 and 6),
  prompt_id integer not null check (prompt_id between 0 and 39),
  unique (room_code,round,position),
  unique (id,room_code,round)
);
create table if not exists mortplash_private.matchup_players (
  matchup_id uuid not null,
  room_code text not null,
  round integer not null,
  player_id uuid not null references mortplash_private.players(id) on delete cascade,
  primary key (matchup_id,player_id),
  unique (room_code,round,player_id),
  foreign key (matchup_id,room_code,round)
    references mortplash_private.matchups(id,room_code,round) on delete cascade
);
create index if not exists mortplash_matchup_player on mortplash_private.matchup_players(player_id);
create index if not exists mortplash_matchup_membership_fk on mortplash_private.matchup_players(matchup_id,room_code,round);
alter table mortplash_private.answers add column if not exists matchup_id uuid references mortplash_private.matchups(id) on delete cascade;
alter table mortplash_private.votes add column if not exists matchup_id uuid references mortplash_private.matchups(id) on delete cascade;
alter table mortplash_private.votes drop constraint if exists votes_room_code_round_voter_id_key;
create unique index if not exists mortplash_one_matchup_vote on mortplash_private.votes(matchup_id,voter_id);
create unique index if not exists mortplash_one_legacy_vote on mortplash_private.votes(room_code,round,voter_id) where matchup_id is null;
create index if not exists mortplash_matchup_answers on mortplash_private.answers(matchup_id);
alter table mortplash_private.matchups enable row level security;
alter table mortplash_private.matchup_players enable row level security;
revoke all on mortplash_private.matchups,mortplash_private.matchup_players from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.matchups,mortplash_private.matchup_players to service_role;

-- Existing games keep their original rules. New games and existing lobbies use
-- matchups. Preserve the current implementation once, including avatar support.
do $legacy$
begin
  if to_regprocedure('mortplash_private.legacy_api(jsonb,text)') is null then
    execute replace(pg_get_functiondef('public.mortplash_api(jsonb,text)'::regprocedure),
      'public.mortplash_api(', 'mortplash_private.legacy_api(');
  end if;
end;
$legacy$;

create or replace function mortplash_private.begin_matchup_round(_code text, _round integer)
returns void language plpgsql security invoker set search_path=''
as $fn$
declare
  ids uuid[]; candidate uuid[]; best uuid[];
  group_size integer; group_start integer; group_end integer;
  n integer; pos integer; i integer; attempt integer; overlap integer; best_overlap integer:=1000;
  m_id uuid; prompt integer;
begin
  -- Caller holds the room row lock for the entire action.
  select count(*) into n from mortplash_private.players where room_code=_code;
  if n<4 then raise exception 'Matchups require at least four players'; end if;
  for attempt in 1..48 loop
    select array_agg(p.id order by random()) into candidate from mortplash_private.players p where p.room_code=_code;
    overlap:=0; group_start:=1;
    while group_start<=n loop
      group_size:=case when group_start=1 and n%2=1 then 3 else 2 end;
      group_end:=group_start+group_size-1;
      select overlap+count(*)::integer into overlap
      from mortplash_private.matchup_players a
      join mortplash_private.matchup_players b on b.matchup_id=a.matchup_id and a.player_id<b.player_id
      where a.room_code=_code and a.round=_round-1
        and a.player_id=any(candidate[group_start:group_end])
        and b.player_id=any(candidate[group_start:group_end]);
      group_start:=group_end+1;
    end loop;
    if overlap<best_overlap then best:=candidate; best_overlap:=overlap; end if;
    exit when best_overlap=0;
  end loop;
  ids:=best; group_start:=1; pos:=0;
  while group_start<=n loop
    pos:=pos+1;
    group_size:=case when group_start=1 and n%2=1 then 3 else 2 end;
    group_end:=group_start+group_size-1;
    select s into prompt from generate_series(0,39) s
    where not exists(select 1 from mortplash_private.matchups m where m.room_code=_code and m.prompt_id=s)
    order by random() limit 1;
    insert into mortplash_private.matchups(room_code,round,position,prompt_id)
      values(_code,_round,pos,prompt) returning id into m_id;
    for i in group_start..group_end loop
      insert into mortplash_private.matchup_players(matchup_id,room_code,round,player_id)
        values(m_id,_code,_round,ids[i]);
    end loop;
    group_start:=group_end+1;
  end loop;
  update mortplash_private.rooms set matchup_mode=true,phase='write',round=_round,active_matchup=null,results_started_at=null,
    deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+90000 where code=_code;
end;
$fn$;

create or replace function mortplash_private.next_matchup(_code text)
returns void language plpgsql security invoker set search_path=''
as $fn$
declare
  r mortplash_private.rooms%rowtype;
  next_position integer;
begin
  select * into r from mortplash_private.rooms where code=_code for update;
  -- Matchups with fewer than two submitted answers are skipped without votes.
  select m.position into next_position from mortplash_private.matchups m
  where m.room_code=_code and m.round=r.round and m.position>coalesce(r.active_matchup,0)
    and (select count(*) from mortplash_private.answers a where a.matchup_id=m.id)>=2
  order by m.position limit 1;
  update mortplash_private.rooms set
    phase=case when next_position is null then 'results' else 'vote' end,
    results_started_at=case when next_position is null then floor(extract(epoch from clock_timestamp())*1000)::bigint else null end,
    active_matchup=next_position,
    deadline=case when next_position is null then null else floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 end
  where code=_code;
end;
$fn$;

create or replace function mortplash_private.advance_matchups(_code text)
returns void language plpgsql security invoker set search_path=''
as $fn$
declare
  r mortplash_private.rooms%rowtype;
  active_id uuid;
  n_players integer; n_answers integer; n_votes integer; eligible integer;
  now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
  select * into r from mortplash_private.rooms where code=_code for update;
  if r.phase='results' and r.results_started_at is null then
    update mortplash_private.rooms set results_started_at=now_ms where code=_code;
  end if;
  if r.phase not in ('write','vote') then return; end if;
  perform mortplash_private.tick_bots(_code);
  select count(*) into n_players from mortplash_private.players where room_code=_code;
  if r.phase='write' then
    select count(*) into n_answers from mortplash_private.answers where room_code=_code and round=r.round;
    if r.deadline<=now_ms or n_answers>=n_players then perform mortplash_private.next_matchup(_code); end if;
  else
    select id into active_id from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
    select n_players-count(*)::integer into eligible from mortplash_private.matchup_players where matchup_id=active_id;
    select count(*) into n_votes from mortplash_private.votes where matchup_id=active_id;
    if r.deadline<=now_ms or n_votes>=eligible then perform mortplash_private.next_matchup(_code); end if;
  end if;
end;
$fn$;

create or replace function mortplash_private.matchup_state(_code text,_host text,_token text,_screen boolean default false)
returns jsonb language plpgsql security invoker set search_path=''
as $fn$
declare
  r mortplash_private.rooms%rowtype;
  me mortplash_private.players%rowtype;
  active mortplash_private.matchups%rowtype;
  own_matchup uuid; shown_id uuid;
  revealed boolean; mine_answer text; mine_vote uuid;
  players_json jsonb; answers_json jsonb; matchups_json jsonb; winners_json jsonb; me_json jsonb:=null; matchup_json jsonb:=null;
  n_players integer; n_answers integer; n_votes integer:=0; n_matchups integer; n_contestants integer:=0; eligible integer:=0;
  prompt integer; max_points integer;
begin
  select * into r from mortplash_private.rooms where code=_code;
  select * into me from mortplash_private.players where room_code=_code
    and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
  revealed:=r.phase in ('results','finished');
  select count(*) into n_players from mortplash_private.players where room_code=_code;
  select count(*) into n_answers from mortplash_private.answers where room_code=_code and round=r.round;
  select count(*) into n_matchups from mortplash_private.matchups where room_code=_code and round=r.round;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.slot),'[]'::jsonb) into players_json from (
    select p.id,p.slot,p.nickname,p.is_bot as "isBot",coalesce(p.avatar_id,p.slot%10) as "avatarId",count(v.id)*100 as score
    from mortplash_private.players p
    left join mortplash_private.answers a on a.player_id=p.id and a.round<=case when revealed then r.round else r.round-1 end
    left join mortplash_private.votes v on v.answer_id=a.id
    where p.room_code=_code group by p.id
  ) x;
  select matchup_id into own_matchup from mortplash_private.matchup_players where room_code=_code and round=r.round and player_id=me.id;
  if r.phase='vote' then
    select * into active from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
    shown_id:=active.id;
    select count(*) into n_contestants from mortplash_private.matchup_players where matchup_id=active.id;
    eligible:=n_players-n_contestants;
    select count(*) into n_votes from mortplash_private.votes where matchup_id=active.id;
  elsif r.phase='write' and me.id is not null then
    select * into active from mortplash_private.matchups where id=own_matchup;
    shown_id:=active.id;
    select count(*) into n_contestants from mortplash_private.matchup_players where matchup_id=active.id;
  end if;
  prompt:=active.prompt_id;
  if active.id is not null then
    matchup_json:=jsonb_build_object('id',active.id,'index',active.position,'count',n_matchups,'size',n_contestants,
      'isContestant',coalesce(own_matchup=active.id,false),
      'canVote',r.phase='vote' and me.id is not null and own_matchup is distinct from active.id);
  end if;
  if me.id is not null then
    select body into mine_answer from mortplash_private.answers where room_code=_code and round=r.round and player_id=me.id;
    select answer_id into mine_vote from mortplash_private.votes where matchup_id=shown_id and voter_id=me.id;
    me_json:=jsonb_build_object('id',me.id,'slot',me.slot,'avatarId',coalesce(me.avatar_id,me.slot%10),'nickname',me.nickname,
      'answer',mine_answer,'vote',mine_vote,'matchupId',own_matchup);
  end if;
  if r.phase in ('lobby','write') then answers_json:='[]'::jsonb;
  else
    select coalesce(jsonb_agg(
      jsonb_build_object('id',a.id,'text',a.body,'isOwn',coalesce(a.player_id=me.id,false),'matchupId',a.matchup_id) ||
      case when revealed then jsonb_build_object('playerId',p.id,'slot',p.slot,'avatarId',coalesce(p.avatar_id,p.slot%10),'nickname',p.nickname,'isBot',p.is_bot,
        'votes',(select count(*) from mortplash_private.votes v where v.answer_id=a.id)) else '{}'::jsonb end order by a.sort_key
    ),'[]'::jsonb) into answers_json
    from mortplash_private.answers a join mortplash_private.players p on p.id=a.player_id
    where a.room_code=_code and a.round=r.round and (revealed or a.matchup_id=shown_id);
  end if;
  matchups_json:='[]'::jsonb;
  if revealed or (r.phase='write' and (_screen or _host=r.host_user)) then
    select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'index',m.position,'prompt',mortplash_private.prompt_text_for_language(m.prompt_id,r.question_language),
      'size',(select count(*) from mortplash_private.matchup_players mp where mp.matchup_id=m.id),
      'skipped',revealed and (select count(*) from mortplash_private.answers a where a.matchup_id=m.id)<2) order by m.position),'[]'::jsonb)
    into matchups_json from mortplash_private.matchups m where m.room_code=_code and m.round=r.round;
  end if;
  winners_json:='[]'::jsonb;
  if revealed then
    select max(x.points) into max_points from (
      select count(v.id)*100 as points from mortplash_private.answers a
      left join mortplash_private.votes v on v.answer_id=a.id
      where a.room_code=_code and a.round=r.round group by a.player_id
    ) x;
    if max_points>0 then
      select coalesce(jsonb_agg(to_jsonb(x) order by x.slot),'[]'::jsonb) into winners_json from (
        select p.id,p.slot,p.nickname,p.is_bot as "isBot",coalesce(p.avatar_id,p.slot%10) as "avatarId",count(v.id)*100 as score
        from mortplash_private.players p join mortplash_private.answers a on a.player_id=p.id and a.round=r.round
        left join mortplash_private.votes v on v.answer_id=a.id
        where p.room_code=_code group by p.id having count(v.id)*100=max_points
      ) x;
    end if;
  end if;
  return jsonb_build_object(
    'room',jsonb_build_object('code',r.code,'phase',r.phase,'round',r.round,'maxRounds',r.max_rounds,'deadline',r.deadline,'promptId',prompt,'matchupMode',true,
      'questionLanguage',r.question_language,'questionText',mortplash_private.prompt_text_for_language(prompt,r.question_language),
      'resultsStartedAt',case when revealed then r.results_started_at else null end,
      'resultsRevealUntil',case when r.phase='results' then r.results_started_at+10000 else null end),
    'players',players_json,'isHost',coalesce(_host=r.host_user,false) and not _screen,'me',me_json,'answers',answers_json,
    'matchup',matchup_json,'matchups',matchups_json,'roundWinners',winners_json,
    'stats',jsonb_build_object('players',n_players,'bots',(select count(*) from mortplash_private.players p where p.room_code=_code and p.is_bot),'humans',(select count(*) from mortplash_private.players p where p.room_code=_code and not p.is_bot),'answers',n_answers,'votes',n_votes,'eligibleVoters',eligible,'matchups',n_matchups,
      'pairs',case when n_players>=4 then (n_players-case when n_players%2=1 then 3 else 0 end)/2 else 0 end,
      'trios',case when n_players>=4 and n_players%2=1 then 1 else 0 end),
    'serverTime',floor(extract(epoch from clock_timestamp())*1000)::bigint
  );
end;
$fn$;

-- Bots pick short phrases without receiving or inspecting any question.
create or replace function mortplash_private.bot_answer(_language text)
returns text language plpgsql volatile security invoker set search_path=''
as $bot$
declare
  phrases text[]:=array['renzo','sploshy','opel corsa','barten til Ole','Mortens venstre hånd','I can haz cheezburger?','Polish Fudge Pilots','Chubba','Chubb','humlepung','Susanne-style','sploshmallows','short shorts','verneforhud','rød melk','brohammad','brodo baggins','brozart','brohannes døperen','haribo sploshybears','pregante?','fillefrans'];
  plain text[]; first integer; second integer; chosen text; variant integer;
begin
  -- Roughly three out of four answers include one or two requested phrases.
  if random()<0.75 then
    first:=1+floor(random()*array_length(phrases,1))::integer;
    chosen:=phrases[first];
    if random()<0.25 then
      second:=1+floor(random()*(array_length(phrases,1)-1))::integer;
      if second>=first then second:=second+1; end if;
      return chosen||' + '||phrases[second];
    end if;
    variant:=floor(random()*4)::integer;
    if variant=0 then return case when _language='en' then 'Blame ' else 'Skyld på ' end||chosen;
    elsif variant=1 then return case when _language='en' then 'Just ' else 'Bare ' end||chosen;
    else return chosen; end if;
  end if;
  if _language='en' then
    plain:=array['An angry waffle.','Invisible mayonnaise.','A tiny hat.','My boss is a banana.','Just another Tuesday.','A potato with plans.','A lost rubber duck.','Free air.','An awkward squeak.','Waffles on the moon.','A nervous toaster.','Socks with ambition.'];
  else
    plain:=array['En sint vaffel.','Usynlig majones.','En bitteliten hatt.','Sjefen er en banan.','Helt vanlig tirsdag.','En potet med planer.','En bortkommen badeand.','Gratis luft.','Et pinlig knepp.','Vafler på månen.','En nervøs brødrister.','Sokker med ambisjoner.'];
  end if;
  return plain[1+floor(random()*array_length(plain,1))::integer];
end;
$bot$;

create or replace function mortplash_private.configure_bots(_code text,_count integer)
returns void language plpgsql security invoker set search_path=''
as $bot$
declare r mortplash_private.rooms%rowtype; current_count integer; human_count integer; candidate integer:=1; bot_nickname text; new_slot integer;
begin
  select * into r from mortplash_private.rooms where code=_code for update;
  if r.phase<>'lobby' or _count not between 0 and 12 then raise exception 'Invalid bot configuration'; end if;
  select count(*) filter(where is_bot),count(*) filter(where not is_bot) into current_count,human_count from mortplash_private.players where room_code=_code;
  if _count+human_count>12 then raise exception 'Too many players'; end if;
  if current_count>_count then
    delete from mortplash_private.players where id in (select p.id from mortplash_private.players p where p.room_code=_code and p.is_bot order by p.slot desc limit current_count-_count);
  end if;
  while current_count<_count loop
    loop
      bot_nickname:='Bot '||candidate;candidate:=candidate+1;
      exit when not exists(select 1 from mortplash_private.players p where p.room_code=_code and p.nickname_key=lower(bot_nickname));
    end loop;
    select s into new_slot from generate_series(0,11) s where not exists(select 1 from mortplash_private.players p where p.room_code=_code and p.slot=s) order by s limit 1;
    insert into mortplash_private.players(room_code,slot,nickname,nickname_key,token_hash,joined_at,avatar_id,is_bot)
    values(_code,new_slot,bot_nickname,lower(bot_nickname),encode(extensions.digest(encode(extensions.gen_random_bytes(32),'hex'),'sha256'),'hex'),floor(extract(epoch from clock_timestamp())*1000)::bigint,floor(random()*10)::integer,true);
    current_count:=current_count+1;
  end loop;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||_code,false);
end;
$bot$;

create or replace function mortplash_private.tick_bots(_code text)
returns void language plpgsql security invoker set search_path=''
as $bot$
declare r mortplash_private.rooms%rowtype; p record; active_id uuid; chosen uuid;
  now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
  select * into r from mortplash_private.rooms where code=_code for update;
  if r.phase='write' then
    for p in select player.id,mp.matchup_id from mortplash_private.players player
      join mortplash_private.matchup_players mp on mp.player_id=player.id and mp.room_code=_code and mp.round=r.round
      where player.room_code=_code and player.is_bot
      and now_ms>=r.deadline-90000+2000+(player.slot*1379+r.round*991)%5000
      and not exists(select 1 from mortplash_private.answers a where a.player_id=player.id and a.room_code=_code and a.round=r.round)
    loop
      insert into mortplash_private.answers(room_code,round,player_id,body,matchup_id)
      values(_code,r.round,p.id,mortplash_private.bot_answer(r.question_language),p.matchup_id)
      on conflict(room_code,round,player_id) do nothing;
    end loop;
  elsif r.phase='vote' then
    select id into active_id from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
    for p in select player.id from mortplash_private.players player
      where player.room_code=_code and player.is_bot
      and now_ms>=r.deadline-45000+1800+(player.slot*1297+r.round*661)%3500
      and not exists(select 1 from mortplash_private.matchup_players mp where mp.matchup_id=active_id and mp.player_id=player.id)
      and not exists(select 1 from mortplash_private.votes v where v.matchup_id=active_id and v.voter_id=player.id)
    loop
      select a.id into chosen from mortplash_private.answers a where a.matchup_id=active_id order by random() limit 1;
      if chosen is not null then
        insert into mortplash_private.votes(room_code,round,voter_id,answer_id,matchup_id)
        values(_code,r.round,p.id,chosen,active_id) on conflict(matchup_id,voter_id) do nothing;
      end if;
    end loop;
  end if;
end;
$bot$;

CREATE OR REPLACE FUNCTION public.mortplash_api(_request jsonb, _gateway_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare
  action text := _request->>'action';
  code text := upper(coalesce(_request->>'code',''));
  host_name text := nullif(_request->>'host','');
  player_token text := coalesce(_request->>'playerToken','');
  r mortplash_private.rooms%rowtype;
  me mortplash_private.players%rowtype;
  is_host boolean := false;
  now_ms bigint := floor(extract(epoch from clock_timestamp())*1000)::bigint;
  n integer; new_slot integer; nickname text; nickname_key text; secret_token text;
  selected_avatar integer; active_id uuid; own_matchup uuid; bot_count integer;
  body text; chosen uuid; chosen_author uuid; ids integer[]; rooms_json jsonb;
begin
  if _gateway_key is null or length(_gateway_key)<>64 or
     not exists(select 1 from mortplash_private.settings where key='gateway_sha256'
       and value=encode(extensions.digest(_gateway_key,'sha256'),'hex')) then
    return mortplash_private.error_response(401,'Unauthorized request.');
  end if;
  if action='session' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into rooms_json from (
      select room.code,room.phase,room.round,room.max_rounds,room.created_at from mortplash_private.rooms room
      where room.host_user=host_name and room.created_at>now_ms-86400000 order by room.created_at desc limit 6
    ) x;
    return jsonb_build_object('status',200,'data',jsonb_build_object('loggedIn',host_name is not null,'username',host_name,'rooms',rooms_json));
  end if;
  if action='create' then
    if _request ? 'botCount' then
      if jsonb_typeof(_request->'botCount') is distinct from 'number' or (_request->>'botCount')::numeric not between 0 and 12 or (_request->>'botCount')::numeric<>trunc((_request->>'botCount')::numeric) then
        return mortplash_private.error_response(400,'Choose between 0 and 12 bots.');
      end if;
    end if;
    if _request ? 'questionLanguage' and (jsonb_typeof(_request->'questionLanguage') is distinct from 'string' or (_request->>'questionLanguage') not in ('en','nb')) then
      return mortplash_private.error_response(400,'Choose English or Norsk (Bokmål) for the questions.');
    end if;
    if host_name is null then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    select count(*) into n from mortplash_private.rooms where host_user=host_name and created_at>now_ms-86400000 and phase<>'finished';
    if n>=12 then return mortplash_private.error_response(400,'Finish an open game before creating more rooms.'); end if;
    n:=case when _request->>'rounds'='5' then 5 else 3 end;
    select array_agg(x.id) into ids from (select s as id from generate_series(0,39) s order by random() limit n) x;
    loop
      select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ',1+floor(random()*24)::integer,1),'') into code from generate_series(1,4);
      exit when not exists(select 1 from mortplash_private.rooms room where room.code=code);
    end loop;
    insert into mortplash_private.rooms(code,host_user,max_rounds,prompt_ids,created_at,matchup_mode,question_language) values(code,host_name,n,ids,now_ms,true,coalesce(_request->>'questionLanguage','nb'));
    perform mortplash_private.configure_bots(code,coalesce((_request->>'botCount')::numeric::integer,0));
    return jsonb_build_object('status',200,'data',jsonb_build_object('code',code));
  end if;
  if code !~ '^[A-Z]{4}$' then return mortplash_private.error_response(400,'Enter the four-letter room code.'); end if;
  select * into r from mortplash_private.rooms room where room.code=code for update;
  if not found then return mortplash_private.error_response(404,'Room not found. Check the code and try again.'); end if;
  if r.created_at<now_ms-86400000 then return mortplash_private.error_response(410,'This room has expired. Ask the host to create a new one.'); end if;
  is_host:=coalesce(host_name=r.host_user,false);
  select * into me from mortplash_private.players p where p.room_code=code and p.token_hash=encode(extensions.digest(player_token,'sha256'),'hex');
  if action='screen_link' then
    if not is_host then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    secret_token:=encode(extensions.gen_random_bytes(32),'hex');
    update mortplash_private.rooms room set screen_token_hash=encode(extensions.digest(secret_token,'sha256'),'hex') where room.code=code;
    return jsonb_build_object('status',200,'data',jsonb_build_object('code',code,'screenToken',secret_token));
  end if;
  if action='screen_state' then
    if r.screen_token_hash is null or r.screen_token_hash<>encode(extensions.digest(coalesce(_request->>'screenToken',''),'sha256'),'hex') then
      return mortplash_private.error_response(401,'This TV link is invalid. Ask the host to share a new TV link.');
    end if;
    if r.matchup_mode then
      perform mortplash_private.advance_matchups(code);
      return jsonb_build_object('status',200,'data',mortplash_private.matchup_state(code,null,'',true));
    end if;
    perform mortplash_private.advance_room(code);
    return jsonb_build_object('status',200,'data',mortplash_private.room_state(code,null,''));
  end if;
  if action='bots' then
    if not is_host then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    if r.phase<>'lobby' then return mortplash_private.error_response(409,'Bots can only be changed in the lobby.'); end if;
    if jsonb_typeof(_request->'count') is distinct from 'number' then return mortplash_private.error_response(400,'Choose between 0 and 12 bots.'); end if;
    if (_request->>'count')::numeric not between 0 and 12 or (_request->>'count')::numeric<>trunc((_request->>'count')::numeric) then return mortplash_private.error_response(400,'Choose between 0 and 12 bots.'); end if;
    bot_count:=(_request->>'count')::numeric::integer;
    select count(*) into n from mortplash_private.players p where p.room_code=code and not p.is_bot;
    if n+bot_count>12 then return mortplash_private.error_response(409,'There is not enough room for that many bots.'); end if;
    perform mortplash_private.configure_bots(code,bot_count);
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
  end if;
  if action='language' then
    if not is_host then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    if r.phase<>'lobby' then return mortplash_private.error_response(409,'Question language can only be changed in the lobby.'); end if;
    if jsonb_typeof(_request->'questionLanguage') is distinct from 'string' or (_request->>'questionLanguage') not in ('en','nb') then
      return mortplash_private.error_response(400,'Choose English or Norsk (Bokmål) for the questions.');
    end if;
    update mortplash_private.rooms room set question_language=_request->>'questionLanguage' where room.code=code;
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
  end if;
  if not r.matchup_mode and r.phase<>'lobby' then return mortplash_private.legacy_api(_request,_gateway_key); end if;
  if action in ('join','avatar') and _request ? 'avatarId' then
    if jsonb_typeof(_request->'avatarId') is distinct from 'number' then return mortplash_private.error_response(400,'Choose one of the ten avatars.'); end if;
    if (_request->>'avatarId')::numeric not between 0 and 9 or (_request->>'avatarId')::numeric<>trunc((_request->>'avatarId')::numeric) then return mortplash_private.error_response(400,'Choose one of the ten avatars.'); end if;
    selected_avatar:=(_request->>'avatarId')::numeric::integer;
  end if;
  if action='join' then
    if me.id is not null then
      if r.phase='lobby' and selected_avatar is not null then update mortplash_private.players p set avatar_id=selected_avatar where p.id=me.id; end if;
      return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'existing',true,'avatarId',case when r.phase='lobby' and selected_avatar is not null then selected_avatar else coalesce(me.avatar_id,me.slot%10) end));
    end if;
    if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has started. Join when the host creates a new room.'); end if;
    nickname:=btrim(regexp_replace(coalesce(_request->>'nickname',''),'\s+',' ','g'));
    if char_length(nickname) not between 2 and 18 or nickname !~ '^[[:alnum:] _.''-]+$' then
      return mortplash_private.error_response(400,'Choose a nickname with 2–18 letters, numbers, spaces, or . _ '' -');
    end if;
    nickname_key:=lower(nickname);
    if exists(select 1 from mortplash_private.players p where p.room_code=code and p.nickname_key=nickname_key) then
      return mortplash_private.error_response(409,'That nickname is taken. Try another.');
    end if;
    select s into new_slot from generate_series(0,11) s where not exists(select 1 from mortplash_private.players p where p.room_code=code and p.slot=s) order by s limit 1;
    if new_slot is null then return mortplash_private.error_response(409,'The room is full. There is room for 12 players.'); end if;
    secret_token:=encode(extensions.gen_random_bytes(32),'hex');
    insert into mortplash_private.players(room_code,slot,nickname,nickname_key,token_hash,joined_at,avatar_id)
    values(code,new_slot,nickname,nickname_key,encode(extensions.digest(secret_token,'sha256'),'hex'),now_ms,coalesce(selected_avatar,new_slot%10));
    return jsonb_build_object('status',200,'data',jsonb_build_object('token',secret_token,'slot',new_slot,'nickname',nickname,'avatarId',coalesce(selected_avatar,new_slot%10)));
  end if;
  if not is_host and me.id is null then return mortplash_private.error_response(401,'Please join the room first.'); end if;
  if action='avatar' then
    if me.id is null then return mortplash_private.error_response(401,'Join as a player to choose an avatar.'); end if;
    if r.phase<>'lobby' then return mortplash_private.error_response(409,'Avatars can be changed in the lobby.'); end if;
    if selected_avatar is null then return mortplash_private.error_response(400,'Choose one of the ten avatars.'); end if;
    update mortplash_private.players p set avatar_id=selected_avatar where p.id=me.id;
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'avatarId',selected_avatar));
  end if;
  perform mortplash_private.advance_matchups(code);
  select * into r from mortplash_private.rooms room where room.code=code;
  if action='state' then
    return jsonb_build_object('status',200,'data',mortplash_private.matchup_state(code,host_name,player_token,false));
  end if;
  if action in ('start','next','open_vote','reveal','finish') then
    if not is_host then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    if action<>'finish' and coalesce(_request->>'expectedRound','')<>r.round::text then
      return mortplash_private.error_response(409,'The round has changed. Refresh the game and try again.');
    end if;
    if r.phase='results' and action in ('next','finish') and coalesce(r.results_started_at,now_ms)+10000>now_ms then
      return mortplash_private.error_response(409,'Round results are shown for at least 10 seconds.');
    end if;
    if action='finish' then
      update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
    elsif action in ('start','next') then
      if (action='start' and r.phase<>'lobby') or (action='next' and r.phase<>'results') then
        return mortplash_private.error_response(409,'The round has already changed. Refreshing the game.');
      end if;
      select count(*) into n from mortplash_private.players p where p.room_code=code;
      if n<4 then return mortplash_private.error_response(400,'You need at least four players so every matchup has voters.'); end if;
      if r.round>=r.max_rounds then
        update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
      else perform mortplash_private.begin_matchup_round(code,r.round+1); end if;
    elsif action='open_vote' then
      if r.phase<>'write' then return mortplash_private.error_response(409,'The writing round has ended.'); end if;
      perform mortplash_private.next_matchup(code);
    else
      select m.id into active_id from mortplash_private.matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
      if r.phase<>'vote' or coalesce(_request->>'matchupId','') is distinct from active_id::text then
        return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
      end if;
      perform mortplash_private.next_matchup(code);
    end if;
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
  end if;
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.'); end if;
  if action='answer' then
    if r.phase<>'write' then return mortplash_private.error_response(409,'Time is up. Wait for the next round.'); end if;
    select mp.matchup_id into own_matchup from mortplash_private.matchup_players mp where mp.room_code=code and mp.round=r.round and mp.player_id=me.id;
    if coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','') is distinct from own_matchup::text then
      return mortplash_private.error_response(409,'That question has ended. Refresh the game and try again.');
    end if;
    body:=btrim(coalesce(_request->>'answer',''));
    if char_length(body) not between 1 and 180 then return mortplash_private.error_response(400,'Write an answer between 1 and 180 characters.'); end if;
    if exists(select 1 from mortplash_private.answers a where a.room_code=code and a.round=r.round and a.player_id=me.id) then return mortplash_private.error_response(409,'Your answer was already submitted.'); end if;
    insert into mortplash_private.answers(room_code,round,player_id,body,matchup_id) values(code,r.round,me.id,body,own_matchup);
  elsif action='vote' then
    if r.phase<>'vote' then return mortplash_private.error_response(409,'Voting has ended.'); end if;
    select m.id into active_id from mortplash_private.matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
    if coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','') is distinct from active_id::text then
      return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
    end if;
    if exists(select 1 from mortplash_private.matchup_players mp where mp.matchup_id=active_id and mp.player_id=me.id) then
      return mortplash_private.error_response(403,'Only players outside this matchup can vote.');
    end if;
    begin chosen:=(_request->>'answerId')::uuid; exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid answer.'); end;
    select a.player_id into chosen_author from mortplash_private.answers a where a.id=chosen and a.room_code=code and a.round=r.round and a.matchup_id=active_id;
    if chosen_author is null then return mortplash_private.error_response(400,'That answer does not belong to this round.'); end if;
    if chosen_author=me.id then return mortplash_private.error_response(400,'You cannot vote for your own answer.'); end if;
    if exists(select 1 from mortplash_private.votes v where v.matchup_id=active_id and v.voter_id=me.id) then return mortplash_private.error_response(409,'Your vote was already submitted.'); end if;
    insert into mortplash_private.votes(room_code,round,voter_id,answer_id,matchup_id) values(code,r.round,me.id,chosen,active_id);
  else return mortplash_private.error_response(400,'Unknown action.'); end if;
  perform mortplash_private.advance_matchups(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
end;
$function$;

revoke all on all functions in schema mortplash_private from public,anon,authenticated;
grant execute on all functions in schema mortplash_private to service_role;
revoke all on function public.mortplash_api(jsonb,text) from public,anon,authenticated;
grant execute on function public.mortplash_api(jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
