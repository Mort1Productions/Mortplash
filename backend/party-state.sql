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
