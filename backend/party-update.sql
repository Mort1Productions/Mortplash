-- Mortplash 2: simultaneous prompts, triple finale and six minigames.
begin;
-- Mortplash 2: simultaneous writing, two prompts each, three-part finale.
alter table mortplash_private.rooms add column if not exists party_flow boolean not null default false;
create table if not exists mortplash_private.party_matchups (
 id uuid primary key default gen_random_uuid(), room_code text not null references mortplash_private.rooms(code) on delete cascade,
 round integer not null check(round between 1 and 5), position integer not null check(position between 1 and 12),
 prompt_id integer not null check(prompt_id between 0 and 79), final boolean not null, unique(room_code,round,position), unique(id,room_code,round)
);
create table if not exists mortplash_private.party_writers (
 matchup_id uuid not null,room_code text not null,round integer not null,
 player_id uuid not null references mortplash_private.players(id) on delete cascade,
 primary key(matchup_id,player_id),foreign key(matchup_id,room_code,round) references mortplash_private.party_matchups(id,room_code,round) on delete cascade
);
create index if not exists mortplash_party_writer_membership on mortplash_private.party_writers(matchup_id,room_code,round);
create index if not exists mortplash_party_writer_round on mortplash_private.party_writers(room_code,round,player_id);
create index if not exists mortplash_party_writer on mortplash_private.party_writers(player_id);
create table if not exists mortplash_private.party_answers (
 id uuid primary key default gen_random_uuid(),matchup_id uuid not null,room_code text not null,round integer not null,
 player_id uuid not null references mortplash_private.players(id) on delete cascade,
 lines jsonb not null check(jsonb_typeof(lines)='array'),sort_key double precision not null default random(),
 unique(matchup_id,player_id),foreign key(matchup_id,room_code,round) references mortplash_private.party_matchups(id,room_code,round) on delete cascade
);
create index if not exists mortplash_party_answer_membership on mortplash_private.party_answers(matchup_id,room_code,round);
create index if not exists mortplash_party_answer_round on mortplash_private.party_answers(room_code,round,player_id);
create index if not exists mortplash_party_answer_player on mortplash_private.party_answers(player_id);
create table if not exists mortplash_private.party_votes (
 matchup_id uuid not null references mortplash_private.party_matchups(id) on delete cascade,
 voter_id uuid not null references mortplash_private.players(id) on delete cascade,
 answer_id uuid not null references mortplash_private.party_answers(id) on delete cascade,
 primary key(matchup_id,voter_id)
);
create index if not exists mortplash_party_vote_answer on mortplash_private.party_votes(answer_id);
create index if not exists mortplash_party_vote_voter on mortplash_private.party_votes(voter_id);
alter table mortplash_private.party_matchups enable row level security;
alter table mortplash_private.party_writers enable row level security;
alter table mortplash_private.party_answers enable row level security;
alter table mortplash_private.party_votes enable row level security;
revoke all on mortplash_private.party_matchups,mortplash_private.party_writers,mortplash_private.party_answers,mortplash_private.party_votes from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.party_matchups,mortplash_private.party_writers,mortplash_private.party_answers,mortplash_private.party_votes to service_role;
do $backup$ begin
 if to_regprocedure('mortplash_private.sequential_route(jsonb,text)') is null then
 execute replace(pg_get_functiondef('public.mortplash_api(jsonb,text)'::regprocedure),'public.mortplash_api(', 'mortplash_private.sequential_route(');end if;
end;$backup$;

create or replace function mortplash_private.party_begin(_code text,_round integer)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype;ids uuid[];n integer;i integer;j integer;mid uuid;pid integer;is_final boolean;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 select array_agg(id order by random()) into ids from mortplash_private.players where room_code=_code;
 n:=array_length(ids,1);is_final:=_round=r.max_rounds;
 for i in 1..case when is_final then n/2 else n end loop
  select s into pid from generate_series(0,case when is_final then 19 else 79 end) s where not exists(select 1 from mortplash_private.party_matchups m where m.room_code=_code and m.final=is_final and m.prompt_id=s) order by random() limit 1;
  insert into mortplash_private.party_matchups(room_code,round,position,prompt_id,final) values(_code,_round,i,pid,is_final) returning id into mid;
  j:=case when is_final then i*2-1 else i end;
  insert into mortplash_private.party_writers values(mid,_code,_round,ids[j]),(mid,_code,_round,ids[case when is_final then j+1 else j%n+1 end]);
 end loop;
 update mortplash_private.rooms set phase='write',round=_round,active_matchup=null,result_kind=null,results_started_at=null,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+case when is_final then 120000 else 90000 end where code=_code;
end;$fn$;

create or replace function mortplash_private.party_tick(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype;p record;mid uuid;target uuid;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code;
 if r.phase='write' then
  for p in select w.player_id,w.matchup_id,m.final from mortplash_private.party_writers w join mortplash_private.players player on player.id=w.player_id join mortplash_private.party_matchups m on m.id=w.matchup_id where w.room_code=_code and w.round=r.round and player.is_bot and now_ms>=r.deadline-case when m.final then 120000 else 90000 end+2000+(player.slot*1379+m.position*997)%5000 loop
   insert into mortplash_private.party_answers(matchup_id,room_code,round,player_id,lines) values(p.matchup_id,_code,r.round,p.player_id,case when p.final then jsonb_build_array(mortplash_private.bot_answer(r.question_language),mortplash_private.bot_answer(r.question_language),mortplash_private.bot_answer(r.question_language)) else jsonb_build_array(mortplash_private.bot_answer(r.question_language)) end) on conflict(matchup_id,player_id) do nothing;
  end loop;
 elsif r.phase='vote' then
  select id into mid from mortplash_private.party_matchups where room_code=_code and round=r.round and position=r.active_matchup;
  for p in select id from mortplash_private.players player where player.room_code=_code and player.is_bot and now_ms>=r.deadline-45000+1800+(player.slot*1297)%3500 and not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=player.id) loop
   select id into target from mortplash_private.party_answers where matchup_id=mid order by random() limit 1;
   if target is not null then insert into mortplash_private.party_votes values(mid,p.id,target) on conflict do nothing;end if;
  end loop;
 end if;
end;$fn$;

create or replace function mortplash_private.party_open(_code text,_position integer)
returns void language plpgsql security invoker set search_path='' as $fn$
declare mid uuid;n integer;
begin
 select m.id into mid from mortplash_private.party_matchups m join mortplash_private.rooms r on r.code=m.room_code and r.round=m.round where r.code=_code and m.position=_position;
 update mortplash_private.rooms set active_matchup=_position,results_started_at=null,result_kind=null where code=_code;
 select count(*) into n from mortplash_private.party_answers where matchup_id=mid;
 if n<2 then perform mortplash_private.flow_reveal(_code,'question');else update mortplash_private.rooms set phase='vote',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 where code=_code;end if;
end;$fn$;

create or replace function mortplash_private.party_advance(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype;mid uuid;n integer;total integer;pos integer;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if r.phase='lobby' then perform mortplash_private.flow_sync_bot(_code);return;end if;
 perform mortplash_private.party_tick(_code);
 if r.phase='write' then
  select count(*) into total from mortplash_private.party_writers where room_code=_code and round=r.round;
  select count(*) into n from mortplash_private.party_answers where room_code=_code and round=r.round;
  if n=total or r.deadline<=now_ms then perform mortplash_private.party_open(_code,1);end if;
 elsif r.phase='vote' then
  select id into mid from mortplash_private.party_matchups where room_code=_code and round=r.round and position=r.active_matchup;
  select count(*) into n from mortplash_private.party_votes where matchup_id=mid;
  select count(*)-2 into total from mortplash_private.players where room_code=_code;
  if n>=total or r.deadline<=now_ms then perform mortplash_private.flow_reveal(_code,'question');end if;
 elsif r.phase='results' and r.deadline<=now_ms then
  if r.result_kind='question' then
   select min(position) into pos from mortplash_private.party_matchups where room_code=_code and round=r.round and position>r.active_matchup;
   if pos is null then perform mortplash_private.flow_reveal(_code,'round');else perform mortplash_private.party_open(_code,pos);end if;
  elsif r.round>=r.max_rounds then update mortplash_private.rooms set phase='finished',deadline=null where code=_code;
  else perform mortplash_private.party_begin(_code,r.round+1);end if;
 end if;
end;$fn$;

create or replace function mortplash_private.party_prompt(_id integer,_lang text,_final boolean) returns text language sql immutable security invoker set search_path='' as $fn$
select case when _id is null then null when _final then ('[{"nb": "Tre ting du aldri vil høre fra kjørelæreren", "en": "Three things you never want your driving instructor to say"}, {"nb": "Tre dårlige navn på et nytt flyselskap", "en": "Three terrible names for an airline"}, {"nb": "Tre ting en katt ville krevd som statsminister", "en": "Three demands a cat would make as prime minister"}, {"nb": "Tre ubrukelige superkrefter", "en": "Three useless superpowers"}, {"nb": "Tre steg i verdens verste morgenrutine", "en": "Three steps in the worst morning routine"}, {"nb": "Tre ting du ikke bør ha med på første date", "en": "Three things to never bring to a first date"}, {"nb": "Tre skjulte funksjoner i en gammel Opel Corsa", "en": "Three secret features of an old Opel Corsa"}, {"nb": "Tre ting du ikke vil finne i hotellrommet", "en": "Three things you hope not to find in a hotel room"}, {"nb": "Tre elendige slagord for en restaurant", "en": "Three terrible restaurant slogans"}, {"nb": "Tre grunner til at romvesener snudde", "en": "Three reasons the aliens turned back"}, {"nb": "Tre ting i en mistenkelig matpakke", "en": "Three things in a suspicious packed lunch"}, {"nb": "Tre dårlige unnskyldninger for en bulk i bilen", "en": "Three terrible excuses for a dent in the car"}, {"nb": "Tre regler på verdens verste campingplass", "en": "Three rules at the worst campsite"}, {"nb": "Tre setninger som ødelegger en jobbsamtale", "en": "Three sentences that ruin a job interview"}, {"nb": "Tre nye olympiske grener", "en": "Three new Olympic sports"}, {"nb": "Tre ting du ikke bør si i en heis", "en": "Three things you should never say in an elevator"}, {"nb": "Tre ting bestefar skjuler i garasjen", "en": "Three things grandpa hides in the garage"}, {"nb": "Tre dårlige titler på en selvbiografi", "en": "Three terrible autobiography titles"}, {"nb": "Tre ting som gjør en sofa luksuriøs", "en": "Three things that make a sofa luxurious"}, {"nb": "Tre ingredienser i verdens verste suppe", "en": "Three ingredients in the worst soup"}]'::jsonb->_id)->>_lang when _id<40 then mortplash_private.prompt_text_for_language(_id,_lang) else ('[{"nb": "Det verste navnet på en barnehage", "en": "The worst name for a kindergarten"}, {"nb": "En pinlig ting å finne i en tidskapsel", "en": "An embarrassing discovery in a time capsule"}, {"nb": "Fullfør reklamen: Nå med ekstra ___", "en": "Finish the ad: Now with extra ___"}, {"nb": "Den egentlige grunnen til at dinosaurene forsvant", "en": "The real reason dinosaurs disappeared"}, {"nb": "Et dårlig navn på en massasjesalong", "en": "A terrible name for a massage salon"}, {"nb": "En overraskende funksjon i en Opel Corsa", "en": "A surprising feature in an Opel Corsa"}, {"nb": "En setning som ødelegger en romantisk middag", "en": "A sentence that ruins a romantic dinner"}, {"nb": "Det siste du vil høre fra en kirurg", "en": "The last thing you want a surgeon to say"}, {"nb": "Verdens minst nyttige superkraft", "en": "The least useful superpower"}, {"nb": "En ny olympisk gren ingen ba om", "en": "An Olympic sport nobody asked for"}, {"nb": "En dårlig unnskyldning for å komme for sent", "en": "A terrible excuse for being late"}, {"nb": "Det verste passordhintet", "en": "The worst password hint"}, {"nb": "En tekst du aldri vil se på en gravstein", "en": "Something you never want on a gravestone"}, {"nb": "Et forbudt innslag på 17. mai", "en": "A forbidden parade attraction"}, {"nb": "Fullfør eventyret: Bak den siste døren lå ___", "en": "Finish the fairy tale: Behind the final door was ___"}, {"nb": "En mistenkelig smak på yoghurt", "en": "A suspicious yogurt flavor"}, {"nb": "Det første en katt ville sagt hvis den kunne snakke", "en": "The first thing a talking cat would say"}, {"nb": "En elendig oppfinnelse til kjøkkenet", "en": "A terrible kitchen invention"}, {"nb": "Et ærlig slagord for mandager", "en": "An honest slogan for Mondays"}, {"nb": "En overraskende grunn til å ringe kundeservice", "en": "A surprising reason to call customer service"}, {"nb": "Et talent som aldri burde vises på TV", "en": "A talent that should never appear on TV"}, {"nb": "En ting som gjør en heistur ubehagelig", "en": "Something that makes an elevator ride awkward"}, {"nb": "Den skjulte ingrediensen i bestemors vafler", "en": "The secret ingredient in grandma’s waffles"}, {"nb": "Et dårlig navn på en luksusyacht", "en": "A terrible name for a luxury yacht"}, {"nb": "En ting du ikke vil at støvsugeren skal finne", "en": "Something you hope your vacuum never finds"}, {"nb": "En absurd regel i et borettslag", "en": "An absurd apartment association rule"}, {"nb": "En overraskende beskjed fra bilen din", "en": "A surprising message from your car"}, {"nb": "Et dårlig sted å gjemme en ring", "en": "A terrible place to hide a ring"}, {"nb": "En unyttig app som likevel blir en suksess", "en": "A useless app that somehow succeeds"}, {"nb": "En tekst som gjør en T-skjorte vanskelig å selge", "en": "A slogan that makes a T-shirt hard to sell"}, {"nb": "En pinlig grunn til å bli verdensberømt", "en": "An embarrassing reason to become famous"}, {"nb": "En ting sjørøvere aldri forteller deg", "en": "Something pirates never tell you"}, {"nb": "Den virkelige jobben til en hagenisse", "en": "A garden gnome’s real job"}, {"nb": "En setning som ikke hører hjemme i en bryllupstale", "en": "A sentence that ruins a wedding speech"}, {"nb": "Et nytt og dårlig navn på månen", "en": "A terrible new name for the moon"}, {"nb": "En ting som burde hatt bruksanvisning", "en": "Something that should come with instructions"}, {"nb": "En overraskelse under sofaen", "en": "A surprise under the sofa"}, {"nb": "En ting du aldri vil høre fra en pilot", "en": "Something you never want a pilot to say"}, {"nb": "En elendig premie i en konkurranse", "en": "A terrible competition prize"}, {"nb": "Et ærlig navn på treningssenteret", "en": "An honest name for a gym"}]'::jsonb->(_id-40))->>_lang end;
$fn$;
create or replace function mortplash_private.party_state(_code text,_host text,_token text,_screen boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;m mortplash_private.party_matchups%rowtype;
 revealed boolean;players_json jsonb;answers_json jsonb:='[]';tasks jsonb:='[]';groups_json jsonb:='[]';winners jsonb:='[]';me_json jsonb;match_json jsonb;
 n integer;n_answers integer;n_tasks integer;n_matches integer;n_votes integer:=0;own boolean:=false;complete boolean:=false;mine_vote uuid;max_points integer;mybonus integer;mini text;
begin
 select * into r from mortplash_private.rooms where code=_code;
 if r.phase='lobby' then return mortplash_private.flow_state(_code,_host,_token,_screen)||jsonb_build_object('partyMode',true);end if;
 select * into me from mortplash_private.players where room_code=_code and not is_bot and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
 select * into m from mortplash_private.party_matchups where room_code=_code and round=r.round and position=r.active_matchup;
 revealed:=r.phase in ('results','finished');
 select count(*) into n from mortplash_private.players where room_code=_code;
 select count(*) into n_matches from mortplash_private.party_matchups where room_code=_code and round=r.round;
 select count(*) into n_tasks from mortplash_private.party_writers where room_code=_code and round=r.round;
 select count(*) into n_answers from mortplash_private.party_answers where room_code=_code and round=r.round;
 select count(*) into n_votes from mortplash_private.party_votes where matchup_id=m.id;
 own:=exists(select 1 from mortplash_private.party_writers where matchup_id=m.id and player_id=me.id);
 with scores as (
  select p.id,p.slot,p.nickname,p.avatar_id,p.is_bot,p.is_auto_bot,
   coalesce((select sum(cp.points) from mortplash_private.cat_points cp where cp.player_id=p.id and cp.round<=r.round),0)::integer bonus,
   coalesce((select sum(cp.points) from mortplash_private.cat_points cp where cp.player_id=p.id and cp.round=r.round),0)::integer round_bonus,
   coalesce(sum(case when a.round<r.round or r.phase='finished' or r.result_kind='round' or pm.position<r.active_matchup or (revealed and pm.position=r.active_matchup) then case when pm.final then 200 else 100 end else 0 end) filter(where v.answer_id is not null),0)::integer votes_score,
   coalesce(sum(case when a.round=r.round and (r.result_kind='round' or pm.position=r.active_matchup) then case when pm.final then 200 else 100 end else 0 end) filter(where v.answer_id is not null),0)::integer gain
  from mortplash_private.players p left join mortplash_private.party_answers a on a.player_id=p.id
  left join mortplash_private.party_matchups pm on pm.id=a.matchup_id left join mortplash_private.party_votes v on v.answer_id=a.id where p.room_code=_code group by p.id
 ) select coalesce(jsonb_agg(jsonb_build_object('id',id,'slot',slot,'nickname',nickname,'avatarId',coalesce(avatar_id,slot%10),'isBot',is_bot,'isAutoBot',is_auto_bot,'isVip',id=r.vip_player_id,'catPoints',bonus,'score',votes_score+bonus,'resultGain',case when revealed then gain+case when r.result_kind='round' then round_bonus else 0 end else 0 end) order by slot),'[]') into players_json from scores;
 if me.id is not null then
  complete:=not exists(select 1 from mortplash_private.party_writers w where w.room_code=_code and w.round=r.round and w.player_id=me.id and not exists(select 1 from mortplash_private.party_answers a where a.matchup_id=w.matchup_id and a.player_id=me.id));
  if r.phase='write' then
   select coalesce(jsonb_agg(jsonb_build_object('id',pm.id,'index',pm.position,'prompt',mortplash_private.party_prompt(pm.prompt_id,r.question_language,pm.final),'answerCount',case when pm.final then 3 else 1 end,'submitted',a.id is not null,'lines',a.lines) order by pm.position),'[]') into tasks from mortplash_private.party_writers w join mortplash_private.party_matchups pm on pm.id=w.matchup_id left join mortplash_private.party_answers a on a.matchup_id=w.matchup_id and a.player_id=me.id where w.room_code=_code and w.round=r.round and w.player_id=me.id;
  end if;
  select answer_id into mine_vote from mortplash_private.party_votes where matchup_id=m.id and voter_id=me.id;
  select coalesce(sum(points),0) into mybonus from mortplash_private.cat_points where player_id=me.id and round=r.round;
  mini:=(array['panser','cat','hand','milk','shorts'])[1+(me.slot+r.round+ascii(substr(_code,1,1)))%5];
  me_json:=jsonb_build_object('id',me.id,'slot',me.slot,'avatarId',me.avatar_id,'nickname',me.nickname,'answer',case when complete then '✓' else null end,'vote',mine_vote,'canAnswer',r.phase='write' and not complete,'canPet',(r.phase='write' and complete) or (r.phase='vote' and (own or mine_vote is not null)),'catPoints',mybonus,'minigame',mini,'tasks',tasks);
 end if;
 if m.id is not null then match_json:=jsonb_build_object('id',m.id,'index',m.position,'count',n_matches,'size',2,'isContestant',own,'canVote',r.phase='vote' and me.id is not null and not own);end if;
 if r.phase in ('vote','results','finished') then
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'text',(select string_agg(value,E'\n') from jsonb_array_elements_text(a.lines)),'lines',a.lines,'isOwn',coalesce(a.player_id=me.id,false),'matchupId',a.matchup_id)||case when revealed then jsonb_build_object('playerId',p.id,'slot',p.slot,'avatarId',p.avatar_id,'nickname',p.nickname,'isBot',p.is_bot,'votes',(select count(*) from mortplash_private.party_votes v where v.answer_id=a.id)) else '{}'::jsonb end order by a.sort_key),'[]') into answers_json from mortplash_private.party_answers a join mortplash_private.players p on p.id=a.player_id where a.room_code=_code and a.round=r.round and ((revealed and r.result_kind is distinct from 'question') or a.matchup_id=m.id);
 end if;
 if revealed then
  select coalesce(jsonb_agg(jsonb_build_object('id',pm.id,'index',pm.position,'prompt',mortplash_private.party_prompt(pm.prompt_id,r.question_language,pm.final),'size',2,'skipped',(select count(*) from mortplash_private.party_answers a where a.matchup_id=pm.id)<2) order by pm.position),'[]') into groups_json from mortplash_private.party_matchups pm where pm.room_code=_code and pm.round=r.round and (r.result_kind is distinct from 'question' or pm.id=m.id);
  with gains as (select a.player_id,count(v.answer_id)*case when r.round=r.max_rounds then 200 else 100 end points from mortplash_private.party_answers a left join mortplash_private.party_votes v on v.answer_id=a.id where a.room_code=_code and a.round=r.round and (r.result_kind is distinct from 'question' or a.matchup_id=m.id) group by a.player_id)
  select coalesce(jsonb_agg(p||jsonb_build_object('score',g.points)),'[]') into winners from gains g join jsonb_array_elements(players_json) p on p->>'id'=g.player_id::text where g.points>0 and g.points=(select max(points) from gains);
 end if;
 return jsonb_build_object('partyMode',true,'room',jsonb_build_object('code',r.code,'phase',r.phase,'round',r.round,'maxRounds',r.max_rounds,'deadline',r.deadline,'prompt',case when r.phase<>'write' then mortplash_private.party_prompt(m.prompt_id,r.question_language,m.final) else null end,'questionText',case when r.phase<>'write' then mortplash_private.party_prompt(m.prompt_id,r.question_language,m.final) else null end,'matchupMode',true,'flowMode',true,'partyMode',true,'finalRound',r.round=r.max_rounds,'writeSeconds',case when r.round=r.max_rounds then 120 else 90 end,'votePoints',case when r.round=r.max_rounds then 200 else 100 end,'questionLanguage',r.question_language,'resultKind',r.result_kind,'questionNumber',coalesce(r.active_matchup,case when revealed then n_matches else 1 end),'questionCount',n_matches,'questionOrdinal',(r.round-1)*n+coalesce(r.active_matchup,case when revealed then n_matches else 1 end),'resultsStartedAt',case when revealed then r.results_started_at else null end,'resultsRevealUntil',case when r.phase='results' then r.results_started_at+10000 else null end),
 'players',players_json,'answers',answers_json,'matchups',groups_json,'matchup',match_json,'roundWinners',winners,'me',me_json,'isHost',coalesce(_host=r.host_user,false) and not _screen,
 'stats',jsonb_build_object('players',n,'bots',(select count(*) from mortplash_private.players where room_code=_code and is_bot),'answers',n_answers,'writers',n_tasks,'votes',n_votes,'eligibleVoters',n-2,'matchups',n_matches),'serverTime',floor(extract(epoch from clock_timestamp())*1000)::bigint);
end;$fn$;

create or replace function mortplash_private.party_api(_request jsonb,_gateway_key text)
returns jsonb language plpgsql security invoker set search_path='' as $api$
#variable_conflict use_variable
declare
 action text:=_request->>'action';code text:=upper(coalesce(_request->>'code',''));
 host_name text:=nullif(_request->>'host','');token text:=coalesce(_request->>'playerToken','');
 r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;
 is_host boolean;screen_ok boolean;vip uuid;mid uuid;own_mid uuid;answer_id uuid;
 response jsonb;body text;n integer;requested integer;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 if _gateway_key is null or length(_gateway_key)<>64 or not exists(select 1 from mortplash_private.settings where key='gateway_sha256' and value=encode(extensions.digest(_gateway_key,'sha256'),'hex')) then return mortplash_private.error_response(401,'Unauthorized request.');end if;
 if action in ('session','create') then
  response:=mortplash_private.question_flow_api(_request,_gateway_key);
  if action='create' and response->>'status'='200' then
   code:=response->'data'->>'code';update mortplash_private.rooms set question_flow=true,party_flow=true where rooms.code=code;
   perform mortplash_private.flow_sync_bot(code);
  end if;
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
  response:=mortplash_private.question_flow_api(_request,_gateway_key);
  perform mortplash_private.flow_sync_bot(code);return response;
 end if;
 if action in ('screen_state','screen_start') then
  if not screen_ok then return mortplash_private.error_response(401,'This TV link is invalid. Ask the host to share a new TV link.');end if;
 elsif not is_host and me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
 if r.phase='lobby' then update mortplash_private.rooms room set question_flow=true,party_flow=true where room.code=code;end if;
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
 if action in ('language','avatar','screen_link') then return mortplash_private.classic_matchup_api(_request,_gateway_key);end if;
 perform mortplash_private.party_advance(code);select * into r from mortplash_private.rooms room where room.code=code;
 vip:=r.vip_player_id;
 select m.id into mid from mortplash_private.party_matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
 own_mid:=null;
 if action='state' then return jsonb_build_object('status',200,'data',mortplash_private.party_state(code,host_name,token,false));end if;
 if action='screen_state' then return jsonb_build_object('status',200,'data',mortplash_private.party_state(code,null,'',true));end if;
 if action in ('start','screen_start') then
  if not (is_host or me.id=vip or (action='screen_start' and screen_ok)) then return mortplash_private.error_response(403,'Only the first human player or host can start.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has already started.');end if;
  select count(*) into n from mortplash_private.players p where p.room_code=code;
  if n<4 then return mortplash_private.error_response(400,'You need at least four players so every matchup has voters.');end if;
  perform mortplash_private.party_begin(code,1);
 elsif action='answer' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if r.phase<>'write' or coalesce(_request->>'expectedRound','')<>r.round::text then return mortplash_private.error_response(409,'That question has ended. Refresh the game and try again.');end if;
  begin own_mid:=(_request->>'matchupId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid task.');end;
  if not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=own_mid and w.room_code=code and w.round=r.round and w.player_id=me.id) then return mortplash_private.error_response(403,'That is not your task.');end if;
  if jsonb_typeof(_request->'lines') is distinct from 'array' then return mortplash_private.error_response(400,'Enter every answer.');end if;
  if jsonb_array_length(_request->'lines')<>(case when r.round=r.max_rounds then 3 else 1 end) or exists(select 1 from jsonb_array_elements(_request->'lines') x where jsonb_typeof(x)<>'string' or char_length(btrim(x#>>'{}')) not between 1 and (case when r.round=r.max_rounds then 60 else 180 end)) then return mortplash_private.error_response(400,'Enter every answer within the character limit.');end if;
  insert into mortplash_private.party_answers(room_code,round,player_id,lines,matchup_id) values(code,r.round,me.id,(select jsonb_agg(btrim(x)) from jsonb_array_elements_text(_request->'lines') x),own_mid) on conflict(matchup_id,player_id) do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Your answer was already submitted.');end if;
  perform mortplash_private.party_advance(code);
 elsif action='vote' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if mid is null or r.phase<>'vote' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','')<>mid::text then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');end if;
  if exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=me.id) then return mortplash_private.error_response(403,'Only players outside this matchup can vote.');end if;
  begin answer_id:=(_request->>'answerId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'That answer does not belong to this round.');end;
  if not exists(select 1 from mortplash_private.party_answers a where a.id=answer_id and a.matchup_id=mid) then return mortplash_private.error_response(400,'That answer does not belong to this round.');end if;
  insert into mortplash_private.party_votes(voter_id,answer_id,matchup_id) values(me.id,answer_id,mid) on conflict(matchup_id,voter_id) do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Your vote was already submitted.');end if;
  perform mortplash_private.party_advance(code);
 elsif action='bonus' then
  if me.id is null or coalesce(_request->>'expectedRound','')<>r.round::text
   or coalesce(_request->>'minigame','') is distinct from (array['panser','cat','hand','milk','shorts'])[1+(me.slot+r.round+ascii(substr(code,1,1)))%5]
   or not (r.phase='write' or (r.phase='vote' and (
    exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=me.id)
    or exists(select 1 from mortplash_private.party_votes v where v.matchup_id=mid and v.voter_id=me.id))))
   or (r.phase='write' and exists(select 1 from mortplash_private.party_writers w where w.room_code=code and w.round=r.round and w.player_id=me.id and not exists(select 1 from mortplash_private.party_answers a where a.matchup_id=w.matchup_id and a.player_id=me.id)))
  then return mortplash_private.error_response(409,'Finish your answers or vote before playing.');end if;
  insert into mortplash_private.cat_points as cp(room_code,round,player_id,points,last_pet_at) values(code,r.round,me.id,1,now_ms)
  on conflict(room_code,round,player_id) do update set points=cp.points+1,last_pet_at=now_ms where cp.points<20 and cp.last_pet_at<=now_ms-350 returning points into n;
  if n is null then select points into n from mortplash_private.cat_points cp where cp.room_code=code and cp.round=r.round and cp.player_id=me.id;end if;
  return jsonb_build_object('status',200,'data',jsonb_build_object('points',n));
 elsif action in ('open_vote','reveal','finish','next') then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  if r.phase='results' then return mortplash_private.error_response(409,'Round results are shown for at least 10 seconds.');end if;
  if action='finish' then update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
  elsif coalesce(_request->>'expectedRound','')<>r.round::text or (action in ('open_vote','reveal') and coalesce(_request->>'matchupId','')<>mid::text) then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
  elsif action='open_vote' and r.phase='write' then perform mortplash_private.party_open(code,1);
  elsif action='reveal' and r.phase='vote' then perform mortplash_private.flow_reveal(code,'question');
  else return mortplash_private.error_response(409,'The game advances automatically.');end if;
 else return mortplash_private.error_response(400,'Unknown action.');end if;
 perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
 return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
end;
$api$;

create or replace function public.mortplash_api(_request jsonb,_gateway_key text)
returns jsonb language plpgsql security invoker set search_path='' as $route$
declare r mortplash_private.rooms%rowtype;
begin
 if _request->>'action' in ('create','session') then
  if _request->>'flowVersion'='3' then return mortplash_private.party_api(_request,_gateway_key);else return mortplash_private.sequential_route(_request,_gateway_key);end if;
 end if;
 select * into r from mortplash_private.rooms where code=upper(coalesce(_request->>'code',''));
 if r.party_flow or (r.phase='lobby' and _request->>'flowVersion'='3') then return mortplash_private.party_api(_request,_gateway_key);end if;
 return mortplash_private.sequential_route(_request,_gateway_key);
end;$route$;

revoke all on all functions in schema mortplash_private from public,anon,authenticated;
grant execute on all functions in schema mortplash_private to service_role;
revoke all on function public.mortplash_api(jsonb,text) from public,anon,authenticated;
grant execute on function public.mortplash_api(jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
